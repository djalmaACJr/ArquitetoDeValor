// supabase/functions/investimentos/posicoes.ts
// Rotas /investimentos/posicoes e /investimentos/operacoes (extraído de index.ts).
import {
  json, erro, extrairId, verificarExistencia, camposParaAtualizar, buscarTodasLinhas,
} from "../_shared/utils.ts";
import { logError, logRequest, logSuccess } from "../_shared/logger.ts";
import { Db, STATUS_POSICAO, TIPOS_OPERACAO, TIPOS_ATIVO, contaExiste, ativoExiste, hojeISO } from "./shared.ts";

export async function rotaPosicoes(c: Db, req: Request, m: string, userId: string) {
  const id = extrairId(req, "posicoes");

  if (m === "GET" && !id) {
    const params = new URL(req.url).searchParams;
    logRequest("GET", "/investimentos/posicoes", { params: Object.fromEntries(params) });
    let q = c.from("inv_posicoes")
      .select("*, inv_ativos(ticker, nome, tipo_ativo), contas(nome)")
      .eq("user_id", userId)
      .order("data_compra", { ascending: false });
    const ativoId = params.get("ativo_id");
    const contaId = params.get("conta_id");
    const status  = params.get("status");
    if (ativoId) q = q.eq("ativo_id", ativoId);
    if (contaId) q = q.eq("conta_id", contaId);
    if (status && STATUS_POSICAO.includes(status)) q = q.eq("status", status);
    const { data, error } = await q;
    if (error) { logError("Listar posicoes", error); return erro(error.message); }
    // Enriquece com valor de mercado/rentabilidade por LOTE quando a consulta
    // é por ativo — só nesse caso vale o custo extra de olhar o snapshot.
    // O valor de mercado do par (ativo, conta) já existe (mesma fonte usada
    // pelo dashboard/ranking); aqui só distribui proporcionalmente por lote,
    // já que todos os lotes do mesmo título compartilham o mesmo preço por
    // unidade — soma dos lotes bate exatamente com o total mostrado alhures.
    const dados = ativoId ? await comValorMercadoPorLote(c, data ?? []) : data;
    return json({ dados });
  }

  if (m === "POST" && !id) {
    const body = await req.json();
    logRequest("POST", "/investimentos/posicoes", body);

    if (!body.ativo_id || !body.conta_id || body.quantidade == null || body.preco_custo == null || !body.data_compra) {
      return erro("Campos obrigatórios: ativo_id, conta_id, quantidade, preco_custo, data_compra");
    }
    if (!(await ativoExiste(c, body.ativo_id, userId))) return erro("Ativo não encontrado", 404);
    if (!(await contaExiste(c, body.conta_id, userId))) return erro("Conta não encontrada", 404);

    const qtd   = Number(body.quantidade);
    const preco = Number(body.preco_custo);
    if (!Number.isFinite(qtd) || qtd < 0)   return erro("quantidade deve ser >= 0");
    if (!Number.isFinite(preco) || preco < 0) return erro("preco_custo deve ser >= 0");
    if (body.status && !STATUS_POSICAO.includes(String(body.status))) {
      return erro(`status inválido: ${STATUS_POSICAO.join(" | ")}`);
    }

    // valor_custo é recalculado pelo trigger fn_inv_posicao_valor_custo
    const { data, error } = await c.from("inv_posicoes").insert({
      user_id:     userId,
      ativo_id:    body.ativo_id,
      conta_id:    body.conta_id,
      quantidade:  qtd,
      preco_custo: preco,
      data_compra: String(body.data_compra),
      status:      body.status ?? "ATIVA",
    }).select().single();
    if (error) { logError("Criar posicao", error); return erro(error.message); }
    logSuccess("Posição criada", { id: data.id });
    return json({ dados: data }, 201);
  }

  if (m === "PUT" && id) {
    const body = await req.json();
    logRequest("PUT", `/investimentos/posicoes/${id}`, body);
    const naoEncontrado = await verificarExistencia(c, "inv_posicoes", id, "Posição não encontrada", userId);
    if (naoEncontrado) return naoEncontrado;

    if (body.conta_id && !(await contaExiste(c, body.conta_id, userId))) return erro("Conta não encontrada", 404);
    if (body.ativo_id && !(await ativoExiste(c, body.ativo_id, userId))) return erro("Ativo não encontrado", 404);
    if (body.status && !STATUS_POSICAO.includes(String(body.status))) {
      return erro(`status inválido: ${STATUS_POSICAO.join(" | ")}`);
    }

    const campos = camposParaAtualizar(body, [
      "ativo_id", "conta_id", "quantidade", "preco_custo", "data_compra", "status", "rf_taxa",
    ]);
    const { data, error } = await c.from("inv_posicoes").update(campos).eq("id", id).select().single();
    if (error) { logError("Editar posicao", error); return erro(error.message); }
    return json({ dados: data });
  }

  if (m === "DELETE" && id) {
    logRequest("DELETE", `/investimentos/posicoes/${id}`);
    const naoEncontrado = await verificarExistencia(c, "inv_posicoes", id, "Posição não encontrada", userId);
    if (naoEncontrado) return naoEncontrado;
    // inv_operacoes referencia posicao com ON DELETE CASCADE — operações somem junto.
    const { error } = await c.from("inv_posicoes").delete().eq("id", id);
    if (error) { logError("Excluir posicao", error); return erro(error.message); }
    return json({ mensagem: "Posição excluída com sucesso" });
  }

  return erro("Rota não encontrada", 404);
}

// ============================================================
// /investimentos/operacoes
// ============================================================

