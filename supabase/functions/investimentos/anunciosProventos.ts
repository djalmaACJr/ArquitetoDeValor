// supabase/functions/investimentos/anunciosProventos.ts
//
// Anúncios de proventos de AÇÕES lidos da CVM (dataset IPE), à frente do
// cadastro da B3. Ver a migration 20261201000001_inv_anuncios_proventos.sql
// para o porquê (Petrobras, nov/2026: anúncio em 23/11, B3 sem o evento 8+ dias depois).
//
// Fluxo do cron diário (`anuncios-proventos-cron`, x-cron-secret):
//   1. ativos ACOES/BRL de todos os usuários → raízes de ticker (PETR, VALE…);
//   2. FCA (ponte ticker→CNPJ, a mesma de cvmAcoes.ts) → CNPJs de interesse;
//   3. IPE do ano: Fato Relevante / Aviso aos Acionistas / Comunicado ao Mercado
//      dessas companhias, nos últimos 30 dias, com assunto de remuneração;
//   4. baixa o documento (PDF) dos ainda não analisados, extrai valor/Data COM/
//      pagamento (anuncioProvento.ts — puro, testado) e grava em inv_anuncios_proventos;
//   5. PROVISIONA PROJECAO no extrato quando a extração é inequívoca.
//
// Regras de segurança do passo 5 (decisão de produto: o usuário pediu a projeção
// no extrato, mas a fonte é texto livre):
//   • só CRIA. Se já existe provento do mesmo ativo+tipo com pagamento a ≤5 dias
//     (veio da B3, de uma execução anterior ou do usuário), PULA — nunca altera.
//     Isso evita briga com `dividendos-br-diario`: quando a B3 publicar o evento,
//     o cron dela reconcilia/atualiza a projeção (mesma chave ativo+conta+tipo+data)
//     e este job não volta a mexer → sem oscilação de valor entre as duas fontes.
//   • só pagamento FUTURO (>= hoje): o que já foi pago fica com a B3/usuário.
//   • o valor é por AÇÃO, o mesmo para todas as classes (ON/PN). Se o documento
//     tiver valores diferentes, o extrator devolve null e nada é lançado.
//   • sem categoria mapeada para o tipo ("Dividendos"/"JSCP") → não lança (como a B3).
import { json, erro, dbAdmin, autenticarCron } from "../_shared/utils.ts";
import { logError, logRequest, logSuccess } from "../_shared/logger.ts";
import { Db, hojeISO, recuarDias, addDiasISO } from "./shared.ts";
import { parseCsv, baixarZip, lerCsvDoZip } from "./cvm.ts";
import { buscarFcaDoAno, raizDoTicker } from "./cvmAcoes.ts";
import {
  upsertDividendoProvisionado, registrarNovidade, persistirAvisosENovidades, type NovidadeItem,
} from "./dividendos.ts";
import { assuntoEhProvento, extrairProvento, podeProvisionar } from "./anuncioProvento.ts";
import { extractText, getDocumentProxy } from "npm:unpdf@1.3.0";

const CVM_IPE_BASE = "https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/IPE/DADOS";
const CATEGORIAS_IPE = new Set(["Fato Relevante", "Aviso aos Acionistas", "Comunicado ao Mercado"]);
const JANELA_DIAS = 30;            // só anúncios recentes
const MAX_DOCS_POR_EXECUCAO = 15;  // PDFs baixados por execução (o resto fica pro dia seguinte)
const TOLERANCIA_DIAS = 5;         // mesmo critério de upsertDividendoProvisionado

export interface ResumoAnuncios {
  anuncios_candidatos: number; analisados: number; falhas_documento: number;
  provisionados: number; pulados: number; erros: number; erro_exemplo: string | null;
}

