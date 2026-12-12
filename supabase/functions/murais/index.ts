// ============================================================
// Arquiteto de Valor — Edge Function: murais v1
// Notas estilo post-it organizadas em quadros kanban.
// Módulo 100% pessoal — sem resolverContexto/usuários agregados.
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import {
  json, erro, db, autenticar, verificarExistencia, validarCor,
  camposParaAtualizar, corsPreFlight, type Db,
} from "../_shared/utils.ts";
import { comOrigem } from "../_shared/utils.ts";
import { logError, logRequest, logResponse, logSuccess } from "../_shared/logger.ts";

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const url    = new URL(req.url);
  const partes = url.pathname.split("/").filter(Boolean);
  const idx    = partes.indexOf("murais");
  const seg1   = idx >= 0 ? partes[idx + 1] ?? null : null;
  const seg2   = idx >= 0 ? partes[idx + 2] ?? null : null;
  const seg3   = idx >= 0 ? partes[idx + 3] ?? null : null;
  const m      = req.method;
  const c      = db(req);

  // `seg1` pode ser: ausente (coleção de murais), "colunas"/"notas" (sub-
  // recurso por id próprio) ou o UUID de um mural.
  const ehColuna = seg1 === "colunas";
  const ehNota   = seg1 === "notas";
  const muralId  = !ehColuna && !ehNota ? seg1 : null;

  try {
    // ── /murais ──────────────────────────────────────────────
    if (!seg1) {
      if (m === "GET")  return await listarMurais(c, userId);
      if (m === "POST") return await criarMural(c, await req.json().catch(() => ({})), userId);
      return erro("Método não suportado", 405);
    }

    // ── /murais/colunas/:id[/notas] ──────────────────────────
    if (ehColuna && seg2 && !seg3) {
      if (m === "PUT")    return await editarColuna(c, seg2, await req.json().catch(() => ({})), userId);
      if (m === "DELETE") return await excluirColuna(c, seg2, userId);
      return erro("Método não suportado", 405);
    }
    if (ehColuna && seg2 && seg3 === "notas") {
      if (m === "POST") return await criarNota(c, seg2, await req.json().catch(() => ({})), userId);
      return erro("Método não suportado", 405);
    }

    // ── /murais/notas?ativo_id=|objetivo_id=|relatorio_id=|transacao_id= ──
    if (ehNota && !seg2) {
      if (m === "GET") return await listarNotasVinculadas(c, userId, url.searchParams);
      return erro("Método não suportado", 405);
    }

    // ── /murais/notas/:id[/mover] ────────────────────────────
    if (ehNota && seg2 && !seg3) {
      if (m === "PUT")    return await editarNota(c, seg2, await req.json().catch(() => ({})), userId);
      if (m === "DELETE") return await excluirNota(c, seg2, userId);
      return erro("Método não suportado", 405);
    }
    if (ehNota && seg2 && seg3 === "mover") {
      if (m === "PUT") return await moverNota(c, seg2, await req.json().catch(() => ({})), userId);
      return erro("Método não suportado", 405);
    }

    // ── /murais/:id ───────────────────────────────────────────
    if (muralId && !seg2) {
      if (m === "GET")    return await buscarMural(c, muralId, userId);
      if (m === "PUT")    return await editarMural(c, muralId, await req.json().catch(() => ({})), userId);
      if (m === "DELETE") return await excluirMural(c, muralId, userId);
      return erro("Método não suportado", 405);
    }

    // ── /murais/:id/colunas[/ordem] ──────────────────────────
    if (muralId && seg2 === "colunas" && !seg3) {
      if (m === "POST") return await criarColuna(c, muralId, await req.json().catch(() => ({})), userId);
      return erro("Método não suportado", 405);
    }
    if (muralId && seg2 === "colunas" && seg3 === "ordem") {
      if (m === "PUT") return await reordenarColunas(c, muralId, await req.json().catch(() => ({})), userId);
      return erro("Método não suportado", 405);
    }

    return erro("Rota não encontrada", 404);
  } catch (e) {
    logError("Handler principal murais", e);
    return erro("Erro interno", 500);
  }
}));

// ── GET /murais ──────────────────────────────────────────────

async function listarMurais(c: Db, userId: string) {
  logRequest("GET", "/murais");

  const { data, error } = await c
    .from("murais")
    .select("*")
    .eq("user_id", userId)
    .order("nome", { ascending: true });

  if (error) { logError("Listar murais", error); return erro(error.message); }

  logResponse(200, { count: data?.length });
  return json({ dados: data ?? [] });
}