export async function rotaOperacoes(c: Db, req: Request, m: string, userId: string, criadoPor: string = userId) {
  const id = extrairId(req, "operacoes");

  if (m === "GET") {
    const params = new URL(req.url).searchParams;
    logRequest("GET", "/investimentos/operacoes", { params: Object.fromEntries(params) });
    const posicaoId = params.get("posicao_id");
    const ativoId   = params.get("ativo_id");
    const tipoAtivo = params.get("tipo_ativo");
    const de        = params.get("de"); // data_operacao >= de (YYYY-MM-DD)
    const ate       = params.get("ate"); // data_operacao <= ate (YYYY-MM-DD)
    // Busca as 2 pernas de uma transferência de ativo (podem ser de ativos
    // diferentes — a origem pode já estar ENCERRADA, então não aparece num
    // filtro por ativo_id/posicao_id ATIVA). Usado pra pré-preencher a edição.
    const idPar     = params.get("id_par_transferencia");

    // inv_operacoes não tem ativo_id/tipo_ativo direto — resolve via posições
    // (RLS de inv_posicoes já escopa por user_id). Evita trazer TODAS as
    // operações do usuário só pra filtrar no cliente. Filtro por tipo_ativo
    // resolve em JS (não em query aninhada do PostgREST — mais simples e
    // seguro de acertar do que filtrar direto na tabela embutida).
    let posIdsFiltro: string[] | null = null;
    if (ativoId) {
      const { data: pos, error: errPos } = await c.from("inv_posicoes").select("id").eq("ativo_id", ativoId).eq("user_id", userId);
      if (errPos) { logError("Listar operacoes (posicoes do ativo)", errPos); return erro(errPos.message); }
      posIdsFiltro = (pos ?? []).map((p) => String(p.id));
    } else if (tipoAtivo && TIPOS_ATIVO.includes(tipoAtivo)) {
      const { data: pos, error: errPos } = await c.from("inv_posicoes")
        .select("id, inv_ativos(tipo_ativo)").eq("user_id", userId);
      if (errPos) { logError("Listar operacoes (posicoes por tipo)", errPos); return erro(errPos.message); }
      posIdsFiltro = (pos ?? [])
        .filter((p) => (p.inv_ativos as { tipo_ativo?: string } | null)?.tipo_ativo === tipoAtivo)
        .map((p) => String(p.id));
    }
    if (posIdsFiltro && posIdsFiltro.length === 0) return json({ dados: [] });

    const montar = (deReg: number, ateReg: number) => {
      let q = c.from("inv_operacoes")
        .select("*, inv_posicoes(ativo_id, rf_taxa, inv_ativos(ticker, nome, tipo_ativo, moeda)), contas(nome)")
        .eq("user_id", userId)
        .order("data_operacao", { ascending: false })
        .range(deReg, ateReg);
      if (posicaoId) q = q.eq("posicao_id", posicaoId);
      if (posIdsFiltro) q = q.in("posicao_id", posIdsFiltro);
      if (idPar) q = q.eq("id_par_transferencia", idPar);
      if (de)  q = q.gte("data_operacao", de);
      if (ate) q = q.lte("data_operacao", ate);
      return q;
    };
    const { data, error } = await buscarTodasLinhas(montar);
    if (error) { logError("Listar operacoes", error); return erro(error.message); }
    return json({ dados: data });
  }

  if (m === "POST") {
    const body = await req.json();
    logRequest("POST", "/investimentos/operacoes", body);

    if (!body.tipo_operacao || body.quantidade == null || !body.data_operacao) {
      return erro("Campos obrigatórios: tipo_operacao, quantidade, data_operacao");
    }
    if (!TIPOS_OPERACAO.includes(String(body.tipo_operacao))) {
      return erro(`tipo_operacao inválido: ${TIPOS_OPERACAO.join(" | ")}`);
    }
    const qtd   = Number(body.quantidade);
    const preco = body.preco_unitario != null ? Number(body.preco_unitario) : 0;
    if (!Number.isFinite(qtd) || qtd < 0)     return erro("quantidade deve ser >= 0");
    if (!Number.isFinite(preco) || preco < 0) return erro("preco_unitario deve ser >= 0");
    const valorTotal = body.valor_total != null ? Number(body.valor_total) : qtd * preco;

    // A operação mantém a posição. Resolve a posição por posicao_id (compat) ou
    // find-or-create pelo par (ativo, conta) — a posição é a soma das operações.
    let posicaoId: string;
    let contaId: string;
    if (body.posicao_id) {
      const { data: pos } = await c.from("inv_posicoes").select("id, conta_id").eq("id", String(body.posicao_id)).eq("user_id", userId).maybeSingle();
      if (!pos) return erro("Posição não encontrada", 404);
      posicaoId = String(pos.id); contaId = String(pos.conta_id);
    } else {
      if (!body.ativo_id || !body.conta_id) return erro("Informe posicao_id ou (ativo_id e conta_id)");
      if (!(await ativoExiste(c, String(body.ativo_id), userId))) return erro("Ativo não encontrado", 404);
      if (!(await contaExiste(c, String(body.conta_id), userId))) return erro("Conta não encontrada", 404);
      contaId = String(body.conta_id);
      // novo_lote: força uma posição nova em vez de somar na ATIVA existente
      // (ex.: mesmo título de Tesouro/RF comprado depois a uma taxa diferente).
      const rfTaxa = typeof body.rf_taxa === "string" && body.rf_taxa.trim() ? body.rf_taxa.trim().slice(0, 60) : null;
      const resolved = await acharOuCriarPosicao(
        c, userId, String(body.ativo_id), contaId, String(body.data_operacao),
        body.novo_lote === true, rfTaxa,
      );
      if (resolved instanceof Response) return resolved;
      posicaoId = resolved;
    }

    const { data, error } = await c.from("inv_operacoes").insert({
      user_id:        userId,
      criado_por:     criadoPor,
      posicao_id:     posicaoId,
      tipo_operacao:  body.tipo_operacao,
      conta_id:       contaId,
      quantidade:     qtd,
      preco_unitario: preco,
      valor_total:    valorTotal,
      data_operacao:  String(body.data_operacao),
    }).select().single();
    if (error) { logError("Criar operacao", error); return erro(error.message); }
    await recomputarPosicao(c, posicaoId);
    logSuccess("Operação criada", { id: data.id });
    return json({ dados: data }, 201);
  }

  if (m === "PUT" && id) {
    const body = await req.json();
    logRequest("PUT", `/investimentos/operacoes/${id}`, body);
    const naoEncontrado = await verificarExistencia(c, "inv_operacoes", id, "Operação não encontrada", userId);
    if (naoEncontrado) return naoEncontrado;

    if (body.tipo_operacao && !TIPOS_OPERACAO.includes(String(body.tipo_operacao))) {
      return erro(`tipo_operacao inválido: ${TIPOS_OPERACAO.join(" | ")}`);
    }
    if (body.posicao_id) {
      const posExiste = await verificarExistencia(c, "inv_posicoes", String(body.posicao_id), "Posição não encontrada", userId);
      if (posExiste) return posExiste;
    }
    if (body.conta_id && !(await contaExiste(c, body.conta_id, userId))) return erro("Conta não encontrada", 404);
    if (body.quantidade != null) {
      const qtd = Number(body.quantidade);
      if (!Number.isFinite(qtd) || qtd < 0) return erro("quantidade deve ser >= 0");
    }
    if (body.preco_unitario != null) {
      const preco = Number(body.preco_unitario);
      if (!Number.isFinite(preco) || preco < 0) return erro("preco_unitario deve ser >= 0");
    }

    // Estado anterior: posição dona (pode mudar) e qtd/preço (p/ recompor valor_total)
    const { data: antes } = await c.from("inv_operacoes")
      .select("posicao_id, quantidade, preco_unitario, id_par_transferencia").eq("id", id).maybeSingle();
    if (antes?.id_par_transferencia) {
      return erro("Esta operação faz parte de uma transferência de ativo — exclua a transferência e refaça.", 409);
    }

    const campos = camposParaAtualizar(body, [
      "posicao_id", "tipo_operacao", "conta_id", "quantidade", "preco_unitario", "valor_total", "data_operacao",
    ]);
    // valor_total derivado quando qtd/preço mudaram e não foi enviado explicitamente.
    if (campos.valor_total == null && (campos.quantidade != null || campos.preco_unitario != null)) {
      const q = campos.quantidade     != null ? Number(campos.quantidade)     : Number(antes?.quantidade)     || 0;
      const p = campos.preco_unitario != null ? Number(campos.preco_unitario) : Number(antes?.preco_unitario) || 0;
      campos.valor_total = q * p;
    }

    const { data, error } = await c.from("inv_operacoes").update(campos).eq("id", id).select().single();
    if (error) { logError("Editar operacao", error); return erro(error.message); }

    const posAfetadas = new Set<string>();
    if (antes?.posicao_id) posAfetadas.add(String(antes.posicao_id));
    if (data?.posicao_id)  posAfetadas.add(String(data.posicao_id));
    for (const pid of posAfetadas) await recomputarPosicao(c, pid);
    return json({ dados: data });
  }

  if (m === "DELETE" && id) {
    logRequest("DELETE", `/investimentos/operacoes/${id}`);
    const { data: op } = await c.from("inv_operacoes").select("posicao_id, id_par_transferencia").eq("id", id).eq("user_id", userId).maybeSingle();
    if (!op) return erro("Operação não encontrada", 404);
    if (op.id_par_transferencia) {
      return erro("Esta operação faz parte de uma transferência de ativo — exclua a transferência inteira.", 409);
    }
    const { error } = await c.from("inv_operacoes").delete().eq("id", id);
    if (error) { logError("Excluir operacao", error); return erro(error.message); }
    await recomputarPosicao(c, String(op.posicao_id));
    return json({ mensagem: "Operação excluída com sucesso" });
  }

  return erro("Método não permitido", 405);
}

