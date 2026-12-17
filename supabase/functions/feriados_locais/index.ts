// ============================================================
// Arquiteto de Valor — Edge Function: feriados_locais v1
// Feriados municipais/estaduais que o próprio usuário cadastra na Agenda
// (não existe base gratuita e confiável por município). Repetem todo ano
// (ano = null) ou valem num ano só. Módulo 100% pessoal — sem
// resolverContexto/usuários agregados.
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import {
  json, erro, db, autenticar, verificarExistencia, corsPreFlight, type Db,
} from "../_shared/utils.ts";
import { comOrigem } from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";

const DIAS_NO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // fevereiro aceita 29 (todo ano)

// Valida os campos enviados; devolve a mensagem de erro ou, em `campos`, o que gravar.
function validar(body: Record<string, unknown>, campos: Record<string, unknown>, criando: boolean): string | null {
  if (criando || body.nome !== undefined) {
    const nome = typeof body.nome === "string" ? body.nome.trim() : "";
    if (!nome) return "nome é obrigatório";
    if (nome.length > 100) return "nome deve ter no máximo 100 caracteres";
    campos.nome = nome;
  }
  for (const [k, max] of [["mes", 12], ["dia", 31]] as const) {
    if (!criando && body[k] === undefined) continue;
    const n = Number(body[k]);
    if (!Number.isInteger(n) || n < 1 || n > max) return `${k} deve ser um inteiro entre 1 e ${max}`;
    campos[k] = n;
  }
  if (body.ano !== undefined) {
    if (body.ano === null) campos.ano = null;
    else {
      const a = Number(body.ano);
      if (!Number.isInteger(a) || a < 1900 || a > 2200) return "ano deve estar entre 1900 e 2200";
      campos.ano = a;
    }
  }
  if (body.municipio !== undefined) {
    if (body.municipio === null || body.municipio === "") campos.municipio = null;
    else if (typeof body.municipio !== "string" || body.municipio.trim().length > 80) return "municipio deve ter no máximo 80 caracteres";
    else campos.municipio = body.municipio.trim();
  }
  if (body.ativo !== undefined) {
    if (typeof body.ativo !== "boolean") return "ativo deve ser verdadeiro ou falso";
    campos.ativo = body.ativo;
  }
  const mes = campos.mes as number | undefined, dia = campos.dia as number | undefined;
  if (mes && dia && dia > DIAS_NO_MES[mes - 1]) return "dia inválido para o mês";
  return null;
}

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const partes = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx    = partes.indexOf("feriados_locais");
  const id     = idx >= 0 ? partes[idx + 1] ?? null : null;
  const m      = req.method;
  const c      = db(req);

  try {
    if (!id) {
      if (m === "GET")  return await listar(c, userId);
      if (m === "POST") return await criar(c, await req.json().catch(() => ({})), userId);
      return erro("Método não suportado", 405);
    }
    if (m === "PUT")    return await editar(c, id, await req.json().catch(() => ({})), userId);
    if (m === "DELETE") return await excluir(c, id, userId);
    return erro("Método não suportado", 405);
  } catch (e) {
    logError("Handler principal feriados_locais", e);
    return erro("Erro interno", 500);
  }
}));

async function listar(c: Db, userId: string) {
  const { data, error } = await c.from("feriados_locais").select("*").eq("user_id", userId)
    .order("mes", { ascending: true }).order("dia", { ascending: true });
  if (error) return erro(error.message, 500);
  return json({ dados: data ?? [] });
}

async function criar(c: Db, body: Record<string, unknown>, userId: string) {
  const campos: Record<string, unknown> = {};
  const err = validar(body, campos, true);
  if (err) return erro(err);
  const { data, error } = await c.from("feriados_locais").insert({ user_id: userId, ...campos }).select().single();
  if (error) return erro(error.message, 500);
  return json({ dados: data }, 201);
}

async function editar(c: Db, id: string, body: Record<string, unknown>, userId: string) {
  const naoEncontrado = await verificarExistencia(c, "feriados_locais", id, "Feriado não encontrado", userId);
  if (naoEncontrado) return naoEncontrado;
  const campos: Record<string, unknown> = {};
  const err = validar(body, campos, false);
  if (err) return erro(err);
  if (Object.keys(campos).length === 0) return erro("Nenhum campo enviado para atualização");
  const { data, error } = await c.from("feriados_locais").update(campos).eq("id", id).eq("user_id", userId).select().single();
  if (error) return erro(error.message, 500);
  return json({ dados: data });
}

async function excluir(c: Db, id: string, userId: string) {
  const naoEncontrado = await verificarExistencia(c, "feriados_locais", id, "Feriado não encontrado", userId);
  if (naoEncontrado) return naoEncontrado;
  const { error } = await c.from("feriados_locais").delete().eq("id", id).eq("user_id", userId);
  if (error) return erro(error.message, 500);
  return json({ ok: true });
}
