// supabase/functions/transferencias/index.ts
// Arquiteto de Valor — Edge Function: transferencias v2
// Suporta recorrência: total_parcelas + tipo_recorrencia (frequência) + intervalo_recorrencia

import "@supabase/functions-js/edge-runtime.d.ts";
import {
  json, erro, db, autenticar, extrairId,
  validarStatus, calcularDataParcela, diaAncora, detectarFrequencia, corsPreFlight, hojeBR, comIdempotencia,
  resolverContexto, FREQUENCIAS } from "../_shared/utils.ts";
import { comOrigem } from "../_shared/utils.ts";
import { logError, logSuccess, logRequest, logResponse } from "../_shared/logger.ts";

const ESCOPOS     = ["SOMENTE_ESTE","ESTE_E_SEGUINTES","TODOS"];

interface Transacao {
  id: string; user_id: string; conta_id: string; categoria_id: string
  tipo: 'RECEITA' | 'DESPESA'; valor: number; data: string; descricao: string
  status: string; id_recorrencia: string | null; id_par_transferencia: string | null
  nr_parcela: number | null; total_parcelas: number | null; tipo_recorrencia: string | null
  criado_em: string; atualizado_em: string; [key: string]: unknown
}

async function idCategoriaTransferencias(c: ReturnType<typeof db>, userId: string): Promise<string | null> {
  const { data } = await c.from("categorias").select("id")
    .eq("user_id", userId).eq("descricao", "Transferências").eq("protegida", true).is("id_pai", null).single();
  return data?.id ?? null;
}

async function buscarPar(c: ReturnType<typeof db>, idPar: string, userId: string): Promise<{ debito: Transacao; credito: Transacao } | null> {
  const { data, error } = await c.from("transacoes").select("*")
    .eq("id_par_transferencia", idPar).eq("user_id", userId).order("tipo");
  if (error || !data || data.length !== 2) return null;
  const debito  = data.find((t: Transacao) => t.tipo === "DESPESA") as Transacao | undefined;
  const credito = data.find((t: Transacao) => t.tipo === "RECEITA") as Transacao | undefined;
  if (!debito || !credito) return null;
  return { debito, credito };
}

function montarTransferencia(debito: Transacao, credito: Transacao) {
  return {
    id_par:           debito.id_par_transferencia,
    conta_origem_id:  debito.conta_id,
    conta_destino_id: credito.conta_id,
    valor:            debito.valor,
    data:             debito.data,
    descricao:        debito.descricao?.replace(/^\[Transf\. saída\] ?/, "") || null,
    status:           debito.status,
    observacao:       debito.observacao ?? null,
    id_recorrencia:   debito.id_recorrencia,
    total_parcelas:   debito.total_parcelas ?? null,
    parcela_atual:    debito.nr_parcela ?? null,
    tipo_recorrencia: debito.tipo_recorrencia ?? null,
    id_debito:        debito.id,
    id_credito:       credito.id,
    criado_em:        debito.criado_em,
    atualizado_em:    debito.atualizado_em,
  };
}

async function verificarContaAtiva(c: ReturnType<typeof db>, contaId: string, label: string): Promise<Response | null> {
  const { data, error } = await c.from("contas").select("id, ativa").eq("id", contaId).maybeSingle();
  if (error) return erro(`Erro ao verificar ${label.toLowerCase()}: ` + error.message, 500);
  if (!data)       return erro(`${label} não encontrada`, 404);
  if (!data.ativa) return erro(`${label} está inativa`, 422);
  return null;
}