// Anexa valor_mercado/rentabilidade_pct a cada posição, distribuindo o valor
// de mercado do PAR (ativo, conta) — já calculado no snapshot mensal, mesma
// fonte que dashboard/ranking usam (vw_inv_ultimo_mercado) — proporcionalmente
// por quantidade entre os lotes ATIVA daquele par. Para ações/FII/cripto/
// stocks/ETF isso é exato (todos os lotes do mesmo papel têm o mesmo preço de
// mercado por unidade). PARA RENDA_FIXA/TESOURO_DIRETO É SÓ UMA ESTIMATIVA
// quando há mais de 1 lote ATIVA: cada lote de RF acumula juros pela própria
// `rf_taxa`/`data_compra` (feature "novo lote" — mesmo título comprado depois
// a uma taxa diferente), então lotes com taxa/data distintas NÃO têm o mesmo
// "preço por unidade atual" entre si, mesmo repartindo o MESMO total correto
// do par. Para não mostrar uma rentabilidade por lote enganosa (achatando a
// diferença real entre um lote antigo de taxa alta e um lote novo recente),
// suprimimos o percentual nesse caso — o total do ativo (dashboard/ranking/
// snapshot) usa valorRFPosicoes (mercado.ts) e não tem esse problema; só a
// quebra visual por lote aqui é que fica sem o selo de rentabilidade.
// Sem snapshot ainda gravado para o par, os campos ficam null.
const TIPOS_RF_COM_LOTE = new Set(["RENDA_FIXA", "TESOURO_DIRETO"]);

