// ============================================================
// Arquiteto de Valor — Edge Function: categorias v7
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import { json, erro, db, autenticar, extrairId,
         verificarExistencia, validarCor, camposParaAtualizar, corsPreFlight,
         resolverContexto } from "../_shared/utils.ts";
import { comOrigem } from "../_shared/utils.ts";
import { logDebug, logError, logInfo, logRequest, logResponse, logSuccess, logWarn } from "../_shared/logger.ts";

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();
  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const id = extrairId(req, "categorias");
  const m  = req.method;
  const c  = db(req);
  const url = new URL(req.url);

  try {
    // Mesmo raciocínio de contas/index.ts: GET aceita o contexto de um
    // agregado com EXTRATO liberado (categorias são visíveis globalmente
    // pro módulo, sem escopo por conta).
    if (m === "GET" && !id) {
      const ctx = await resolverContexto(req, c, userId, ["EXTRATO"]);
      if (ctx instanceof Response) return ctx;
      return await listar(c, url.searchParams, ctx.userId);
    }
    if (m === "GET" && id) {
      const ctx = await resolverContexto(req, c, userId, ["EXTRATO"]);
      if (ctx instanceof Response) return ctx;
      return await buscarPorId(c, id, ctx.userId);
    }
    if (m === "POST")          return await criar(c, await req.json(), userId);
    if (m === "PUT"    &&  id) return await editar(c, id, await req.json());
    if (m === "DELETE" &&  id) return await excluir(c, id);
    return erro("Rota não encontrada", 404);
  } catch (e) { 
    logError("Handler principal", e);
    return erro("Erro interno", 500); 
  }
}));

async function listar(c: ReturnType<typeof db>, params: URLSearchParams, contextoUserId: string) {
  logRequest("GET", "/categorias", { params: Object.fromEntries(params) });

  const hierarquia = params.get("hierarquia") === "true";
  const apenasRaiz = params.get("apenas_pai")  === "true";
  const ativa      = params.get("ativa");

  // Filtro explícito por user_id do contexto ativo — mesmo motivo de
  // contas/index.ts::listar(): a policy adicional de agregado passou a
  // devolver a união própria+do dono, sem isso "Meus dados" vazaria.
  let q = c.from("categorias").select("*").eq("user_id", contextoUserId).order("descricao");
  if (apenasRaiz)     q = q.is("id_pai", null);
  if (ativa !== null) q = q.eq("ativa", ativa === "true");

  const { data, error } = await q;
  if (error) {
    logError("Listar categorias", error);
    return erro(error.message);
  }

  if (hierarquia) {
    const pais   = (data ?? []).filter((x: Record<string,unknown>) => !x.id_pai);
    const filhos = (data ?? []).filter((x: Record<string,unknown>) =>  x.id_pai);
    const result = { dados: pais.map((p: Record<string,unknown>) => ({
      ...p,
      subcategorias: filhos.filter((f: Record<string,unknown>) => f.id_pai === p.id),
    }))};
    logResponse(200, { count: pais.length });
    return json(result);
  }
  
  logResponse(200, { count: data?.length });
  return json({ dados: data });
}

async function buscarPorId(c: ReturnType<typeof db>, id: string, contextoUserId: string) {
  logRequest("GET", `/categorias/${id}`);

  const { data, error } = await c.from("categorias").select("*")
    .eq("id", id).eq("user_id", contextoUserId).single();
  if (error) {
    logResponse(404);
    return erro("Categoria não encontrada", 404);
  }

  if (!data.id_pai) {
    const { data: subs } = await c.from("categorias").select("*").eq("id_pai", id).order("descricao");
    const result = { ...data, subcategorias: subs ?? [] };
    logResponse(200, { id, hasSubs: true });
    return json(result);
  }
  
  logResponse(200, { id, isSubcategory: true });
  return json(data);
}