// ── Cron ────────────────────────────────────────────────────
export async function rotaAnunciosProventosCron(req: Request, m: string): Promise<Response> {
  if (m !== "POST") return erro("Método não permitido", 405);
  const naoAutorizado = autenticarCron(req);
  if (naoAutorizado) return naoAutorizado;
  logRequest("POST", "/investimentos/anuncios-proventos-cron", {});
  const resumo = await provisionarAnunciosProventos();
  logSuccess("Anúncios de proventos (CVM)", resumo);
  return json({ dados: resumo });
}

// Texto do documento (PDF ou, se a CVM servir HTML, o próprio texto). null = falhou.
async function baixarTextoDocumento(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000),
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36" } });
    if (!res.ok) { logError("Anúncios CVM documento", `HTTP ${res.status}`); return null; }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 15 * 1024 * 1024) return null;
    // %PDF = 0x25 0x50 0x44 0x46 (a CVM serve o PDF com Content-Type text/html — não confiar no header)
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
      const doc = await getDocumentProxy(bytes);
      const r = await extractText(doc, { mergePages: true });
      return Array.isArray(r.text) ? r.text.join("\n") : String(r.text);
    }
    return new TextDecoder("iso-8859-1").decode(bytes).replace(/<[^>]+>/g, " ");
  } catch (e) {
    logError("Anúncios CVM documento", e);
    return null;
  }
}

async function carregarFca(ano: number): Promise<Map<string, string> | null> {
  try { return await buscarFcaDoAno(ano); }
  catch (e) { logError(`Anúncios CVM FCA ${ano}`, e); return null; }
}

async function linhasIpe(ano: number): Promise<Record<string, string>[]> {
  const url = `${CVM_IPE_BASE}/ipe_cia_aberta_${ano}.zip`;
  const zip = await baixarZip(url);
  return parseCsv(await lerCsvDoZip(zip, `ipe_cia_aberta_${ano}.csv`, url));
}

interface AtivoAcao { id: string; user_id: string; ticker: string; nome: string }
interface LinhaAnuncio {
  protocolo: string; versao: number; cnpj: string; companhia: string; raizes: string[];
  categoria: string; assunto: string; data_entrega: string; url_documento: string;
  valor_por_acao: number | null; data_com: string | null; data_pagamento: string | null;
  tipo: string | null; extraordinario: boolean; analisado: boolean;
}