async function comValorMercadoPorLote(
  c: Db, posicoes: Record<string, unknown>[],
): Promise<Record<string, unknown>[]> {
  if (posicoes.length === 0) return posicoes;
  const pares = [...new Set(posicoes.map((p) => `${p.ativo_id}|${p.conta_id}`))];
  const ativoIds = [...new Set(posicoes.map((p) => String(p.ativo_id)))];
  const contaIds = [...new Set(posicoes.map((p) => String(p.conta_id)))];
  const { data: mercado } = await c.from("vw_inv_ultimo_mercado")
    .select("ativo_id, conta_id, valor_mercado").in("ativo_id", ativoIds).in("conta_id", contaIds);
  const valorMercadoPar = new Map<string, number>();
  for (const m of mercado ?? []) valorMercadoPar.set(`${m.ativo_id}|${m.conta_id}`, Number(m.valor_mercado) || 0);

  const qtdAtivaPorPar = new Map<string, number>();
  const lotesAtivosPorPar = new Map<string, number>();
  for (const chave of pares) {
    const ativosDoPar = posicoes.filter((p) => `${p.ativo_id}|${p.conta_id}` === chave && p.status === "ATIVA");
    qtdAtivaPorPar.set(chave, ativosDoPar.reduce((s, p) => s + (Number(p.quantidade) || 0), 0));
    lotesAtivosPorPar.set(chave, ativosDoPar.length);
  }

  return posicoes.map((p) => {
    const chave = `${p.ativo_id}|${p.conta_id}`;
    const qtdTotal = qtdAtivaPorPar.get(chave) ?? 0;
    const valorPar = valorMercadoPar.get(chave);
    const qtdLote = Number(p.quantidade) || 0;
    if (p.status !== "ATIVA" || qtdTotal <= 0 || valorPar == null) {
      return { ...p, valor_mercado: null, rentabilidade_pct: null };
    }
    const precoUnitAtual = valorPar / qtdTotal;
    const valorMercadoLote = precoUnitAtual * qtdLote;
    const custo = Number(p.valor_custo) || 0;

    const rawAtivo = (p as { inv_ativos?: Record<string, unknown> | Record<string, unknown>[] }).inv_ativos;
    const ativo = Array.isArray(rawAtivo) ? rawAtivo[0] : rawAtivo;
    const tipoAtivo = String(ativo?.tipo_ativo ?? "");
    const multiplosLotesRF = TIPOS_RF_COM_LOTE.has(tipoAtivo) && (lotesAtivosPorPar.get(chave) ?? 0) > 1;

    const rentabilidadePct = (custo > 0 && !multiplosLotesRF) ? ((valorMercadoLote - custo) / custo) * 100 : null;
    return { ...p, valor_mercado: valorMercadoLote, rentabilidade_pct: rentabilidadePct };
  });
}

// Posição ATIVA do par (ativo, conta) — reusa a existente (ATIVA ou ENCERRADA)
// ou cria uma vazia (qtd 0) que será preenchida por recomputarPosicao.
//
// `forcarNovaPosicao` pula o reaproveitamento e sempre cria uma linha nova —
// usado quando o usuário registra explicitamente um "novo lote" (ex.: mesmo
// título de Tesouro/RF comprado depois a uma taxa diferente da 1ª compra).
// Não há constraint única em (ativo_id, conta_id): múltiplas posições ATIVA
// para o mesmo par já são suportadas por toda a cadeia (recomputarPosicao,
// fecharPosicoesVencidas, listagem, dashboard/ranking, snapshot) — só este
// find-or-create precisava de uma saída explícita do reaproveitamento.
export async function acharOuCriarPosicao(
  c: Db, userId: string, ativoId: string, contaId: string, dataOp: string,
  forcarNovaPosicao = false, rfTaxa: string | null = null,
): Promise<string | Response> {
  if (!forcarNovaPosicao) {
    const { data: existentes } = await c.from("inv_posicoes")
      .select("id, status").eq("ativo_id", ativoId).eq("conta_id", contaId);
    const ativa = (existentes ?? []).find((p) => p.status === "ATIVA");
    if (ativa) return String(ativa.id);
    const qualquer = (existentes ?? [])[0];
    if (qualquer) return String(qualquer.id);
  }
  const { data, error } = await c.from("inv_posicoes").insert({
    user_id: userId, ativo_id: ativoId, conta_id: contaId,
    quantidade: 0, preco_custo: 0, data_compra: dataOp, status: "ATIVA",
    rf_taxa: rfTaxa,
  }).select("id").single();
  if (error) { logError("Criar posição (operação)", error); return erro(error.message); }
  return String(data.id);
}