function validarPayload(body: Record<string, unknown>, modoEdicao = false): string | null {
  if (!modoEdicao) {
    if (!body.conta_origem_id)  return "conta_origem_id é obrigatório";
    if (!body.conta_destino_id) return "conta_destino_id é obrigatório";
    if (!body.valor)            return "valor é obrigatório";
    if (!body.data)             return "data é obrigatória";
  }
  if (body.conta_origem_id && body.conta_destino_id && body.conta_origem_id === body.conta_destino_id)
    return "conta_origem_id e conta_destino_id devem ser diferentes";
  if (body.valor !== undefined) {
    const v = Number(body.valor);
    // Number.isFinite (não só isNaN): isNaN(Infinity) é false, então um
    // valor "Infinity" passava por essa checagem antes (AUD-07).
    if (!Number.isFinite(v) || v <= 0) return "valor deve ser maior que zero";
  }
  const erroStatus = validarStatus(body.status);
  if (erroStatus) return erroStatus;
  const descricao = body.descricao as string | undefined;
  if (descricao != null && (descricao.length < 2 || descricao.length > 200))
    return "descricao deve ter entre 2 e 200 caracteres";
  return null;
}

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();
  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const id  = extrairId(req, "transferencias");
  const m   = req.method;
  const c   = db(req);
  const url = new URL(req.url);

  const escopo = url.searchParams.get("escopo") ?? "SOMENTE_ESTE";

  try {
    // GET aceita o contexto de um agregado com EXTRATO liberado (mesmo
    // raciocínio de /transacoes). Escrita exige `pode_escrever` — resolvido
    // separadamente em cada rota de mutação abaixo.
    if (m === "GET"    && id)  {
      const ctx = await resolverContexto(req, c, userId, ["EXTRATO"]);
      if (ctx instanceof Response) return ctx;
      return await buscarPorId(c, id, ctx.userId);
    }
    if (m === "GET"    && !id) {
      const ctx = await resolverContexto(req, c, userId, ["EXTRATO"]);
      if (ctx instanceof Response) return ctx;
      return await listar(c, ctx.userId, url.searchParams);
    }
    if (m === "POST"   && !id) {
      const ctx = await resolverContexto(req, c, userId, ["EXTRATO"], true);
      if (ctx instanceof Response) return ctx;
      // Idempotency-Key opcional (AUD-06) — mesmo padrão de /transacoes.
      // Gravada sob o usuário AUTENTICADO (userId), nunca sob ctx.userId —
      // idempotency_keys tem RLS `user_id = auth.uid()`.
      const chaveIdemp = req.headers.get("Idempotency-Key");
      const body = await req.json();
      return await comIdempotencia(c, userId, "POST /transferencias", chaveIdemp, () => criar(c, body, ctx.userId, userId));
    }
    if (m === "PUT"    && id)  {
      const ctx = await resolverContexto(req, c, userId, ["EXTRATO"], true);
      if (ctx instanceof Response) return ctx;
      return await editar(c, id, await req.json(), ctx.userId, userId, escopo);
    }
    if (m === "DELETE" && id)  {
      const ctx = await resolverContexto(req, c, userId, ["EXTRATO"], true);
      if (ctx instanceof Response) return ctx;
      return await excluir(c, id, ctx.userId, escopo);
    }
    return erro("Rota não encontrada", 404);
  } catch (e) {
    logError("Handler principal", e);
    return erro("Erro interno: " + (e as Error).message, 500);
  }
}));

async function buscarPorId(c: ReturnType<typeof db>, idPar: string, userId: string) {
  const par = await buscarPar(c, idPar, userId);
  if (!par) return erro("Transferência não encontrada", 404);
  return json(montarTransferencia(par.debito, par.credito));
}