export async function provisionarAnunciosProventos(): Promise<ResumoAnuncios> {
  const admin = dbAdmin();
  const hoje  = hojeISO();
  const ano   = Number(hoje.slice(0, 4));
  const resumo: ResumoAnuncios = {
    anuncios_candidatos: 0, analisados: 0, falhas_documento: 0,
    provisionados: 0, pulados: 0, erros: 0, erro_exemplo: null,
  };

  // 1) Ações BRL de todos os usuários
  const { data: ativosRaw, error: errAtivos } = await admin.from("inv_ativos")
    .select("id, user_id, ticker, nome").eq("moeda", "BRL").eq("tipo_ativo", "ACOES");
  if (errAtivos) throw new Error(errAtivos.message);
  const ativos = (ativosRaw ?? []) as AtivoAcao[];
  if (ativos.length === 0) return resumo;
  const raizesCarteira = new Set(ativos.map((a) => raizDoTicker(a.ticker)));

  // 2) FCA: raiz → CNPJ (ano corrente; em janeiro cai pro anterior)
  const fca = (await carregarFca(ano)) ?? (await carregarFca(ano - 1));
  if (!fca) throw new Error("FCA da CVM indisponível (ticker→CNPJ)");
  const cnpjsInteresse = new Set<string>();
  for (const r of raizesCarteira) { const c = fca.get(r); if (c) cnpjsInteresse.add(c); }
  const raizesPorCnpj = new Map<string, string[]>();
  for (const [raiz, cnpj] of fca) {
    if (!cnpjsInteresse.has(cnpj)) continue;
    raizesPorCnpj.set(cnpj, [...(raizesPorCnpj.get(cnpj) ?? []), raiz]);
  }

  // 3) IPE: candidatos recentes (em janeiro inclui o ano anterior)
  const desde = recuarDias(hoje, JANELA_DIAS);
  const anosIpe = hoje.slice(5, 7) === "01" ? [ano, ano - 1] : [ano];
  const candidatos = new Map<string, Record<string, string>>(); // protocolo → linha de maior versão
  for (const a of anosIpe) {
    let linhas: Record<string, string>[];
    try { linhas = await linhasIpe(a); }
    catch (e) { logError(`Anúncios CVM IPE ${a}`, e); continue; }
    for (const l of linhas) {
      if (!cnpjsInteresse.has(l.CNPJ_Companhia) || l.Data_Entrega < desde) continue;
      if (!CATEGORIAS_IPE.has(l.Categoria) || !assuntoEhProvento(l.Assunto ?? "")) continue;
      const prot = (l.Protocolo_Entrega ?? "").trim(); // texto, não número
      if (!prot) continue;
      const atual = candidatos.get(prot);
      if (!atual || Number(l.Versao) > Number(atual.Versao)) candidatos.set(prot, l);
    }
  }
  resumo.anuncios_candidatos = candidatos.size;

  // 4) Analisa só o que ainda não foi (ou uma versão nova)
  if (candidatos.size > 0) {
    const { data: jaRaw } = await admin.from("inv_anuncios_proventos")
      .select("protocolo, versao, analisado").in("protocolo", [...candidatos.keys()]);
    const ja = new Map((jaRaw ?? []).map((r: { protocolo: string; versao: number; analisado: boolean }) => [String(r.protocolo), r]));
    const pendentes = [...candidatos.entries()]
      .filter(([prot, l]) => { const x = ja.get(prot); return !x || !x.analisado || Number(l.Versao) > x.versao; })
      .sort((a, b) => (a[1].Data_Entrega < b[1].Data_Entrega ? 1 : -1))
      .slice(0, MAX_DOCS_POR_EXECUCAO);

    for (const [protocolo, l] of pendentes) {
      const texto = await baixarTextoDocumento(l.Link_Download);
      if (texto === null) resumo.falhas_documento++; else resumo.analisados++;
      const ext = texto !== null ? extrairProvento(texto) : null;
      const linha: LinhaAnuncio = {
        protocolo, versao: Number(l.Versao) || 1, cnpj: l.CNPJ_Companhia, companhia: l.Nome_Companhia,
        raizes: raizesPorCnpj.get(l.CNPJ_Companhia) ?? [], categoria: l.Categoria,
        assunto: l.Assunto, data_entrega: l.Data_Entrega, url_documento: l.Link_Download,
        valor_por_acao: ext?.valorPorAcao ?? null, data_com: ext?.dataCom ?? null,
        data_pagamento: ext?.dataPagamento ?? null, tipo: ext?.tipo ?? null,
        extraordinario: ext?.extraordinario ?? false, analisado: texto !== null,
      };
      const { error } = await admin.from("inv_anuncios_proventos").upsert(linha, { onConflict: "protocolo" });
      if (error) { resumo.erros++; resumo.erro_exemplo ??= error.message; logError("Anúncios CVM upsert", error); }
      await new Promise((r) => setTimeout(r, 400)); // cordialidade com a CVM
    }
  }

  // 5) Provisiona (idempotente: roda sobre TODOS os provisionáveis vigentes, não só os de hoje —
  //    cobre quem comprou depois, ou mapeou a categoria depois)
  const { data: vigRaw } = await admin.from("inv_anuncios_proventos")
    .select("protocolo, raizes, valor_por_acao, data_com, data_pagamento, tipo")
    .gte("data_pagamento", hoje).not("valor_por_acao", "is", null).not("tipo", "is", null);
  const vigentes = (vigRaw ?? []) as {
    protocolo: string; raizes: string[]; valor_por_acao: number;
    data_com: string | null; data_pagamento: string; tipo: "Dividendos" | "JSCP";
  }[];

  const tiposPorUser = new Map<string, Map<string, { id: string; categoria_id: string | null }>>();
  async function tiposDoUsuario(userId: string) {
    if (tiposPorUser.has(userId)) return tiposPorUser.get(userId)!;
    const { data } = await admin.from("inv_tipos_dividendo").select("id, nome, categoria_id").eq("user_id", userId);
    const mapa = new Map<string, { id: string; categoria_id: string | null }>();
    for (const t of (data ?? []) as { id: string; nome: string; categoria_id: string | null }[]) {
      const cur = mapa.get(t.nome); // o mapeado (com categoria) vence duplicata sem categoria
      if (!cur || (!cur.categoria_id && t.categoria_id)) mapa.set(t.nome, { id: String(t.id), categoria_id: t.categoria_id });
    }
    tiposPorUser.set(userId, mapa);
    return mapa;
  }

  const nov = new Map<string, { criados: number; atualizados: number; itens: NovidadeItem[] }>();
  for (const v of vigentes) {
    if (!podeProvisionar({ valorPorAcao: v.valor_por_acao, dataCom: v.data_com, dataPagamento: v.data_pagamento, tipo: v.tipo, extraordinario: false })) continue;
    const raizes = new Set(v.raizes);
    for (const ativo of ativos.filter((a) => raizes.has(raizDoTicker(a.ticker)))) {
      try {
        const tipo = (await tiposDoUsuario(ativo.user_id)).get(v.tipo);
        if (!tipo?.categoria_id) { resumo.pulados++; continue; }

        // Este MESMO evento já está lançado? (B3, execução anterior ou usuário) → não toca.
        // "Mesmo" = mesma data de pagamento, OU data próxima (±TOLERANCIA_DIAS) com valor por cota
        // praticamente igual. Só a proximidade NÃO basta: dois eventos distintos do mesmo tipo
        // podem pagar com dias de diferença (achado real: PETR4, extraordinário de 23/12 a 2 dias
        // das projeções ordinárias de 21/12 — o job pulava e o extraordinário nunca era lançado).
        const { data: vizinhos } = await admin.from("inv_dividendos").select("data_pagamento, valor_por_cota")
          .eq("user_id", ativo.user_id).eq("ativo_id", ativo.id).eq("tipo_dividendo_id", tipo.id)
          .gte("data_pagamento", addDiasISO(v.data_pagamento, -TOLERANCIA_DIAS))
          .lte("data_pagamento", addDiasISO(v.data_pagamento, TOLERANCIA_DIAS));
        const jaLancado = ((vizinhos ?? []) as { data_pagamento: string; valor_por_cota: number | null }[]).some((d) => {
          if (String(d.data_pagamento).slice(0, 10) === v.data_pagamento) return true;
          const vpc = d.valor_por_cota != null ? Number(d.valor_por_cota) : null;
          return vpc != null && Math.abs(vpc - v.valor_por_acao) <= Math.max(0.0005, v.valor_por_acao * 0.02);
        });
        if (jaLancado) { resumo.pulados++; continue; }

        const { data: posicoes } = await admin.from("inv_posicoes")
          .select("conta_id, quantidade").eq("ativo_id", ativo.id).eq("status", "ATIVA");
        if (!posicoes || posicoes.length === 0) continue;

        for (const pos of posicoes as { conta_id: string; quantidade: number }[]) {
          const valor = Number((v.valor_por_acao * Number(pos.quantidade)).toFixed(2));
          if (valor <= 0) continue;
          const r = await upsertDividendoProvisionado(admin, {
            userId: ativo.user_id, ativoId: ativo.id, contaId: pos.conta_id, tipoAtivo: "ACOES",
            tipoDivId: tipo.id, categoriaId: String(tipo.categoria_id), ticker: ativo.ticker, nome: ativo.nome,
            valor, payDate: v.data_pagamento, valorPorCota: v.valor_por_acao, dataCom: v.data_com,
            contaExclusiva: posicoes.length === 1,
            semTolerancia: true, // nunca "adota" a projeção vizinha de outro evento
          });
          if (r === "criado" || r === "atualizado") {
            resumo.provisionados++;
            registrarNovidade(nov, ativo.user_id, {
              ticker: ativo.ticker, tipo: v.tipo, data_pagamento: v.data_pagamento,
              valor, acao: r, data_com: v.data_com,
            });
          } else if (typeof r === "object") { resumo.erros++; resumo.erro_exemplo ??= `${ativo.ticker}: ${r.erro}`; }
        }
      } catch (e) { resumo.erros++; resumo.erro_exemplo ??= String(e); logError("Anúncios CVM provisão", e); }
    }
  }

  // Aviso de login "Proventos provisionados". `usuariosTocados` vazio de propósito: o 2º argumento
  // sobrescreveria `inv_dividendos_avisos` (pendências de mapeamento da B3) com dados parciais.
  await persistirAvisosENovidades(admin, hoje, "Proventos (anúncio CVM)", new Map(), new Set(), nov);
  return resumo;
}