// ── POST /murais ─────────────────────────────────────────────

async function criarMural(c: Db, body: Record<string, unknown>, userId: string) {
  logRequest("POST", "/murais", body);

  const nome = String(body.nome ?? "").trim();
  if (nome.length < 1 || nome.length > 100) {
    return erro("nome deve ter entre 1 e 100 caracteres");
  }

  const { data, error } = await c.from("murais").insert({
    user_id:   userId,
    nome,
    descricao: body.descricao ?? null,
  }).select().single();

  if (error) { logError("Criar mural", error); return erro(error.message); }

  logSuccess("Mural criado", { id: data.id });
  logResponse(201, data);
  return json({ dados: data }, 201);
}

// ── GET /murais/:id — detalhe expandido (colunas + notas) ────

async function buscarMural(c: Db, id: string, userId: string) {
  logRequest("GET", `/murais/${id}`);

  const { data: mural, error: eMural } = await c
    .from("murais").select("*").eq("id", id).eq("user_id", userId).single();
  if (eMural || !mural) { logResponse(404); return erro("Mural não encontrado", 404); }

  const { data: colunas, error: eColunas } = await c
    .from("murais_colunas").select("*").eq("mural_id", id).order("ordem", { ascending: true });
  if (eColunas) { logError("Buscar colunas do mural", eColunas); return erro(eColunas.message); }

  const colunaIds = (colunas ?? []).map((col: { id: string }) => col.id);
  const { data: notas, error: eNotas } = colunaIds.length > 0
    ? await c.from("murais_notas").select("*").in("coluna_id", colunaIds).order("ordem", { ascending: true })
    : { data: [] as unknown[], error: null };
  if (eNotas) { logError("Buscar notas do mural", eNotas); return erro(eNotas.message); }

  const colunasComNotas = (colunas ?? []).map((col: { id: string }) => ({
    ...col,
    notas: (notas ?? []).filter((n: { coluna_id: string }) => n.coluna_id === col.id),
  }));

  logResponse(200, { id });
  return json({ dados: { ...mural, colunas: colunasComNotas } });
}

// ── PUT /murais/:id ───────────────────────────────────────────

async function editarMural(c: Db, id: string, body: Record<string, unknown>, userId: string) {
  logRequest("PUT", `/murais/${id}`, body);

  const naoEncontrado = await verificarExistencia(c, "murais", id, "Mural não encontrado", userId);
  if (naoEncontrado) return naoEncontrado;

  if (body.nome !== undefined) {
    if (typeof body.nome !== "string") return erro("nome deve ser texto");
    const nome = body.nome.trim();
    if (nome.length < 1 || nome.length > 100) return erro("nome deve ter entre 1 e 100 caracteres");
  }

  const campos = camposParaAtualizar(body, ["nome", "descricao"]);
  if (typeof campos.nome === "string") campos.nome = campos.nome.trim();
  campos.atualizado_em = new Date().toISOString();

  const { data, error } = await c.from("murais").update(campos).eq("id", id).select().single();
  if (error) { logError("Editar mural", error); return erro(error.message); }

  logSuccess("Mural atualizado", { id });
  logResponse(200, data);
  return json({ dados: data });
}

// ── DELETE /murais/:id ────────────────────────────────────────

async function excluirMural(c: Db, id: string, userId: string) {
  logRequest("DELETE", `/murais/${id}`);

  const naoEncontrado = await verificarExistencia(c, "murais", id, "Mural não encontrado", userId);
  if (naoEncontrado) return naoEncontrado;

  const { error } = await c.from("murais").delete().eq("id", id);
  if (error) { logError("Excluir mural", error); return erro(error.message); }

  logSuccess("Mural excluído", { id });
  logResponse(200, { mensagem: "Mural excluído" });
  return json({ mensagem: "Mural excluído com sucesso" });
}

// ── POST /murais/:id/colunas ──────────────────────────────────