async function listar(c: ReturnType<typeof db>, userId: string, params: URLSearchParams) {
  const catId = await idCategoriaTransferencias(c, userId);
  if (!catId) return erro("Categoria Transferências não encontrada", 500);

  let query = c.from("transacoes").select("*")
    .eq("user_id", userId).eq("categoria_id", catId).eq("tipo", "DESPESA")
    .not("id_par_transferencia", "is", null).order("data", { ascending: false });

  const mes = params.get("mes");
  if (mes) {
    const [anoStr, mesNumStr] = mes.split("-");
    const ano = parseInt(anoStr, 10), mesNum = parseInt(mesNumStr, 10);
    if (!isNaN(ano) && !isNaN(mesNum)) query = query.eq("ano_tx", ano).eq("mes_tx", mesNum);
  }
  const statusParam = params.get("status");
  if (statusParam) query = query.eq("status", statusParam);

  const { data: debitos, error: err } = await query;
  if (err) return erro(err.message, 500);
  if (!debitos || debitos.length === 0) return json([]);

  const idsPar = debitos.map((d: Transacao) => d.id_par_transferencia).filter(Boolean);
  const { data: creditos, error: errCred } = await c.from("transacoes").select("*")
    .in("id_par_transferencia", idsPar).eq("tipo", "RECEITA");
  if (errCred) return erro(errCred.message, 500);

  const creditoMap = new Map<string, Transacao>();
  (creditos ?? []).forEach((cr: Transacao) => {
    if (cr.id_par_transferencia) creditoMap.set(cr.id_par_transferencia, cr);
  });

  return json(debitos.map((debito: Transacao) => {
    const credito = creditoMap.get(debito.id_par_transferencia!);
    if (!credito) return null;
    return montarTransferencia(debito, credito);
  }).filter(Boolean));
}

async function criar(
  c: ReturnType<typeof db>, body: Record<string, unknown>,
  // `userId` = contexto ativo (dono, se for agregado escrevendo numa conta
  // compartilhada). `criadoPor` = quem está autenticado de verdade.
  userId: string, criadoPor: string,
) {
  logRequest("POST", "/transferencias", body);

  const erroVal = validarPayload(body);
  if (erroVal) return erro(erroVal, 422);

  const [semOrigem, semDestino] = await Promise.all([
    verificarContaAtiva(c, body.conta_origem_id as string, "Conta de origem"),
    verificarContaAtiva(c, body.conta_destino_id as string, "Conta de destino"),
  ]);
  if (semOrigem)  return semOrigem;
  if (semDestino) return semDestino;

  const catId = await idCategoriaTransferencias(c, userId);
  if (!catId) return erro("Categoria Transferências não encontrada", 500);

  const statusOriginal = String(body.status ?? "PAGO");
  const dataBase       = String(body.data);
  const hoje           = hojeBR();
  const valor          = Number(body.valor);
  const desc           = String(body.descricao ?? "");

  // Validação: PROJECAO só para datas futuras
  if (statusOriginal === "PROJECAO" && dataBase <= hoje)
    return erro("RV-008: status PROJECAO só é permitido para datas futuras", 422);

  const totalParcelas = body.total_parcelas ? parseInt(String(body.total_parcelas)) : 1;
  const frequencia    = body.tipo_recorrencia ? String(body.tipo_recorrencia) : null;
  const intervalo     = body.intervalo_recorrencia ? parseInt(String(body.intervalo_recorrencia)) : 1;
  const isRecorrente  = totalParcelas > 1 && frequencia && FREQUENCIAS.includes(frequencia);

  // Monta TODAS as linhas (débito+crédito por parcela) e grava de uma vez via
  // RPC transacional — se qualquer linha falhar (constraint/trigger/RLS), o
  // Postgres faz ROLLBACK de tudo, garantindo a invariante "nunca meio par".
  // Toda a lógica de negócio (datas, status, parcelas) permanece aqui.
  const idRecorrencia = isRecorrente ? crypto.randomUUID() : null;
  const tipoRecBanco  = statusOriginal === "PROJECAO" ? "PROJECAO" : "PARCELA";
  const nParcelas     = isRecorrente ? totalParcelas : 1;

  const linhas: Record<string, unknown>[] = [];
  for (let i = 0; i < nParcelas; i++) {
    const dataParcela = isRecorrente ? calcularDataParcela(dataBase, frequencia!, i * intervalo) : dataBase;
    let statusParcela: string;
    if (!isRecorrente)                      statusParcela = statusOriginal;
    else if (dataParcela <= hoje)           statusParcela = "PAGO";
    else if (statusOriginal === "PROJECAO") statusParcela = "PROJECAO";
    else                                    statusParcela = "PENDENTE";

    const comum = {
      user_id: userId, categoria_id: catId, valor, data: dataParcela,
      observacao: body.observacao ?? null,
      status: statusParcela, id_par_transferencia: crypto.randomUUID(),
      id_recorrencia: idRecorrencia,
      nr_parcela:       isRecorrente ? i + 1 : null,
      total_parcelas:   isRecorrente ? totalParcelas : null,
      tipo_recorrencia: isRecorrente ? tipoRecBanco : null,
      criado_por: criadoPor,
    };
    linhas.push({ ...comum, conta_id: body.conta_origem_id,  tipo: "DESPESA", descricao: `[Transf. saída] ${desc}`.trim() });
    linhas.push({ ...comum, conta_id: body.conta_destino_id, tipo: "RECEITA", descricao: `[Transf. entrada] ${desc}`.trim() });
  }

  const { data: inseridas, error } = await c.rpc("fn_criar_transferencia", { p_rows: linhas });
  if (error || !inseridas) { logError("Criar transferência (rpc atômica)", error); return erro("Erro ao criar transferência", 500); }

  // Reagrupa as linhas inseridas em pares por id_par_transferencia (a ordem
  // do RETURNING não é garantida — casamos por id e ordenamos por parcela).
  const porPar = new Map<string, { debito?: Transacao; credito?: Transacao }>();
  for (const t of inseridas as Transacao[]) {
    const g = porPar.get(t.id_par_transferencia!) ?? {};
    if (t.tipo === "DESPESA") g.debito = t; else g.credito = t;
    porPar.set(t.id_par_transferencia!, g);
  }
  const pares = [...porPar.values()]
    .filter((p) => p.debito && p.credito)
    .map((p) => montarTransferencia(p.debito!, p.credito!))
    .sort((a, b) => (a.parcela_atual ?? 0) - (b.parcela_atual ?? 0));

  if (!isRecorrente) return json(pares[0], 201);

  logSuccess("Transferência recorrente criada", { id_recorrencia: idRecorrencia, parcelas: pares.length });
  return json({ id_recorrencia: idRecorrencia, total: pares.length, parcelas: pares }, 201);
}