// Recalcula a posição como a SOMA das suas operações (custo médio ponderado).
// Compra/Aporte somam; Venda/Resgate abatem mantendo o preço médio; ao zerar a
// quantidade a posição vira ENCERRADA. valor_custo é recalculado pelo trigger.
//
// Operações com data FUTURA (data_operacao > hoje) NÃO afetam o saldo atual —
// ficam "programadas" (ex.: resgate agendado no vencimento da renda fixa) e só
// passam a valer quando a data chega (um recompute futuro as aplica).
export async function recomputarPosicao(c: Db, posicaoId: string): Promise<void> {
  const { data: ops, error } = await c.from("inv_operacoes")
    .select("tipo_operacao, quantidade, preco_unitario, data_operacao, created_at")
    .eq("posicao_id", posicaoId)
    .order("data_operacao", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) { logError("Recomputar posição (ler operações)", error); return; }

  const hoje = hojeISO();
  let qtd = 0, custo = 0, precoMedio = 0;
  let dataCompra: string | null = null;
  let ultimaDataAplicada: string | null = null;
  for (const o of ops ?? []) {
    if (String(o.data_operacao) > hoje) continue; // operação programada (futura)
    const q = Number(o.quantidade) || 0;
    const p = Number(o.preco_unitario) || 0;
    const tipo = String(o.tipo_operacao);
    if (tipo === "COMPRA" || tipo === "APORTE") {
      qtd += q; custo += q * p;
      if (!dataCompra) dataCompra = String(o.data_operacao);
    } else if (tipo === "VENDA" || tipo === "RESGATE") {
      const media = qtd > 0 ? custo / qtd : 0;
      const remover = qtd > 0 ? Math.min(q, qtd) : 0;
      custo -= remover * media; qtd -= remover;
      if (qtd < 0) qtd = 0;
    } else if (tipo === "RENDIMENTO") {
      // Yield em tokens: aumenta a quantidade sem custo (token grátis) →
      // derruba o preço médio. O ganho vira valorização (qtd × preço).
      qtd += q;
    }
    // DIVIDENDO: não altera a posição
    if (qtd > 0) precoMedio = custo / qtd;
    ultimaDataAplicada = String(o.data_operacao);
  }

  // Arredonda pra mesma precisão da coluna (NUMERIC(20,8)) antes de comparar
  // com zero — uma venda TOTAL (ex.: vender em 2+ lotes que somam exatamente
  // a quantidade comprada) pode deixar um resíduo de ponto flutuante puro
  // (ex.: 0.00000000000003 em vez de 0 exato), que sobrevive ao guard
  // `if (qtd < 0) qtd = 0` acima (ele só zera negativo) e mantém a posição
  // "ATIVA" com saldo praticamente zero pro resto do app (achado real: a
  // tela de Avaliações usa `quantidade > 0` pra decidir o que é avaliável —
  // um ativo já vendido por completo continuava aparecendo como pendente).
  qtd = Number(qtd.toFixed(8));
  if (qtd <= 0) { qtd = 0; custo = 0; }

  const { data: pos } = await c.from("inv_posicoes").select("data_compra, ativo_id, conta_id").eq("id", posicaoId).maybeSingle();
  const campos = {
    quantidade:  qtd,
    preco_custo: precoMedio,
    data_compra: dataCompra ?? (pos?.data_compra ? String(pos.data_compra) : hojeISO()),
    status:      qtd > 0 ? "ATIVA" : "ENCERRADA",
  };
  const { error: errUpd } = await c.from("inv_posicoes").update(campos).eq("id", posicaoId);
  if (errUpd) { logError("Recomputar posição (update)", errUpd); return; }
  if (pos?.ativo_id && pos?.conta_id) {
    await recalcularProjecoesDividendos(c, String(pos.ativo_id), String(pos.conta_id), qtd);
    // Posição zerada (venda/resgate total, ou vencimento de RF/Tesouro via
    // fecharPosicoesVencidas) — os snapshots mensais gravados PARA ESTE MÊS
    // (rewritten todo dia pelo cron/"Atualizar valores") E os de meses
    // seguintes (ex.: resgate lançado retroativamente pelo robô investidor10)
    // ficam órfãos: o ativo+conta segue "marcado a mercado" mesmo sem posição,
    // inflando o total mostrado no gráfico Evolução do Patrimônio acima do
    // valor real (achado real, ago/2026 — Tesouro vencido no mês continuava
    // contando no gráfico, mas já saía do card "Patrimônio total", que só
    // soma pares com posição ATIVA). Antes só limpava >mesFechamento — faltava
    // o PRÓPRIO mês do fechamento.
    //
    // Só limpa se NENHUM outro lote deste ativo+conta continuar ATIVA — com
    // múltiplos lotes (mesmo título, taxas diferentes — ver DrawerMovimentacoes
    // "novo lote"), fechar um não zera o par inteiro: os snapshots ainda
    // servem aos lotes que restam (o próximo snapshot os recalcula certos).
    if (qtd === 0 && ultimaDataAplicada) {
      const { data: outrosAtivos } = await c.from("inv_posicoes")
        .select("id").eq("ativo_id", pos.ativo_id).eq("conta_id", pos.conta_id).eq("status", "ATIVA");
      if (!(outrosAtivos ?? []).length) {
        const mesFechamento = ultimaDataAplicada.slice(0, 7);
        const { error: errDel } = await c.from("inv_historico_mensal").delete()
          .eq("ativo_id", pos.ativo_id).eq("conta_id", pos.conta_id).gte("mes_ano", mesFechamento);
        if (errDel) logError("Limpar snapshots órfãos (posição encerrada)", errDel);
      }
    }
  }
}