async function criarColuna(c: Db, muralId: string, body: Record<string, unknown>, userId: string) {
  logRequest("POST", `/murais/${muralId}/colunas`, body);

  const naoEncontrado = await verificarExistencia(c, "murais", muralId, "Mural não encontrado", userId);
  if (naoEncontrado) return naoEncontrado;

  const nome = String(body.nome ?? "").trim();
  if (nome.length < 1 || nome.length > 60) return erro("nome deve ter entre 1 e 60 caracteres");

  const corErr = validarCor(body.cor);
  if (corErr) return corErr;

  // MAX(ordem)+1 pode colidir com outra criação simultânea (UNIQUE
  // mural_id+ordem) — nesse caso (23505) relê o máximo e tenta de novo.
  let data: Record<string, unknown> | null = null;
  let error: { code?: string; message: string } | null = null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const { data: ultima } = await c
      .from("murais_colunas").select("ordem").eq("mural_id", muralId)
      .order("ordem", { ascending: false }).limit(1).maybeSingle();
    const ordem = ((ultima as { ordem: number } | null)?.ordem ?? -1) + 1;

    ({ data, error } = await c.from("murais_colunas").insert({
      user_id:  userId,
      mural_id: muralId,
      nome,
      cor:      body.cor ?? null,
      ordem,
    }).select().single());
    if (error?.code !== "23505") break;
  }

  if (error || !data) { logError("Criar coluna", error); return erro(error?.message ?? "Erro ao criar coluna"); }

  logSuccess("Coluna criada", { id: data.id, mural_id: muralId });
  logResponse(201, data);
  return json({ dados: data }, 201);
}

// ── PUT /murais/:id/colunas/ordem ─────────────────────────────

async function reordenarColunas(c: Db, muralId: string, body: Record<string, unknown>, userId: string) {
  logRequest("PUT", `/murais/${muralId}/colunas/ordem`, body);

  const naoEncontrado = await verificarExistencia(c, "murais", muralId, "Mural não encontrado", userId);
  if (naoEncontrado) return naoEncontrado;

  const ordem = body.ordem;
  if (!Array.isArray(ordem) || ordem.length === 0) return erro("ordem (array de ids) é obrigatório");

  const { error } = await c.rpc("fn_reordenar_colunas", {
    p_mural_id: muralId,
    p_ordem_colunas: ordem,
  });
  if (error) { logError("Reordenar colunas", error); return erro(error.message); }

  logSuccess("Colunas reordenadas", { mural_id: muralId });
  logResponse(200, { ok: true });
  return json({ dados: { ok: true } });
}

// ── PUT /murais/colunas/:id ───────────────────────────────────