async function editar(
  c: ReturnType<typeof db>, idPar: string, body: Record<string, unknown>,
  // `criadoPor` = autenticado de verdade, gravado nas parcelas novas.
  userId: string, criadoPor: string, escopo: string,
) {
  if (!ESCOPOS.includes(escopo))
    return erro("escopo inválido: use SOMENTE_ESTE | ESTE_E_SEGUINTES | TODOS", 400);

  const erroVal = validarPayload(body, true);
  if (erroVal) return erro(erroVal, 422);

  const par = await buscarPar(c, idPar, userId);
  if (!par) return erro("Transferência não encontrada", 404);

  const verificacoes = await Promise.all([
    body.conta_origem_id && body.conta_origem_id !== par.debito.conta_id
      ? verificarContaAtiva(c, body.conta_origem_id as string, "Conta de origem") : Promise.resolve(null),
    body.conta_destino_id && body.conta_destino_id !== par.credito.conta_id
      ? verificarContaAtiva(c, body.conta_destino_id as string, "Conta de destino") : Promise.resolve(null),
  ]);
  if (verificacoes[0]) return verificacoes[0];
  if (verificacoes[1]) return verificacoes[1];

  const novaOrigem  = body.conta_origem_id  ?? par.debito.conta_id;
  const novaDestino = body.conta_destino_id ?? par.credito.conta_id;
  if (novaOrigem === novaDestino) return erro("conta_origem_id e conta_destino_id devem ser diferentes", 422);

  // Validação PROJECAO só para datas futuras — considera o status efetivo
  // pós-update (mesmo raciocínio de transacoes/index.ts::editar()): um PUT
  // parcial que só manda `data` não pode escapar dessa checagem numa
  // transferência que já está PROJECAO.
  const hoje = hojeBR();
  const dataEfetiva   = String(body.data   ?? par.debito.data);
  const statusEfetivo = String(body.status ?? par.debito.status);
  if (statusEfetivo === "PROJECAO" && dataEfetiva <= hoje)
    return erro("RV-008: status PROJECAO só é permitido para datas futuras", 422);

  const desc = body.descricao !== undefined ? (body.descricao as string) : null;
  const camposComuns: Record<string, unknown> = {};
  if (body.valor      !== undefined) camposComuns.valor      = Number(body.valor);
  if (body.data       !== undefined) camposComuns.data       = body.data;
  if (body.status     !== undefined) camposComuns.status     = body.status;
  if (body.observacao !== undefined) camposComuns.observacao = body.observacao ?? null;

  // ── Escopo SOMENTE_ESTE (ou par sem recorrência) ─────────────
  // Débito e crédito são gravados na MESMA transação do Postgres (RPC) —
  // se qualquer lado falhar, o par volta intacto (nunca fica um lado só
  // atualizado). Ver fn_atualizar_transacoes_transferencia.
  if (escopo === "SOMENTE_ESTE" || !par.debito.id_recorrencia) {
    const updates = [
      {
        id: par.debito.id,
        campos: {
          ...camposComuns, conta_id: novaOrigem,
          ...(desc !== null ? { descricao: `[Transf. saída] ${desc}`.trim() } : {}),
        },
      },
      {
        id: par.credito.id,
        campos: {
          ...camposComuns, conta_id: novaDestino,
          ...(desc !== null ? { descricao: `[Transf. entrada] ${desc}`.trim() } : {}),
        },
      },
    ];
    const { data: linhas, error: eUp } = await c.rpc("fn_atualizar_transacoes_transferencia", { p_updates: updates });
    if (eUp || !linhas) return erro("Erro ao atualizar transferência: " + (eUp?.message ?? ""), 500);

    const debito  = (linhas as Transacao[]).find((t) => t.tipo === "DESPESA");
    const credito = (linhas as Transacao[]).find((t) => t.tipo === "RECEITA");
    if (!debito || !credito) return erro("Erro ao recuperar transferência atualizada", 500);
    return json(montarTransferencia(debito, credito));
  }

  // ── Escopo TODOS ou ESTE_E_SEGUINTES ─────────────────────────
  return await editarSerie(c, body, par, {
    userId, criadoPor, escopo, desc, camposComuns, novaOrigem, novaDestino, hoje,
  });
}

