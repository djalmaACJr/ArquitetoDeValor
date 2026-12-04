// Prazos que exigem ação do cotista: leitura dos PDFs (no cron de fatos
// relevantes) e GET/POST /investimentos/prazos (sempre o próprio usuário).
import { extractText, getDocumentProxy } from "npm:unpdf@1.3.0";
import { json, erro, dbAdmin } from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import { Db, hojeISO, recuarDias } from "./shared.ts";
import { FNET_HEADERS, normaliza, nucleoTicker } from "./fatosRelevantes.ts";
import { alertaDoTexto, extrairPrazos, Prazo, TEXTO_PRAZO, TipoPrazo } from "./prazosTexto.ts";

const POR_EXECUCAO = 25;      // limite de CPU da Edge Function; o resto fica para o dia seguinte
const JANELA_LEITURA = 90;
const MAX_PDF = 8 * 1024 * 1024;

const doFundo = (f: { fundo_pregao: unknown; fundo_nome: unknown }, nucleo: string) =>
  !!nucleo && (normaliza(String(f.fundo_pregao ?? "")).includes(nucleo) || normaliza(String(f.fundo_nome ?? "")).includes(nucleo));

// Lê o PDF dos documentos ainda não lidos de FIIs que alguém tem em carteira.
export async function lerPrazosDosFatos(): Promise<{ lidos: number; com_prazo: number; falhas: number }> {
  const admin = dbAdmin();
  const resumo = { lidos: 0, com_prazo: 0, falhas: 0 };
  const ativos = await admin.from("inv_posicoes").select("inv_ativos!inner(ticker, tipo_ativo)")
    .eq("status", "ATIVA").eq("inv_ativos.tipo_ativo", "FII");
  if (ativos.error) { logError("Prazos: posições", ativos.error); return resumo; }
  const nucleos = [...new Set((ativos.data ?? []).map((p) => nucleoTicker((p.inv_ativos as unknown as { ticker: string }).ticker)))];
  // Os documentos de fundos que ninguém tem nunca são lidos: pagina até encher a
  // fila (o PostgREST corta em 1000 linhas).
  const fila: { id: unknown; fundo_nome: unknown; fundo_pregao: unknown; data_entrega: unknown; url_documento: unknown }[] = [];
  for (let de = 0; fila.length < POR_EXECUCAO && de < 20_000; de += 1000) {
    const { data, error } = await admin.from("inv_fatos_relevantes").select("id, fundo_nome, fundo_pregao, data_entrega, url_documento")
      .is("prazos_lidos_em", null).gte("data_entrega", recuarDias(hojeISO(), JANELA_LEITURA))
      .order("data_entrega", { ascending: false }).order("id", { ascending: false }).range(de, de + 999);
    if (error) { logError("Prazos: consulta", error); return resumo; }
    fila.push(...(data ?? []).filter((f) => nucleos.some((n) => doFundo(f, n))));
    if ((data ?? []).length < 1000) break;
  }
  fila.splice(POR_EXECUCAO);
  // falha definitiva (não é PDF, 4xx): marca como lido para não travar a fila
  const desistir = (id: unknown) => admin.from("inv_fatos_relevantes")
    .update({ prazos: [], prazos_lidos_em: new Date().toISOString() }).eq("id", id);

  for (const f of fila) {
    try {
      const res = await fetch(String(f.url_documento), { headers: FNET_HEADERS, redirect: "manual", signal: AbortSignal.timeout(30_000) });
      if (res.status !== 200) {
        resumo.falhas++;
        if (res.status >= 400 && res.status < 500 && res.status !== 429) await desistir(f.id);
        continue; // demais: tenta de novo amanhã
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      let texto = "";
      if (buf.byteLength <= MAX_PDF) {
        try {
          const { text } = await extractText(await getDocumentProxy(buf), { mergePages: true });
          texto = String(text ?? "");
        } catch (e) {
          logError("Prazos: PDF ilegível", `${f.id}: ${e}`);
        }
      }
      const prazos = extrairPrazos(texto, String(f.data_entrega).slice(0, 10));
      const { error } = await admin.from("inv_fatos_relevantes")
        .update({ prazos, alerta_tipo: alertaDoTexto(texto), prazos_lidos_em: new Date().toISOString() }).eq("id", f.id);
      if (error) { logError("Prazos: gravar", error); resumo.falhas++; continue; }
      resumo.lidos++;
      if (prazos.length) resumo.com_prazo++;
    } catch (e) {
      logError("Prazos: PDF", `${f.id}: ${e}`);
      resumo.falhas++;
    }
  }
  return resumo;
}

export interface PrazoAcao {
  chave: string; ativo_id: string; ticker: string; tipo: TipoPrazo; prazo: string;
  titulo: string; fazer: string; consequencia: string; url_documento: string | null;
}

// Prazos vencidos continuam aparecendo por 30 dias, até a pessoa marcar.
export async function rotaPrazos(c: Db, req: Request, m: string, userId: string): Promise<Response> {
  if (m === "POST") {
    const body = await req.json().catch(() => null) as { chave?: unknown } | null;
    const chave = String(body?.chave ?? "").slice(0, 120);
    if (!chave) return erro("chave obrigatória");
    const { error } = await c.from("inv_prazos_feitos").upsert({ user_id: userId, chave }, { onConflict: "user_id,chave" });
    if (error) { logError("Prazos: marcar", error); return erro(error.message); }
    return json({ dados: { chave } });
  }
  if (m !== "GET") return erro("Método não permitido", 405);
  if (new URL(req.url).searchParams.get("feitos") === "1") { // para o backup
    const { data, error } = await c.from("inv_prazos_feitos").select("chave").eq("user_id", userId);
    if (error) { logError("Prazos: feitos", error); return erro(error.message); }
    return json({ dados: data ?? [] });
  }

  const hoje = hojeISO();
  const [pos, fatos, analises, feitos] = await Promise.all([
    c.from("inv_posicoes").select("ativo_id, quantidade, inv_ativos!inner(ticker, tipo_ativo)").eq("user_id", userId).eq("status", "ATIVA"),
    c.from("inv_fatos_relevantes").select("fundo_nome, fundo_pregao, url_documento, prazos")
      .gte("data_entrega", recuarDias(hoje, 180)).not("prazos", "is", null).neq("prazos", "[]")
      .order("data_entrega", { ascending: false }).limit(1000),
    c.from("inv_analises_relatorio").select("ativo_id, resumo, pontos_atencao, created_at, inv_relatorios_fii(url_documento), inv_documentos_resultado(url_documento)")
      .eq("user_id", userId).gte("created_at", recuarDias(hoje, 90)).order("created_at", { ascending: false }),
    c.from("inv_prazos_feitos").select("chave").eq("user_id", userId),
  ]);
  const falha = pos.error ?? analises.error ?? feitos.error ?? fatos.error;
  if (falha) { logError("Prazos: listar", falha); return erro(falha.message); }

  const ativos = new Map<string, { ticker: string; tipo: string }>();
  for (const p of pos.data ?? []) {
    const a = p.inv_ativos as unknown as { ticker: string; tipo_ativo: string };
    if (Number(p.quantidade) > 0) ativos.set(String(p.ativo_id), { ticker: a.ticker, tipo: a.tipo_ativo });
  }
  const jaFeitos = new Set((feitos.data ?? []).map((f) => String(f.chave)));
  const minimo = recuarDias(hoje, 30);
  const saida = new Map<string, PrazoAcao>();
  const juntar = (ativoId: string, p: Prazo, url: string | null) => {
    const a = ativos.get(ativoId);
    const chave = `${ativoId}|${p.tipo}|${p.prazo}`;
    if (!a || !TEXTO_PRAZO[p.tipo] || p.prazo < minimo || jaFeitos.has(chave) || saida.has(chave)) return;
    saida.set(chave, { chave, ativo_id: ativoId, ticker: a.ticker, tipo: p.tipo, prazo: p.prazo, ...TEXTO_PRAZO[p.tipo], url_documento: url });
  };
  // documentos primeiro: trazem o link
  for (const f of fatos.data ?? []) {
    for (const [id, a] of ativos) {
      if (a.tipo !== "FII" || !doFundo(f, nucleoTicker(a.ticker))) continue;
      for (const p of (f.prazos ?? []) as Prazo[]) juntar(id, p, String(f.url_documento));
    }
  }
  for (const x of analises.data ?? []) {
    const texto = [x.resumo, ...(Array.isArray(x.pontos_atencao) ? x.pontos_atencao : [])].join(". ");
    for (const p of extrairPrazos(texto, String(x.created_at).slice(0, 10))) {
      const doc = (x.inv_relatorios_fii ?? x.inv_documentos_resultado) as unknown as { url_documento: string | null } | null;
      juntar(String(x.ativo_id), p, doc?.url_documento ?? null);
    }
  }
  return json({ dados: [...saida.values()].sort((a, b) => a.prazo.localeCompare(b.prazo)) });
}