async function editarColuna(c: Db, id: string, body: Record<string, unknown>, userId: string) {
  logRequest("PUT", `/murais/colunas/${id}`, body);

  const naoEncontrado = await verificarExistencia(c, "murais_colunas", id, "Coluna não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;

  if (body.nome !== undefined) {
    if (typeof body.nome !== "string") return erro("nome deve ser texto");
    const nome = body.nome.trim();
    if (nome.length < 1 || nome.length > 60) return erro("nome deve ter entre 1 e 60 caracteres");
  }
  const corErr = validarCor(body.cor);
  if (corErr) return corErr;

  const campos = camposParaAtualizar(body, ["nome", "cor"]);
  if (typeof campos.nome === "string") campos.nome = campos.nome.trim();
  campos.atualizado_em = new Date().toISOString();

  const { data, error } = await c.from("murais_colunas").update(campos).eq("id", id).select().single();
  if (error) { logError("Editar coluna", error); return erro(error.message); }

  logSuccess("Coluna atualizada", { id });
  logResponse(200, data);
  return json({ dados: data });
}

// ── DELETE /murais/colunas/:id ────────────────────────────────

async function excluirColuna(c: Db, id: string, userId: string) {
  logRequest("DELETE", `/murais/colunas/${id}`);

  const naoEncontrado = await verificarExistencia(c, "murais_colunas", id, "Coluna não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;

  const { error } = await c.from("murais_colunas").delete().eq("id", id);
  if (error) { logError("Excluir coluna", error); return erro(error.message); }

  logSuccess("Coluna excluída", { id });
  logResponse(200, { mensagem: "Coluna excluída" });
  return json({ mensagem: "Coluna excluída com sucesso" });
}

// Valida largura/altura (px) do post-it, se enviados — mesma faixa do
// clamp aplicado no frontend durante o redimensionamento (ver NotaCard.tsx)
// e da constraint CHECK em murais_notas.
function validarTamanho(largura: unknown, altura: unknown): Response | null {
  if (largura !== undefined && largura !== null) {
    if (typeof largura !== "number" || !Number.isInteger(largura) || largura < 160 || largura > 360) {
      return erro("largura deve ser um inteiro entre 160 e 360");
    }
  }
  if (altura !== undefined && altura !== null) {
    if (typeof altura !== "number" || !Number.isInteger(altura) || altura < 100 || altura > 480) {
      return erro("altura deve ser um inteiro entre 100 e 480");
    }
  }
  return null;
}

// Confere que transacao_id/objetivo_id/ativo_id (se enviados) pertencem ao
// mesmo usuário — a FK por si só não garante posse, só que a linha existe em
// algum user_id (mesmo padrão de objetivos para conta_id/categoria_id).
// `relatorio_id` referencia uma tabela COMPARTILHADA (inv_relatorios_fii,
// sem user_id) — a validação ali é só de existência.
async function validarPosseVinculos(
  c: Db, userId: string, body: Record<string, unknown>,
): Promise<Response | null> {
  if (body.transacao_id) {
    const { data } = await c.from("transacoes").select("id").eq("id", body.transacao_id).eq("user_id", userId).single();
    if (!data) return erro("Lançamento não encontrado", 404);
  }
  if (body.objetivo_id) {
    const { data } = await c.from("objetivos").select("id").eq("id", body.objetivo_id).eq("user_id", userId).single();
    if (!data) return erro("Objetivo não encontrado", 404);
  }
  if (body.ativo_id) {
    const { data } = await c.from("inv_ativos").select("id").eq("id", body.ativo_id).eq("user_id", userId).single();
    if (!data) return erro("Ativo não encontrado", 404);
  }
  if (body.relatorio_id) {
    const { data } = await c.from("inv_relatorios_fii").select("id").eq("id", body.relatorio_id).single();
    if (!data) return erro("Relatório não encontrado", 404);
  }
  return null;
}

// ── POST /murais/colunas/:id/notas ────────────────────────────

async function criarNota(c: Db, colunaId: string, body: Record<string, unknown>, userId: string) {
  logRequest("POST", `/murais/colunas/${colunaId}/notas`, body);

  const naoEncontrado = await verificarExistencia(c, "murais_colunas", colunaId, "Coluna não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;

  const texto = String(body.texto ?? "").trim();
  if (texto.length < 1) return erro("texto é obrigatório");
  if (texto.length > 2000) return erro("texto deve ter no máximo 2000 caracteres");

  const corErr = validarCor(body.cor);
  if (corErr) return corErr;

  const tamanhoErr = validarTamanho(body.largura, body.altura);
  if (tamanhoErr) return tamanhoErr;

  const erroVinculos = await validarPosseVinculos(c, userId, body);
  if (erroVinculos) return erroVinculos;

  // MAX(ordem)+1 pode colidir com outra criação simultânea (UNIQUE
  // coluna_id+ordem) — nesse caso (23505) relê o máximo e tenta de novo.
  let data: Record<string, unknown> | null = null;
  let error: { code?: string; message: string } | null = null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const { data: ultima } = await c
      .from("murais_notas").select("ordem").eq("coluna_id", colunaId)
      .order("ordem", { ascending: false }).limit(1).maybeSingle();
    const ordem = ((ultima as { ordem: number } | null)?.ordem ?? -1) + 1;

    ({ data, error } = await c.from("murais_notas").insert({
      user_id:      userId,
      coluna_id:    colunaId,
      texto,
      cor:          body.cor ?? "#fef08a",
      prazo:        body.prazo ?? null,
      ordem,
      transacao_id: body.transacao_id ?? null,
      objetivo_id:  body.objetivo_id ?? null,
      ativo_id:     body.ativo_id ?? null,
      relatorio_id: body.relatorio_id ?? null,
      largura:      body.largura ?? null,
      altura:       body.altura ?? null,
    }).select().single());
    if (error?.code !== "23505") break;
  }

  if (error || !data) { logError("Criar nota", error); return erro(error?.message ?? "Erro ao criar nota"); }

  logSuccess("Nota criada", { id: data.id, coluna_id: colunaId });
  logResponse(201, data);
  return json({ dados: data }, 201);
}

// ── GET /murais/notas?ativo_id=|objetivo_id=|relatorio_id=|transacao_id= ──
// Lista notas do usuário por vínculo, direto, sem passar pelo mural/coluna
// — alimenta a exibição "Notas" na própria página do ativo/objetivo/
// relatório (DetalheInvestimentoPage, ObjetivoDetalhe), sem precisar abrir
// o mural "B3"/"Objetivos". Exige ao menos um filtro — nunca lista TODAS
// as notas do usuário por essa rota.

async function listarNotasVinculadas(c: Db, userId: string, params: URLSearchParams) {
  const ativoId     = params.get("ativo_id");
  const objetivoId  = params.get("objetivo_id");
  const relatorioId = params.get("relatorio_id");
  const transacaoId = params.get("transacao_id");
  logRequest("GET", "/murais/notas", { ativoId, objetivoId, relatorioId, transacaoId });

  if (!ativoId && !objetivoId && !relatorioId && !transacaoId) {
    return erro("Informe ao menos um filtro (ativo_id, objetivo_id, relatorio_id ou transacao_id)", 400);
  }

  let query = c.from("murais_notas").select("*").eq("user_id", userId);
  if (ativoId)     query = query.eq("ativo_id", ativoId);
  if (objetivoId)  query = query.eq("objetivo_id", objetivoId);
  if (relatorioId) query = query.eq("relatorio_id", Number(relatorioId));
  if (transacaoId) query = query.eq("transacao_id", transacaoId);

  const { data, error } = await query.order("criado_em", { ascending: false });
  if (error) { logError("Listar notas vinculadas", error); return erro(error.message); }

  logResponse(200, { count: data?.length });
  return json({ dados: data ?? [] });
}

// ── PUT /murais/notas/:id ─────────────────────────────────────

async function editarNota(c: Db, id: string, body: Record<string, unknown>, userId: string) {
  logRequest("PUT", `/murais/notas/${id}`, body);

  const naoEncontrado = await verificarExistencia(c, "murais_notas", id, "Nota não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;

  if (body.texto !== undefined) {
    if (typeof body.texto !== "string") return erro("texto deve ser texto");
    const texto = body.texto.trim();
    if (texto.length < 1) return erro("texto é obrigatório");
    if (texto.length > 2000) return erro("texto deve ter no máximo 2000 caracteres");
  }
  const corErr = validarCor(body.cor);
  if (corErr) return corErr;

  const tamanhoErr = validarTamanho(body.largura, body.altura);
  if (tamanhoErr) return tamanhoErr;

  const erroVinculos = await validarPosseVinculos(c, userId, body);
  if (erroVinculos) return erroVinculos;

  const campos = camposParaAtualizar(body, ["texto", "cor", "prazo", "transacao_id", "objetivo_id", "ativo_id", "relatorio_id", "largura", "altura"]);
  if (campos.texto !== undefined) campos.texto = String(campos.texto).trim();
  campos.atualizado_em = new Date().toISOString();

  const { data, error } = await c.from("murais_notas").update(campos).eq("id", id).select().single();
  if (error) { logError("Editar nota", error); return erro(error.message); }

  logSuccess("Nota atualizada", { id });
  logResponse(200, data);
  return json({ dados: data });
}

// ── PUT /murais/notas/:id/mover ───────────────────────────────

async function moverNota(c: Db, id: string, body: Record<string, unknown>, userId: string) {
  logRequest("PUT", `/murais/notas/${id}/mover`, body);

  const naoEncontrado = await verificarExistencia(c, "murais_notas", id, "Nota não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;

  const colunaId = body.coluna_id;
  const ordem    = body.ordem;
  if (!colunaId) return erro("coluna_id é obrigatório");
  if (typeof ordem !== "number" || !Number.isInteger(ordem) || ordem < 0) {
    return erro("ordem deve ser um inteiro >= 0");
  }

  const naoEncontradoColuna = await verificarExistencia(c, "murais_colunas", String(colunaId), "Coluna não encontrada", userId);
  if (naoEncontradoColuna) return naoEncontradoColuna;

  const { error } = await c.rpc("fn_mover_nota", {
    p_nota_id: id,
    p_coluna_id: colunaId,
    p_nova_ordem: ordem,
  });
  if (error) { logError("Mover nota", error); return erro(error.message); }

  logSuccess("Nota movida", { id, coluna_id: colunaId, ordem });
  logResponse(200, { ok: true });
  return json({ dados: { ok: true } });
}

// ── DELETE /murais/notas/:id ──────────────────────────────────

async function excluirNota(c: Db, id: string, userId: string) {
  logRequest("DELETE", `/murais/notas/${id}`);

  const naoEncontrado = await verificarExistencia(c, "murais_notas", id, "Nota não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;

  const { error } = await c.from("murais_notas").delete().eq("id", id);
  if (error) { logError("Excluir nota", error); return erro(error.message); }

  logSuccess("Nota excluída", { id });
  logResponse(200, { mensagem: "Nota excluída" });
  return json({ mensagem: "Nota excluída com sucesso" });
}