// Uma operação retroativa (compra/venda lançada com data passada) muda a
// quantidade da posição — e com ela, o valor dos dividendos ainda PROJETADOS
// (futuros, calculados como valor_por_cota × quantidade). Sem isso, a projeção
// ficava presa na quantidade de quando foi provisionada até o próximo cron/
// clique manual em "buscar dividendos". Dividendos PAGO/PENDENTE (dinheiro que
// a pessoa já recebeu ou lançou na mão) nunca são tocados aqui — mesma regra
// de upsertDividendoProvisionado.
export async function recalcularProjecoesDividendos(c: Db, ativoId: string, contaId: string, quantidade: number): Promise<void> {
  const { data: divs, error } = await c.from("inv_dividendos")
    .select("id, valor, valor_por_cota, transacao_extrato_id, transacoes(status)")
    .eq("ativo_id", ativoId).eq("conta_id", contaId)
    .not("valor_por_cota", "is", null);
  if (error) { logError("Recalcular projeções de dividendos", error); return; }

  for (const d of (divs ?? []) as {
    id: string; valor: number; valor_por_cota: number; transacao_extrato_id: string | null;
    transacoes?: { status?: string } | { status?: string }[] | null;
  }[]) {
    const rawTx = d.transacoes;
    const tx = Array.isArray(rawTx) ? rawTx[0] : rawTx;
    if (tx?.status && tx.status !== "PROJECAO") continue; // pago/pendente: valor real recebido, não mexe
    const novoValor = Number((Number(d.valor_por_cota) * quantidade).toFixed(2));
    if (novoValor === Number(d.valor)) continue;
    await c.from("inv_dividendos").update({ valor: novoValor }).eq("id", d.id);
    if (d.transacao_extrato_id) {
      await c.from("transacoes").update({ valor: novoValor, valor_projetado: novoValor }).eq("id", d.transacao_extrato_id);
    }
  }
}

