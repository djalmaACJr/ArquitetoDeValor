// ============================================================
// Arquiteto de Valor — Edge Function: notas_rapidas v1
// Post-its soltos, sem mural/coluna — o botão flutuante disponível em
// qualquer página (components/ui/NotasRapidasFlutuante.tsx).
// Módulo 100% pessoal — sem resolverContexto/usuários agregados.
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import {
  json, erro, db, autenticar, verificarExistencia, validarCor,
  camposParaAtualizar, corsPreFlight, type Db,
} from "../_shared/utils.ts";
import { comOrigem } from "../_shared/utils.ts";
import { logError, logRequest, logResponse, logSuccess } from "../_shared/logger.ts";

// Espelha a constraint chk_notas_rapidas_altura (migration 20261212000008).
function validarAltura(altura: unknown): Response | null {
  if (altura === undefined || altura === null) return null;
  const n = Number(altura);
  if (!Number.isInteger(n) || n < 70 || n > 320) {
    return erro("altura deve ser um inteiro entre 70 e 320");
  }
  return null;
}

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const url    = new URL(req.url);
  const partes = url.pathname.split("/").filter(Boolean);
  const idx    = partes.indexOf("notas_rapidas");
  const id     = idx >= 0 ? partes[idx + 1] ?? null : null;
  const m      = req.method;
  const c      = db(req);

  try {
    // ── /notas_rapidas ───────────────────────────────────────
    if (!id) {
      if (m === "GET")  return await listarNotas(c, userId);
      if (m === "POST") return await criarNota(c, await req.json().catch(() => ({})), userId);
      return erro("Método não suportado", 405);
    }

    // ── /notas_rapidas/:id ───────────────────────────────────
    if (m === "PUT")    return await editarNota(c, id, await req.json().catch(() => ({})), userId);
    if (m === "DELETE") return await excluirNota(c, id, userId);
    return erro("Método não suportado", 405);
  } catch (e) {
    logError("Handler principal notas_rapidas", e);
    return erro("Erro interno", 500);
  }
}));

// ── GET /notas_rapidas ───────────────────────────────────────

async function listarNotas(c: Db, userId: string) {
  logRequest("GET", "/notas_rapidas");

  const { data, error } = await c
    .from("notas_rapidas")
    .select("*")
    .eq("user_id", userId)
    .order("criado_em", { ascending: false });

  if (error) { logError("Listar notas rápidas", error); return erro(error.message); }

  logResponse(200, { count: data?.length });
  return json({ dados: data ?? [] });
}

// ── POST /notas_rapidas ──────────────────────────────────────

async function criarNota(c: Db, body: Record<string, unknown>, userId: string) {
  logRequest("POST", "/notas_rapidas", body);

  const texto = String(body.texto ?? "").trim();
  if (texto.length < 1) return erro("texto é obrigatório");
  if (texto.length > 500) return erro("texto deve ter no máximo 500 caracteres");

  const corErr = validarCor(body.cor);
  if (corErr) return corErr;

  const alturaErr = validarAltura(body.altura);
  if (alturaErr) return alturaErr;

  const { data, error } = await c.from("notas_rapidas").insert({
    user_id: userId,
    texto,
    cor:     body.cor ?? "#fef08a",
    altura:  body.altura ?? null,
  }).select().single();

  if (error) { logError("Criar nota rápida", error); return erro(error.message); }

  logSuccess("Nota rápida criada", { id: data.id });
  logResponse(201, data);
  return json({ dados: data }, 201);
}

// ── PUT /notas_rapidas/:id ───────────────────────────────────

async function editarNota(c: Db, id: string, body: Record<string, unknown>, userId: string) {
  logRequest("PUT", `/notas_rapidas/${id}`, body);

  const naoEncontrado = await verificarExistencia(c, "notas_rapidas", id, "Nota não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;

  if (body.texto !== undefined) {
    if (typeof body.texto !== "string") return erro("texto deve ser texto");
    const texto = body.texto.trim();
    if (texto.length < 1) return erro("texto é obrigatório");
    if (texto.length > 500) return erro("texto deve ter no máximo 500 caracteres");
  }
  const corErr = validarCor(body.cor);
  if (corErr) return corErr;

  const alturaErr = validarAltura(body.altura);
  if (alturaErr) return alturaErr;

  const campos = camposParaAtualizar(body, ["texto", "cor", "altura"]);
  if (campos.texto !== undefined) campos.texto = String(campos.texto).trim();
  campos.atualizado_em = new Date().toISOString();

  const { data, error } = await c.from("notas_rapidas").update(campos).eq("id", id).select().single();
  if (error) { logError("Editar nota rápida", error); return erro(error.message); }

  logSuccess("Nota rápida atualizada", { id });
  logResponse(200, data);
  return json({ dados: data });
}

// ── DELETE /notas_rapidas/:id ─────────────────────────────────

async function excluirNota(c: Db, id: string, userId: string) {
  logRequest("DELETE", `/notas_rapidas/${id}`);

  const naoEncontrado = await verificarExistencia(c, "notas_rapidas", id, "Nota não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;

  const { error } = await c.from("notas_rapidas").delete().eq("id", id);
  if (error) { logError("Excluir nota rápida", error); return erro(error.message); }

  logSuccess("Nota rápida excluída", { id });
  logResponse(200, { mensagem: "Nota excluída" });
  return json({ mensagem: "Nota excluída com sucesso" });
}