// ── GET /investimentos/anuncios-proventos (JWT) ─────────────
// Aviso INFORMATIVO: anúncios das ações do próprio usuário dos quais NÃO deu para
// extrair valor/data com certeza (os extraídos já viram projeção no extrato +
// aviso de login). Sempre o próprio usuário — nunca o contexto de um dono.
// `?todos=1` (aba "Proventos" do módulo Relatórios): TODOS os anúncios das ações do usuário
// guardados na tabela (inclusive os já extraídos/provisionados e com Data COM passada).
export async function rotaAnunciosProventos(c: Db, m: string, userId: string, todos = false): Promise<Response> {
  if (m !== "GET") return erro("Método não permitido", 405);
  const hoje = hojeISO();

  const { data: ativos, error: errAtivos } = await c.from("inv_ativos")
    .select("ticker").eq("user_id", userId).eq("moeda", "BRL").eq("tipo_ativo", "ACOES");
  if (errAtivos) { logError("anuncios-proventos ativos", errAtivos); return erro("Erro ao carregar ativos", 500); }
  const porRaiz = new Map<string, string[]>();
  for (const a of (ativos ?? []) as { ticker: string }[]) {
    const r = raizDoTicker(a.ticker);
    porRaiz.set(r, [...(porRaiz.get(r) ?? []), a.ticker]);
  }
  if (porRaiz.size === 0) return json({ dados: [] });

  // Filtra por raiz já na consulta (índice GIN): a tabela é pública e compartilhada, então o `limit`
  // precisa valer só para as companhias do usuário (senão anúncios de outras empresas ocupariam o limite).
  let q = c.from("inv_anuncios_proventos")
    .select("protocolo, companhia, categoria, assunto, data_entrega, url_documento, data_com, data_pagamento, valor_por_acao, tipo, extraordinario, raizes")
    .overlaps("raizes", [...porRaiz.keys()]);
  if (todos) {
    q = q.limit(200);
  } else {
    q = q.gte("data_entrega", recuarDias(hoje, 15))
      .or("valor_por_acao.is.null,data_pagamento.is.null,tipo.is.null").limit(50);
  }
  const { data, error } = await q.order("data_entrega", { ascending: false });
  if (error) { logError("anuncios-proventos", error); return erro("Erro ao carregar anúncios", 500); }

  type Linha = { raizes: string[]; data_com: string | null } & Record<string, unknown>;
  const itens = ((data ?? []) as Linha[])
    .map(({ raizes, ...resto }) => ({ ...resto, tickers: raizes.flatMap((x) => porRaiz.get(x) ?? []) }))
    .filter((r) => r.tickers.length > 0 && (todos || !(r.data_com && r.data_com < hoje)));
  return json({ dados: itens });
}