async function criar(c: ReturnType<typeof db>, body: Record<string, unknown>, userId: string) {
  logRequest("POST", "/categorias", body);
  
  if (!body.descricao || String(body.descricao).length < 1) {
    logResponse(400, { erro: "descricao é obrigatória" });
    return erro("descricao é obrigatória", 400);
  }
  if (String(body.descricao).length > 50) {
    logResponse(400, { erro: "descricao deve ter no máximo 50 caracteres" });
    return erro("descricao deve ter no máximo 50 caracteres", 400);
  }
  
  const corInvalida = validarCor(body.cor);
  if (corInvalida) return corInvalida;

  // Regra de hierarquia — máximo 2 níveis
  if (body.id_pai) {
    const { data: pai, error: ep } = await c.from("categorias")
      .select("id,id_pai").eq("id", body.id_pai).single();
    if (ep) {
      logResponse(404, { erro: "Categoria pai não encontrada" });
      return erro("Categoria pai não encontrada", 404);
    }
    if (pai.id_pai) {
      logResponse(422, { erro: "Máximo 2 níveis de hierarquia" });
      return erro("Máximo 2 níveis de hierarquia");
    }
  }

  // Subcategoria nova herda a marca "esporádica" do pai quando o corpo não a informa.
  let esporadica = body.despesa_esporadica === true;
  if (body.id_pai && body.despesa_esporadica === undefined) {
    const { data: paiEsp } = await c.from("categorias")
      .select("despesa_esporadica").eq("id", body.id_pai).single();
    esporadica = paiEsp?.despesa_esporadica === true;
  }

  const { data, error } = await c.from("categorias").insert({
    user_id: userId, descricao: body.descricao,
    id_pai: body.id_pai ?? null, icone: body.icone ?? null,
    cor: body.cor ?? null, ativa: true,
    despesa_esporadica: esporadica,
  }).select().single();

  if (error) {
    logError("Criar categoria", error);
    if (error.message.includes("uq_categorias_user_pai_descricao")) {
      logResponse(409, { erro: "Categoria já existe neste nível" });
      return erro("Já existe uma categoria com este nome neste nível", 409);
    }
    return erro(error.message);
  }
  
  logSuccess("Categoria criada", { id: data.id, descricao: data.descricao });
  logResponse(201, data);
  return json(data, 201);
}