// Operações lançadas com data futura (ex.: liquidação agendada) só entram no
// saldo quando a posição é recalculada: aqui, na rotina diária, recalcula as que
// venceram nos últimos 15 dias. Idempotente.
export async function aplicarOperacoesProgramadas(c: Db, userId: string): Promise<void> {
  const hoje = hojeISO();
  const desde = new Date(Date.parse(`${hoje}T12:00:00Z`) - 15 * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await c.from("inv_operacoes").select("posicao_id, data_operacao, created_at")
    .eq("user_id", userId).gte("data_operacao", desde).lte("data_operacao", hoje);
  if (error) { logError("Operações programadas", error); return; }
  const ids = new Set((data ?? [])
    .filter((o) => String(o.data_operacao) >= String(o.created_at).slice(0, 10)) // nasceu "no futuro" (ou no dia)
    .map((o) => String(o.posicao_id)));
  for (const id of ids) await recomputarPosicao(c, id);
}

// Encerra posições de renda fixa/Tesouro cujo vencimento já passou e que ainda
// estão ATIVA: cria o RESGATE na data de vencimento (com a quantidade/preço de
// custo vigentes NAQUELE momento) e recomputa — o resgate, já no passado, zera
// o saldo → ENCERRADA. É a ÚNICA via de fechamento automático: roda a cada
// snapshot-auto/snapshot-cron (diário), então cobre o dia em que o vencimento
// chega sem precisar de nenhuma operação manual do usuário. Idempotente
// (ignora as já encerradas e as que já têm o resgate daquela data).
//
// Antes havia também um mecanismo que pré-criava esse RESGATE com ANTECEDÊNCIA
// (no momento de qualquer compra/edição), só que "programado" para o futuro.
// Isso poluía a lista de operações do usuário com um lançamento de resgate
// datado no vencimento (ex.: 2032) aparecendo hoje, e distorcia totais que não
// filtram por data. Removido — o saldo/valor até o vencimento já pode ser
// acompanhado pela marcação a mercado (cotação atual) sem precisar de uma
// operação fictícia no banco.
export async function fecharPosicoesVencidas(c: Db, userId: string): Promise<void> {
  await aplicarOperacoesProgramadas(c, userId);
  const hoje = hojeISO();
  const { data: posicoes } = await c.from("inv_posicoes")
    .select("id, quantidade, preco_custo, conta_id, user_id, inv_ativos!inner(tipo_ativo, rf_vencimento)")
    .eq("user_id", userId).eq("status", "ATIVA");
  for (const p of posicoes ?? []) {
    const rawA  = (p as { inv_ativos?: Record<string, unknown> | Record<string, unknown>[] }).inv_ativos;
    const ativo = (Array.isArray(rawA) ? rawA[0] : rawA) ?? {};
    const tipo  = String(ativo.tipo_ativo ?? "");
    const venc  = (ativo.rf_vencimento as string | null) ?? null;
    if ((tipo !== "RENDA_FIXA" && tipo !== "TESOURO_DIRETO") || !venc || venc > hoje) continue;

    const { data: existentes } = await c.from("inv_operacoes")
      .select("id").eq("posicao_id", String(p.id)).eq("tipo_operacao", "RESGATE").eq("data_operacao", venc);
    if (!(existentes ?? []).length) {
      const qtd = Number(p.quantidade) || 0, preco = Number(p.preco_custo) || 0;
      if (qtd > 0) {
        await c.from("inv_operacoes").insert({
          user_id: p.user_id, posicao_id: String(p.id), tipo_operacao: "RESGATE",
          conta_id: p.conta_id, data_operacao: venc, quantidade: qtd, preco_unitario: preco, valor_total: qtd * preco,
        });
      }
    }
    await recomputarPosicao(c, String(p.id));
  }
}

// ============================================================
// /investimentos/dividendos
// Cada dividendo gera uma transação RECEITA no extrato, na categoria
// mapeada pelo seu tipo_dividendo. Pagamento futuro → status PROJECAO;
// passado/hoje → PAGO. O vínculo fica em inv_dividendos.transacao_extrato_id.
// ============================================================


// ============================================================
// /investimentos/transferencias-ativo — migra posição de um ativo para outro
// carregando o custo (liquidação com entrega de cotas, incorporação, troca de
// ticker). Sem ganho/perda: o par é VENDA(origem) + COMPRA(destino) ao MESMO
// custo total, ligados por id_par_transferencia (migration 20261118000001).
// ============================================================
const TIPOS_TRANSFERIVEIS = ["ACOES", "ETF", "FII", "STOCKS", "ETF_INTERNACIONAL", "CRIPTOMOEDAS"];

async function podeNoExtrato(c: Db, dono: string, contaId: string): Promise<boolean> {
  const { data, error } = await c.rpc("fn_agregado_tem_acesso", { p_dono_id: dono, p_modulo: "EXTRATO", p_conta_id: contaId, p_escrita: true });
  return !error && data === true;
}

export async function rotaTransferenciaAtivo(c: Db, req: Request, m: string, userId: string, criadoPor: string = userId) {
  const par = extrairId(req, "transferencias-ativo");

  if (m === "POST" && !par) {
    const body = await req.json();
    logRequest("POST", "/investimentos/transferencias-ativo", body);

    const dataOp = String(body.data_operacao ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataOp)) return erro("data_operacao inválida (YYYY-MM-DD)");
    if (!body.ativo_origem_id || !body.conta_origem_id || !body.ativo_destino_id) {
      return erro("Campos obrigatórios: ativo_origem_id, conta_origem_id, ativo_destino_id, quantidade_entrada, data_operacao");
    }
    const contaDestinoId = String(body.conta_destino_id ?? body.conta_origem_id);
    const qtdEntrada = Number(body.quantidade_entrada);
    if (!Number.isFinite(qtdEntrada) || qtdEntrada <= 0) return erro("quantidade_entrada deve ser > 0");
    if (String(body.ativo_origem_id) === String(body.ativo_destino_id)) {
      return erro("Origem e destino devem ser ativos diferentes (para mudar de conta use migrar-conta)");
    }
    if (!(await contaExiste(c, String(body.conta_origem_id), userId))) return erro("Conta de origem não encontrada", 404);
    if (!(await contaExiste(c, contaDestinoId, userId))) return erro("Conta de destino não encontrada", 404);
    if (contaDestinoId !== String(body.conta_origem_id)) {
      const { data: cts } = await c.from("contas").select("id, tipo, ativa").in("id", [String(body.conta_origem_id), contaDestinoId]);
      const co = (cts ?? []).find((x) => String(x.id) === String(body.conta_origem_id));
      const cd = (cts ?? []).find((x) => String(x.id) === contaDestinoId);
      if (!co || !cd || String(co.tipo) !== String(cd.tipo)) return erro("Conta de destino precisa ser do mesmo tipo da conta de origem");
      if (cd.ativa === false) return erro("Conta de destino está inativa");
    }

    const { data: ativos } = await c.from("inv_ativos")
      .select("id, ticker, tipo_ativo, moeda")
      .in("id", [String(body.ativo_origem_id), String(body.ativo_destino_id)]).eq("user_id", userId);
    const origem  = (ativos ?? []).find((a) => String(a.id) === String(body.ativo_origem_id));
    const destino = (ativos ?? []).find((a) => String(a.id) === String(body.ativo_destino_id));
    if (!origem || !destino) return erro("Ativo de origem ou destino não encontrado", 404);
    if (!TIPOS_TRANSFERIVEIS.includes(String(origem.tipo_ativo)) || !TIPOS_TRANSFERIVEIS.includes(String(destino.tipo_ativo))) {
      return erro("Renda fixa e Tesouro Direto não suportam transferência de ativo");
    }
    if (String(origem.tipo_ativo) !== String(destino.tipo_ativo)) {
      return erro("Origem e destino precisam ser do mesmo tipo de ativo");
    }
    if (String(origem.moeda ?? "BRL") !== String(destino.moeda ?? "BRL")) {
      return erro("Origem e destino precisam estar na mesma moeda (o custo é carregado sem conversão)");
    }

    const { data: posicoes } = await c.from("inv_posicoes")
      .select("id, quantidade, preco_custo")
      .eq("ativo_id", origem.id).eq("conta_id", String(body.conta_origem_id)).eq("status", "ATIVA").eq("user_id", userId);
    if (!posicoes || posicoes.length !== 1) return erro("O ativo de origem precisa ter exatamente uma posição ativa nessa conta", 400);
    const posOrigem = posicoes[0];
    // saídas já agendadas ainda não baixaram a posição: não podem sair duas vezes
    const { data: agendadas } = await c.from("inv_operacoes").select("quantidade")
      .eq("posicao_id", String(posOrigem.id)).eq("user_id", userId).in("tipo_operacao", ["VENDA", "RESGATE"]).gt("data_operacao", hojeISO());
    const qtdAgendada = (agendadas ?? []).reduce((s, o) => s + (Number(o.quantidade) || 0), 0);
    const qtdDisponivel = Math.max((Number(posOrigem.quantidade) || 0) - qtdAgendada, 0);
    if (qtdDisponivel <= 1e-8) return erro("Já há uma saída agendada para toda a posição. Exclua a transferência agendada para refazer.", 409);

    const qtdSaida = body.quantidade_saida != null ? Number(body.quantidade_saida) : qtdDisponivel;
    if (!Number.isFinite(qtdSaida) || qtdSaida <= 0) return erro("quantidade_saida deve ser > 0");
    if (qtdSaida > qtdDisponivel + 1e-8) return erro(`quantidade_saida excede a posição (${qtdDisponivel})`);

    const custoPadrao = Math.round(qtdSaida * (Number(posOrigem.preco_custo) || 0) * 100) / 100;
    const custo = body.custo_total != null ? Number(body.custo_total) : custoPadrao;
    if (!Number.isFinite(custo) || custo < 0) return erro("custo_total deve ser >= 0");

    // Liquidação: a saída pode ter valor próprio (venda) e parte vir em dinheiro.
    const valorSaida = body.valor_saida != null ? Number(body.valor_saida) : custo;
    if (!Number.isFinite(valorSaida) || valorSaida < 0) return erro("valor_saida deve ser >= 0");
    const caixa = body.caixa as { valor?: unknown; data?: unknown; categoria_id?: unknown } | undefined;
    if (caixa) {
      if (!(Number(caixa.valor) > 0)) return erro("caixa.valor deve ser > 0");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(caixa.data ?? ""))) return erro("caixa.data inválida (YYYY-MM-DD)");
      const { data: cat } = await c.from("categorias").select("id")
        .eq("id", String(caixa.categoria_id ?? "")).eq("user_id", userId).maybeSingle();
      if (!cat) return erro("Categoria do dinheiro não encontrada", 404);
      if (criadoPor !== userId && !(await podeNoExtrato(c, userId, String(body.conta_origem_id)))) {
        return erro("Lançar o dinheiro exige permissão de escrita no Extrato.", 403);
      }
    }

    const posDestino = await acharOuCriarPosicao(c, userId, String(destino.id), contaDestinoId, dataOp);
    if (posDestino instanceof Response) return posDestino;

    const idPar = crypto.randomUUID();
    const base = { user_id: userId, criado_por: criadoPor, data_operacao: dataOp, id_par_transferencia: idPar };
    let transacaoCaixaId: string | null = null;
    if (caixa) {
      const dataCaixa = String(caixa.data), valor = Math.round(Number(caixa.valor) * 100) / 100;
      const futuro = dataCaixa > hojeISO();
      const { data: tx, error: errTx } = await c.from("transacoes").insert({
        user_id: userId, criado_por: criadoPor, conta_id: String(body.conta_origem_id),
        categoria_id: String(caixa.categoria_id), data: dataCaixa, valor, tipo: "RECEITA",
        descricao: `Liquidação ${origem.ticker} → ${destino.ticker}`,
        status: futuro ? "PROJECAO" : "PAGO", valor_projetado: futuro ? valor : null,
      }).select("id").single();
      if (errTx) { logError("Lançar dinheiro da liquidação", errTx); return erro(`Falha ao lançar no extrato: ${errTx.message}`); }
      transacaoCaixaId = String(tx.id);
    }

    // a coluna só vai no insert quando há dinheiro (as duas pernas com as mesmas chaves)
    const doCaixa = (id: string | null) => transacaoCaixaId ? { transacao_caixa_id: id } : {};
    const { data: criadas, error } = await c.from("inv_operacoes").insert([
      { ...base, ...doCaixa(transacaoCaixaId), posicao_id: String(posOrigem.id), conta_id: String(body.conta_origem_id), tipo_operacao: "VENDA",
        quantidade: qtdSaida, preco_unitario: valorSaida / qtdSaida, valor_total: valorSaida },
      { ...base, ...doCaixa(null), posicao_id: posDestino, conta_id: contaDestinoId, tipo_operacao: "COMPRA",
        quantidade: qtdEntrada, preco_unitario: custo / qtdEntrada, valor_total: custo },
    ]).select();
    if (error) {
      if (transacaoCaixaId) await c.from("transacoes").delete().eq("id", transacaoCaixaId).eq("user_id", userId);
      logError("Criar transferência de ativo", error); return erro(error.message);
    }

    await recomputarPosicao(c, String(posOrigem.id));
    await recomputarPosicao(c, posDestino);
    logSuccess("Transferência de ativo criada", { id_par: idPar, de: origem.ticker, para: destino.ticker });
    return json({ dados: { id_par_transferencia: idPar, operacoes: criadas, custo_transferido: custo } }, 201);
  }

  if (m === "DELETE" && par) {
    logRequest("DELETE", `/investimentos/transferencias-ativo/${par}`);
    const { data: ops } = await c.from("inv_operacoes")
      .select("id, posicao_id, conta_id, transacao_caixa_id").eq("id_par_transferencia", par).eq("user_id", userId);
    if (!ops || ops.length === 0) return erro("Transferência não encontrada", 404);
    // sem acesso ao Extrato a RLS apagaria zero linhas, em silêncio: barra antes
    const comCaixa = ops.find((o) => o.transacao_caixa_id);
    if (comCaixa && criadoPor !== userId && !(await podeNoExtrato(c, userId, String(comCaixa.conta_id)))) {
      return erro("Excluir esta transferência apaga um lançamento do Extrato e exige permissão de escrita nele.", 403);
    }
    // O dinheiro sai ANTES das operações: é o vínculo que autoriza um agregado (RLS).
    const idsCaixa = ops.flatMap((o) => o.transacao_caixa_id ? [String(o.transacao_caixa_id)] : []);
    if (idsCaixa.length) {
      const { error: errTx } = await c.from("transacoes").delete().in("id", idsCaixa).eq("user_id", userId);
      if (errTx) logError("Excluir dinheiro da liquidação", errTx);
    }
    const { error } = await c.from("inv_operacoes").delete().eq("id_par_transferencia", par).eq("user_id", userId);
    if (error) { logError("Excluir transferência de ativo", error); return erro(error.message); }
    for (const pid of new Set(ops.map((o) => String(o.posicao_id)))) await recomputarPosicao(c, pid);
    return json({ mensagem: "Transferência excluída com sucesso" });
  }

  return erro("Método não permitido", 405);
}