// Propaga valor/status/descrição/observação/contas para o escopo. Datas só são
// recalculadas se a data ou a frequência mudarem; a quantidade de parcelas só
// muda em ESTE_E_SEGUINTES. Tudo é gravado numa única RPC.
async function editarSerie(
  c: ReturnType<typeof db>, body: Record<string, unknown>,
  par: { debito: Transacao; credito: Transacao },
  p: {
    userId: string; criadoPor: string; escopo: string; desc: string | null
    camposComuns: Record<string, unknown>; novaOrigem: unknown; novaDestino: unknown; hoje: string
  },
) {
  const atual   = par.debito;
  const nrAtual = atual.nr_parcela ?? 1;

  const totalPedido = p.escopo === "ESTE_E_SEGUINTES" && body.total_parcelas != null
    ? Number(body.total_parcelas) : null;
  if (totalPedido !== null) {
    if (!Number.isInteger(totalPedido) || totalPedido > 999)
      return erro("total_parcelas deve ser um inteiro até 999", 422);
    if (totalPedido < nrAtual)
      return erro(`Você está editando a parcela ${nrAtual} — a quantidade de parcelas não pode ser menor que ${nrAtual}.`, 422);
  }
  const novoTotal = totalPedido !== null && totalPedido !== atual.total_parcelas ? totalPedido : null;

  const { data: debitos, error: eDeb } = await c.from("transacoes")
    .select("id_par_transferencia, nr_parcela, data")
    .eq("user_id", p.userId)
    .eq("id_recorrencia", atual.id_recorrencia)
    .eq("tipo", "DESPESA")
    .order("nr_parcela", { ascending: true });
  if (eDeb || !debitos || debitos.length === 0) return erro("Erro ao buscar parcelas da série: " + (eDeb?.message ?? ""), 500);

  const serie = debitos as { id_par_transferencia: string; nr_parcela: number; data: string }[];
  const alvo = serie.filter((d) =>
    (p.escopo === "TODOS" || d.nr_parcela >= nrAtual) && (novoTotal === null || d.nr_parcela <= novoTotal));

  // Datas: frequência enviada (alterada pelo usuário) ou detectada na série.
  const freqBody  = FREQUENCIAS.includes(String(body.tipo_recorrencia)) ? String(body.tipo_recorrencia) : null;
  const detectada = detectarFrequencia(serie);
  const frequencia = freqBody ?? detectada?.frequencia ?? null;
  const intervalo  = freqBody ? (Number(body.intervalo_recorrencia) || 1) : (detectada?.intervalo ?? 1);

  const dataMudou = body.data !== undefined && body.data !== atual.data;
  const reagendar = dataMudou || freqBody !== null;
  const dataBase  = String(body.data ?? atual.data);
  const escolhido = body.status ?? atual.status;
  const statusDe  = (data: string) =>
    data <= p.hoje ? "PAGO" : (escolhido === "PROJECAO" ? "PROJECAO" : "PENDENTE");
  // Data mantida: preserva o dia original da série (31 → 28/02 → 31). Data nova: vale o dia dela.
  const diaBase   = dataMudou ? undefined : diaAncora(dataBase, serie);
  const dataDe    = (nr: number) => calcularDataParcela(dataBase, frequencia ?? "MENSAL", (nr - nrAtual) * intervalo, diaBase);

  const { data: _data, ...camposSerie } = p.camposComuns;
  const mudouOrigem  = p.novaOrigem  !== par.debito.conta_id;
  const mudouDestino = p.novaDestino !== par.credito.conta_id;

  const { data: pernas, error: eTodas } = await c.from("transacoes")
    .select("id, tipo, id_par_transferencia")
    .in("id_par_transferencia", alvo.map((d) => d.id_par_transferencia));
  if (eTodas || !pernas) return erro("Erro ao buscar transações da série: " + (eTodas?.message ?? ""), 500);

  const nrPorPar = new Map(alvo.map((d) => [d.id_par_transferencia, d.nr_parcela]));
  const updates = (pernas as { id: string; tipo: string; id_par_transferencia: string }[]).map((t) => {
    const saida = t.tipo === "DESPESA";
    const campos: Record<string, unknown> = { ...camposSerie };
    if (p.desc !== null) campos.descricao = `[Transf. ${saida ? "saída" : "entrada"}] ${p.desc}`.trim();
    if (saida ? mudouOrigem : mudouDestino) campos.conta_id = saida ? p.novaOrigem : p.novaDestino;
    if (reagendar) {
      const data = dataDe(nrPorPar.get(t.id_par_transferencia)!);
      campos.data = data;
      campos.status = statusDe(data);
    }
    return { id: t.id, campos };
  });

  // Parcelas novas (aumento de quantidade): copiam a parcela editada.
  const novas: Record<string, unknown>[] = [];
  if (novoTotal !== null) {
    const ultima = serie[serie.length - 1];
    const descNova = p.desc ?? String(atual.descricao ?? "").replace(/^\[Transf\. saída\] ?/, "");
    for (let nr = (atual.total_parcelas ?? ultima.nr_parcela) + 1; nr <= novoTotal; nr++) {
      const data = reagendar
        ? dataDe(nr)
        : calcularDataParcela(ultima.data, frequencia ?? "MENSAL", (nr - ultima.nr_parcela) * intervalo, diaAncora(ultima.data, serie));
      const comum = {
        user_id: atual.user_id, categoria_id: atual.categoria_id,
        valor: p.camposComuns.valor ?? atual.valor,
        observacao: body.observacao !== undefined ? body.observacao : atual.observacao,
        data, status: statusDe(data), id_par_transferencia: crypto.randomUUID(),
        id_recorrencia: atual.id_recorrencia, nr_parcela: nr, total_parcelas: novoTotal,
        tipo_recorrencia: atual.tipo_recorrencia, criado_por: p.criadoPor,
      };
      novas.push({ ...comum, conta_id: p.novaOrigem,  tipo: "DESPESA", descricao: `[Transf. saída] ${descNova}`.trim() });
      novas.push({ ...comum, conta_id: p.novaDestino, tipo: "RECEITA", descricao: `[Transf. entrada] ${descNova}`.trim() });
    }
  }

  const { error: eRpc } = await c.rpc("fn_editar_serie_transferencia", {
    p_id_recorrencia: atual.id_recorrencia, p_total: novoTotal, p_updates: updates, p_novas: novas,
  });
  if (eRpc) {
    logError("Editar série de transferências", eRpc);
    return erro("Erro ao atualizar série de transferências: " + eRpc.message, 500);
  }

  logSuccess("Série de transferências atualizada", { escopo: p.escopo, atualizados: alvo.length });
  return json({ atualizados: alvo.length, escopo: p.escopo });
}

