// ============================================================
// Arquiteto de Valor — Edge Function: afiliados v1
// Links de afiliados por marketplace (assistente de compras). Configuração
// GLOBAL do sistema, editada só por admin em /admin/afiliados.
//
//   GET    /afiliados                lista (qualquer usuário autenticado)
//   PUT    /afiliados/<marketplace>  grava/atualiza (admin)
//   DELETE /afiliados/<marketplace>  remove (admin)
//
// A proteção real é a RLS de config_afiliados (20261218000001): só admin
// escreve. O handler traduz "0 linhas / violação de RLS" em 403. Módulo sem
// resolverContexto: configuração do sistema, nunca dado de agregado.
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import {
  json, erro, db, autenticar, corsPreFlight, comOrigem, type Db,
} from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import { MARKETPLACES, LIMITE_IDENTIFICADOR, validarModeloLink } from "./modelo.ts";

const COLUNAS = "marketplace, identificador, modelo_link, ativo, peso, atualizado_em";

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const partes = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = partes.indexOf("afiliados");
  const marketplace = idx >= 0 ? partes[idx + 1] ?? null : null;
  const c = db(req);

  try {
    if (!marketplace) {
      if (req.method === "GET") return await listar(c);
      return erro("Método não suportado", 405);
    }
    if (!(MARKETPLACES as readonly string[]).includes(marketplace)) return erro("Marketplace desconhecido", 404);
    if (req.method === "PUT")    return await gravar(c, marketplace, await req.json().catch(() => ({})), userId);
    if (req.method === "DELETE") return await remover(c, marketplace, userId);
    return erro("Método não suportado", 405);
  } catch (e) {
    logError("Handler principal afiliados", e);
    return erro("Erro interno", 500);
  }
}));

async function listar(c: Db) {
  const { data, error } = await c.from("config_afiliados").select(COLUNAS).order("marketplace", { ascending: true });
  if (error) { logError("Listar afiliados", error); return erro("Erro ao buscar configuração", 500); }
  return json({ dados: data ?? [] });
}

async function gravar(c: Db, marketplace: string, body: Record<string, unknown>, userId: string) {
  const campos: Record<string, unknown> = {};

  if (body.identificador !== undefined) {
    if (body.identificador === null || body.identificador === "") campos.identificador = null;
    else if (typeof body.identificador !== "string" || body.identificador.trim().length > LIMITE_IDENTIFICADOR) {
      return erro(`identificador deve ter no máximo ${LIMITE_IDENTIFICADOR} caracteres`);
    } else campos.identificador = body.identificador.trim();
  }
  if (body.modelo_link !== undefined) {
    if (body.modelo_link === null || body.modelo_link === "") campos.modelo_link = null;
    else {
      if (typeof body.modelo_link !== "string") return erro("modelo_link deve ser texto");
      const modelo = body.modelo_link.trim();
      const e = validarModeloLink(modelo);
      if (e) return erro(e);
      campos.modelo_link = modelo;
    }
  }
  if (body.peso !== undefined) {
    const p = Number(body.peso);
    if (!Number.isInteger(p) || p < 1 || p > 10) return erro("peso deve ser um inteiro entre 1 e 10");
    campos.peso = p;
  }
  if (body.ativo !== undefined) {
    if (typeof body.ativo !== "boolean") return erro("ativo deve ser verdadeiro ou falso");
    campos.ativo = body.ativo;
  }
  if (Object.keys(campos).length === 0) return erro("Nenhum campo enviado");

  const { data, error } = await c.from("config_afiliados")
    .upsert({ marketplace, ...campos, atualizado_em: new Date().toISOString(), atualizado_por: userId }, { onConflict: "marketplace" })
    .select(COLUNAS)
    .maybeSingle();
  if (error) {
    // 42501 = política de RLS recusou: quem chamou não é admin.
    if (error.code === "42501") return erro("Só administradores podem alterar os links de afiliados", 403);
    logError("Gravar afiliado", error);
    return erro("Erro ao salvar configuração", 500);
  }
  if (!data) return erro("Só administradores podem alterar os links de afiliados", 403);
  return json({ dados: data });
}

async function remover(c: Db, marketplace: string, userId: string) {
  // DELETE por não-admin é filtrado pela RLS (0 linhas) e seria indistinguível de "não existia":
  // confere o papel antes para responder 403 de verdade.
  const { data: eu } = await c.from("usuarios").select("admin").eq("id", userId).maybeSingle();
  if (!eu?.admin) return erro("Só administradores podem alterar os links de afiliados", 403);
  const { data, error } = await c.from("config_afiliados").delete().eq("marketplace", marketplace).select("marketplace");
  if (error) { logError("Remover afiliado", error); return erro("Erro ao remover configuração", 500); }
  return json({ ok: true, removidos: data?.length ?? 0 });
}