async function editar(c: ReturnType<typeof db>, id: string, body: Record<string, unknown>) {
  logRequest("PUT", `/categorias/${id}`, body);

  // Buscar a categoria atual para checar `protegida`
  const { data: atual, error: eAtual } = await c.from("categorias")
    .select("protegida").eq("id", id).single();
  if (eAtual || !atual) {
    logResponse(404, { erro: "Categoria não encontrada" });
    return erro("Categoria não encontrada", 404);
  }

  // Categoria protegida: somente `cor` e `icone` podem ser alterados.
  if (atual.protegida === true) {
    const camposBloqueados = ["descricao", "ativa", "id_pai"];
    const tentaAlterarBloqueado = camposBloqueados.some(k => body[k] !== undefined);
    if (tentaAlterarBloqueado) {
      logResponse(400, { erro: "Categoria protegida: apenas cor e ícone podem ser alterados" });
      return erro("Categoria protegida: apenas cor e ícone podem ser alterados", 400);
    }
  }

  if (body.descricao !== undefined &&
     (String(body.descricao).length < 1 || String(body.descricao).length > 50)) {
    logResponse(400, { erro: "descricao deve ter entre 1 e 50 caracteres" });
    return erro("descricao deve ter entre 1 e 50 caracteres", 400);
  }

  const corInvalida = validarCor(body.cor);
  if (corInvalida) return corInvalida;

  // Regra de hierarquia — máximo 2 níveis (mesma checagem de criar()).
  // A UI atual só oferece categorias-raiz no seletor de pai, então não é
  // alcançável por lá — mas o endpoint em si aceitava qualquer id_pai,
  // incluindo o de uma subcategoria, criando um 3º nível não suportado pelo
  // resto do sistema (agrupamento por categoria pai em relatórios, cascata
  // de inativação).
  if (body.id_pai !== undefined && body.id_pai) {
    if (body.id_pai === id) {
      logResponse(422, { erro: "Uma categoria não pode ser pai dela mesma" });
      return erro("Uma categoria não pode ser pai dela mesma", 422);
    }
    const { data: pai, error: ep } = await c.from("categorias")
      .select("id,id_pai").eq("id", body.id_pai).single();
    if (ep) {
      logResponse(404, { erro: "Categoria pai não encontrada" });
      return erro("Categoria pai não encontrada", 404);
    }
    if (pai.id_pai) {
      logResponse(422, { erro: "Máximo 2 níveis de hierarquia" });
      return erro("Máximo 2 níveis de hierarquia");
    }
  }

  // id_pai incluído para permitir mover subcategoria para outro pai
  const campos = camposParaAtualizar(body, ["descricao","icone","cor","ativa","id_pai","despesa_esporadica"]);
  const { data, error } = await c.from("categorias").update(campos).eq("id", id).select().single();

  if (error) {
    logError("Editar categoria", error);
    if (error.message.includes("CATEGORIA_PROTEGIDA")) {
      logResponse(400, { erro: "Apenas cor e ícone podem ser alterados" });
      return erro("Apenas cor e ícone podem ser alterados nesta categoria.", 400);
    }
    // 0 linhas atualizadas (.single() → PGRST116): a categoria é VISÍVEL pra
    // quem chamou mas não editável — caso de um agregado com Extrato liberado
    // (leitura via RLS de agregado; escrita só do dono). Antes caía em 400
    // genérico com a mensagem crua do PostgREST.
    if (error.code === "PGRST116") {
      logResponse(403, { erro: "Sem permissão para alterar esta categoria" });
      return erro("Sem permissão para alterar esta categoria.", 403);
    }
    return erro(error.message);
  }

  // Cascata: ao inativar categoria pai, inativa todas as filhas
  if (body.ativa === false && !atual.protegida) {
    const { error: eCasc } = await c.from("categorias")
      .update({ ativa: false })
      .eq("id_pai", id);
    if (eCasc) logError("Cascata inativar filhas", eCasc);
    else logSuccess("Subcategorias inativadas em cascata", { id_pai: id });
  }

  // "Despesa esporádica" é espelhada entre pai e filhas:
  //  - marcar/desmarcar o PAI aplica o mesmo valor a todas as filhas;
  //  - marcar/desmarcar uma FILHA leva o pai junto (pai fica marcado só se todas as filhas estiverem).
  if (typeof body.despesa_esporadica === "boolean" && !atual.protegida) {
    const marcada = body.despesa_esporadica;
    if (!data.id_pai) {
      const { error: eEsp } = await c.from("categorias")
        .update({ despesa_esporadica: marcada }).eq("id_pai", id);
      if (eEsp) logError("Cascata esporádica nas filhas", eEsp);
    } else {
      const { data: irmas, error: eIrmas } = await c.from("categorias")
        .select("despesa_esporadica").eq("id_pai", data.id_pai);
      if (eIrmas) logError("Ler irmãs (esporádica)", eIrmas);
      else {
        const todasMarcadas = (irmas ?? []).every((i) => i.despesa_esporadica === true);
        const { error: eEspPai } = await c.from("categorias")
          .update({ despesa_esporadica: todasMarcadas }).eq("id", data.id_pai);
        if (eEspPai) logError("Atualizar pai (esporádica)", eEspPai);
      }
    }
  }

  logSuccess("Categoria atualizada", { id });
  logResponse(200, data);
  return json(data);
}

async function excluir(c: ReturnType<typeof db>, id: string) {
  logRequest("DELETE", `/categorias/${id}`);

  // Buscar a categoria atual para checar `protegida` e existência
  const { data: atual, error: eAtual } = await c.from("categorias")
    .select("protegida").eq("id", id).single();
  if (eAtual || !atual) {
    logResponse(404, { erro: "Categoria não encontrada" });
    return erro("Categoria não encontrada", 404);
  }

  if (atual.protegida === true) {
    logResponse(400, { erro: "Categoria protegida não pode ser excluída" });
    return erro("Categoria protegida não pode ser excluída", 400);
  }

  const { error } = await c.from("categorias").delete().eq("id", id);
  if (error) {
    logError("Excluir categoria", error);
    if (error.message.includes("CATEGORIA_PROTEGIDA")) {
      logResponse(400, { erro: "Categoria protegida não pode ser excluída" });
      return erro("Esta categoria não pode ser excluída.", 400);
    }
    if (error.message.includes("CATEGORIA_COM_FILHOS")) {
      logResponse(409, { erro: "Categoria possui subcategorias" });
      return erro("Esta categoria possui subcategorias. Exclua as subcategorias primeiro.", 409);
    }
    if (error.message.includes("CATEGORIA_EM_USO")) {
      logResponse(409, { erro: "Categoria possui lançamentos" });
      return erro("Esta categoria possui lançamentos vinculados e não pode ser excluída.", 409);
    }
    return erro(error.message);
  }
  
  logSuccess("Categoria excluída", { id });
  logResponse(200, { mensagem: "Excluída com sucesso" });
  return json({ mensagem: "Categoria excluída com sucesso" });
}