async function excluir(c: ReturnType<typeof db>, idPar: string, userId: string, escopo: string) {
  if (!ESCOPOS.includes(escopo))
    return erro("escopo inválido: use SOMENTE_ESTE | ESTE_E_SEGUINTES | TODOS", 400);

  const par = await buscarPar(c, idPar, userId);
  if (!par) return erro("Transferência não encontrada", 404);

  // ── Escopo SOMENTE_ESTE (ou par sem recorrência) ─────────────
  // RPC atômica: desarma o trigger de proteção e exclui o par na MESMA
  // transação — se qualquer passo falhar, o par volta intacto (nunca sobra
  // transação "des-pareada").
  if (escopo === "SOMENTE_ESTE" || !par.debito.id_recorrencia) {
    const { error: eu } = await c.rpc("fn_excluir_transferencias", {
      p_ids: [par.debito.id, par.credito.id],
    });
    if (eu) return erro("Erro ao excluir: " + eu.message, 500);

    return json({ mensagem: "Transferência excluída com sucesso", excluidos: 1 });
  }

  // ── Escopo TODOS ou ESTE_E_SEGUINTES ─────────────────────────
  let qDebitos = c.from("transacoes").select("id, id_par_transferencia, nr_parcela")
    .eq("user_id", userId)
    .eq("id_recorrencia", par.debito.id_recorrencia)
    .eq("tipo", "DESPESA");
  if (escopo === "ESTE_E_SEGUINTES" && par.debito.nr_parcela != null)
    qDebitos = qDebitos.gte("nr_parcela", par.debito.nr_parcela);

  const { data: debitos, error: eDeb } = await qDebitos;
  if (eDeb || !debitos) return erro("Erro ao buscar parcelas da série: " + (eDeb?.message ?? ""), 500);

  const idsPar = debitos.map((d: { id_par_transferencia: string }) => d.id_par_transferencia).filter(Boolean);
  if (idsPar.length === 0) return erro("Nenhuma parcela encontrada para o escopo informado", 404);

  // Buscar todos os IDs de transação (débito + crédito) dos pares filtrados
  const { data: todasTx, error: eTx } = await c.from("transacoes").select("id")
    .in("id_par_transferencia", idsPar);
  if (eTx || !todasTx) return erro("Erro ao buscar transações da série: " + (eTx?.message ?? ""), 500);

  const idsTx = todasTx.map((t: { id: string }) => t.id);

  // RPC atômica: limpa id_par_transferencia (destrava o trigger de bloqueio)
  // e exclui a série na mesma transação do Postgres.
  const { error: eDel } = await c.rpc("fn_excluir_transferencias", { p_ids: idsTx });
  if (eDel) return erro("Erro ao excluir série: " + eDel.message, 500);

  logSuccess("Série de transferências excluída", { escopo, excluidos: idsPar.length });
  return json({ mensagem: "Série de transferências excluída com sucesso", excluidos: idsPar.length, escopo });
}
