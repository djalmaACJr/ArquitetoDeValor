// supabase/functions/investimentos/ativos.ts
// Rotas /investimentos/ativos e /investimentos/alocacoes (extraído de index.ts).
import {
  json, erro, extrairId, verificarExistencia, camposParaAtualizar,
} from "../_shared/utils.ts";
import { logError, logRequest, logSuccess } from "../_shared/logger.ts";
import {
  Db, TIPOS_ATIVO, SUBTIPOS_RF, INDEXADORES_RF, INDICES_RF, CATEGORIAS_FII, SUBTIPOS_ACOES,
  ativoExiste,
} from "./shared.ts";
import { resolverNomes, rebuildHistoricoRF } from "./mercado.ts";
import { buscarDadosCvmPorTicker } from "./cvm.ts";
import { buscarFundamentosPorTicker, calcularValorJustoGraham } from "./cvmAcoes.ts";
import { buscarDpaMedio } from "./bazin.ts";

// Preço Teto: busca o dividendo médio sem bloquear a resposta.
function atualizarDpaEmSegundoPlano(c: Db, id: string, ticker: string) {
  const tarefa = buscarDpaMedio(ticker).then(async (d) => {
    if (d) await c.from("inv_ativos").update({ acao_dpa_medio: d.dpa, acao_dpa_anos: d.anos }).eq("id", id);
  }).catch((e) => logError("Dividendo médio (segundo plano)", e));
  (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil(tarefa);
}

export async function rotaAtivos(c: Db, req: Request, m: string, userId: string) {
  const id = extrairId(req, "ativos");

  if (m === "GET" && !id) {
    const params = new URL(req.url).searchParams;
    logRequest("GET", "/investimentos/ativos", { params: Object.fromEntries(params) });
    let q = c.from("inv_ativos").select("*").eq("user_id", userId).order("ticker", { ascending: true });
    const tipo = params.get("tipo");
    if (tipo && TIPOS_ATIVO.includes(tipo)) q = q.eq("tipo_ativo", tipo);
    const { data, error } = await q;
    if (error) { logError("Listar ativos", error); return erro(error.message); }
    return json({ dados: data });
  }

  if (m === "GET" && id) {
    const { data, error } = await c.from("inv_ativos").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
    if (error) { logError("Buscar ativo", error); return erro(error.message); }
    if (!data) return erro("Ativo não encontrado", 404);
    return json({ dados: data });
  }

  if (m === "POST" && !id) {
    const body = await req.json();
    logRequest("POST", "/investimentos/ativos", body);

    if (!body.ticker || !body.tipo_ativo) {
      return erro("Campos obrigatórios: ticker, tipo_ativo");
    }
    if (!TIPOS_ATIVO.includes(String(body.tipo_ativo))) {
      return erro(`tipo_ativo inválido: ${TIPOS_ATIVO.join(" | ")}`);
    }
    const ticker = String(body.ticker).trim().toUpperCase();
    if (ticker.length < 1 || ticker.length > 20) return erro("ticker deve ter 1..20 caracteres");

    // Nome: usa o informado; se vazio ou igual ao ticker, busca o oficial
    // na fonte externa (a menos que não ache → cai no ticker).
    let nome = String(body.nome ?? "").trim();
    if (!nome || nome.toUpperCase() === ticker) {
      const m = await resolverNomes([{ ticker, tipo_ativo: String(body.tipo_ativo) }]);
      nome = m.get(ticker) ?? nome;
    }
    nome = (nome || ticker).slice(0, 120);

    const erroNota = validarNota(body.nota_usuario);
    if (erroNota) return erro(erroNota);
    const erroResp = validarRespostas(body.questionario_respostas);
    if (erroResp) return erro(erroResp);
    const erroRF = validarCamposRF(body);
    if (erroRF) return erro(erroRF);
    const erroFaixa = validarFaixaRF(body.rf_limite_faixa, body.rf_percentual_indice_2);
    if (erroFaixa) return erro(erroFaixa);
    const erroIndice = validarIndiceObrigatorio(
      body.rf_indexador, body.rf_indice, body.rf_percentual_indice, body.rf_taxa_fixa,
    );
    if (erroIndice) return erro(erroIndice);

    if (body.ativo_pai && !(await ativoExiste(c, body.ativo_pai, userId))) {
      return erro("ativo_pai não encontrado", 404);
    }

    const { data, error } = await c.from("inv_ativos").insert({
      user_id:      userId,
      ticker,
      nome,
      tipo_ativo:   body.tipo_ativo,
      moeda:        body.moeda ? String(body.moeda).toUpperCase().slice(0, 3) : "BRL",
      descricao:    body.descricao ?? null,
      nota_usuario: body.nota_usuario ?? null,
      questionario_respostas: body.questionario_respostas ?? null,
      ativo_pai:    body.ativo_pai ?? null,
      rf_subtipo:      body.rf_subtipo ?? null,
      rf_indexador:    body.rf_indexador ?? null,
      rf_indice:            body.rf_indice ?? null,
      rf_percentual_indice: body.rf_percentual_indice ?? null,
      rf_taxa_fixa:         body.rf_taxa_fixa ?? null,
      rf_limite_faixa:        body.rf_limite_faixa ?? null,
      rf_percentual_indice_2: body.rf_percentual_indice_2 ?? null,
      rf_taxa:         body.rf_taxa ?? null,
      rf_emissor:      body.rf_emissor ?? null,
      rf_vencimento:   body.rf_vencimento ?? null,
      rf_garantia_fgc: body.rf_garantia_fgc ?? null,
      rf_isento_ir:    body.rf_isento_ir ?? null,
      fii_categoria:   body.fii_categoria ?? null,
      fii_vp:          body.fii_vp ?? null,
      fii_vp_origem:   body.fii_vp != null ? "MANUAL" : null,
      acoes_subtipo:   body.acoes_subtipo ?? null,
      acao_lpa:        body.acao_lpa ?? null,
      acao_vpa:        body.acao_vpa ?? null,
      acao_valor_justo: calcularValorJustoGraham(body.acao_lpa, body.acao_vpa),
      acao_fundamentos_origem: (body.acao_lpa != null || body.acao_vpa != null) ? "MANUAL" : null,
      cripto_rendimento_aa: body.cripto_rendimento_aa ?? null,
      cripto_rendimento_inicio: body.cripto_rendimento_inicio ?? null,
      cripto_rendimento_periodicidade: body.cripto_rendimento_periodicidade ?? null,
      cotacao_automatica: body.cotacao_automatica ?? true,
    }).select().single();

    if (error) {
      if (error.code === "23505") {
        return erro(await mensagemDuplicidade(c, userId, ticker, String(body.tipo_ativo)), 409);
      }
      logError("Criar ativo", error); return erro(error.message);
    }
    logSuccess("Ativo criado", { id: data.id });

    // FII novo: busca o VP (+segmento/mandato/cotistas/DY do mês) na CVM já
    // no cadastro, best-effort — sem isso o usuário só veria o P/VP depois do
    // cron semanal. Nunca falha o cadastro: erro de rede/parse fica só logado
    // (buscarDadosCvmPorTicker já engole a exceção). A CVM tem prioridade
    // sobre um VP manual informado no mesmo cadastro (mesma regra do cron).
    let ativoFinal = data;
    if (data.tipo_ativo === "FII") {
      const achado = await buscarDadosCvmPorTicker(data.ticker);
      if (achado) {
        const { data: atualizado } = await c.from("inv_ativos").update({
          fii_vp: achado.vp, fii_vp_origem: "CVM", fii_vp_atualizado_em: achado.mesReferencia,
          fii_segmento: achado.segmento, fii_mandato: achado.mandato,
          fii_num_cotistas: achado.numCotistas, fii_dy_mes_cvm: achado.dyMesPct,
          // Achado via FIAGRO: categoria é AGRO por definição do dataset —
          // sobrescreve o que veio no body (provavelmente vazio/OUTRO, já
          // que o enum não tinha AGRO até agora).
          ...(achado.fonte === "FIAGRO" ? { fii_categoria: "AGRO" } : {}),
        }).eq("id", data.id).select().single();
        if (atualizado) ativoFinal = atualizado;
      }
    }

    // Ação nova: busca LPA/VPA (fundamentos DFP/FCA) na CVM — mesma regra do
    // FII acima (CVM tem prioridade sobre valor manual informado no mesmo
    // cadastro), mas ao contrário do FII (dataset mensal pequeno), o dataset
    // de Ações (DFP+FCA de ~450 companhias abertas, 6 CSVs) é grande o
    // bastante pra estourar o limite de memória/CPU da function quando
    // baixado+parseado DENTRO do próprio request — achado ago/2026: todo
    // POST /investimentos/ativos com tipo_ativo=ACOES vinha derrubando com
    // WORKER_RESOURCE_LIMIT (o ativo chegava a ser inserido antes de
    // crashar, deixando um registro órfão sem o cliente nunca ver o 201).
    // Por isso roda em segundo plano via EdgeRuntime.waitUntil() — nunca
    // bloqueia nem quebra a resposta do cadastro; se não completar a tempo
    // (ou estourar recurso em background, sem afetar o cliente já
    // respondido), o cron mensal (cvm-acoes-mensal) faz o backfill depois.
    if (data.tipo_ativo === "ACOES") {
      atualizarDpaEmSegundoPlano(c, data.id, data.ticker);
      const tarefa = buscarFundamentosPorTicker(data.ticker).then(async (achado) => {
        if (!achado) return;
        await c.from("inv_ativos").update({
          acao_lpa: achado.lpa, acao_vpa: achado.vpa, acao_valor_justo: achado.valorJusto,
          acao_fundamentos_origem: "CVM", acao_fundamentos_referencia: achado.exercicio,
        }).eq("id", data.id);
      }).catch((e) => logError("CVM fundamentos (segundo plano) — cadastro de ação", e));
      const waitUntil = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil;
      if (waitUntil) waitUntil(tarefa);
    }
    return json({ dados: ativoFinal }, 201);
  }

  if (m === "PUT" && id) {
    const body = await req.json();
    logRequest("PUT", `/investimentos/ativos/${id}`, body);

    const naoEncontrado = await verificarExistencia(c, "inv_ativos", id, "Ativo não encontrado", userId);
    if (naoEncontrado) return naoEncontrado;

    // Estado dos campos que DEFINEM o valor de mercado da renda fixa, antes do
    // update — para detectar, depois, se a forma de rentabilidade mudou.
    const { data: antesRF } = await c.from("inv_ativos")
      .select("tipo_ativo, rf_indexador, rf_taxa, rf_vencimento, rf_limite_faixa, rf_percentual_indice_2, rf_indice, rf_percentual_indice, rf_taxa_fixa, acao_lpa, acao_vpa, ticker")
      .eq("id", id).maybeSingle();

    if (body.tipo_ativo !== undefined && !TIPOS_ATIVO.includes(String(body.tipo_ativo))) {
      return erro(`tipo_ativo inválido: ${TIPOS_ATIVO.join(" | ")}`);
    }
    const erroNota = validarNota(body.nota_usuario);
    if (erroNota) return erro(erroNota);
    const erroResp = validarRespostas(body.questionario_respostas);
    if (erroResp) return erro(erroResp);
    const erroRF = validarCamposRF(body);
    if (erroRF) return erro(erroRF);
    if (body.ativo_pai && (body.ativo_pai === id)) return erro("ativo_pai não pode ser o próprio ativo");
    if (body.ativo_pai && !(await ativoExiste(c, body.ativo_pai, userId))) return erro("ativo_pai não encontrado", 404);

    const campos = camposParaAtualizar(body, [
      "ticker", "nome", "tipo_ativo", "moeda", "descricao", "nota_usuario",
      "questionario_respostas", "ativo_pai",
      "rf_subtipo", "rf_indexador", "rf_indice", "rf_percentual_indice",
      "rf_taxa_fixa", "rf_limite_faixa", "rf_percentual_indice_2", "rf_taxa", "rf_emissor",
      "rf_vencimento", "rf_garantia_fgc", "rf_isento_ir", "fii_categoria", "fii_vp",
      "acoes_subtipo", "acao_lpa", "acao_vpa", "cripto_rendimento_aa", "cripto_rendimento_inicio",
      "cripto_rendimento_periodicidade", "cotacao_automatica",
    ]);
    if (typeof campos.ticker === "string") campos.ticker = campos.ticker.trim().toUpperCase();
    // Usuário editando o VP à mão (campo "Valor patrimonial por cota" do
    // DrawerAtivo) — marca a origem como MANUAL. O cron semanal da CVM
    // (cvm.ts) sobrescreve para "CVM" assim que achar o fundo lá; PUT não
    // dispara busca síncrona (só o cadastro faz isso — ver POST acima),
    // pra não pagar o custo de baixar/parsear o ZIP da CVM numa edição
    // qualquer (ex.: só mudar a nota) de um FII já cadastrado.
    if ("fii_vp" in campos) {
      campos.fii_vp_origem = campos.fii_vp != null ? "MANUAL" : null;
      campos.fii_vp_atualizado_em = null;
    }
    // Mesma regra acima, para LPA/VPA de Ações (Valor Justo/Graham). Estado
    // FINAL (existente + alterações) — um PUT que só mexe no LPA ainda
    // precisa recalcular o Valor Justo usando o VPA já salvo, e vice-versa.
    if ("acao_lpa" in campos || "acao_vpa" in campos) {
      const lpaFinal = "acao_lpa" in campos ? campos.acao_lpa : antesRF?.acao_lpa;
      const vpaFinal = "acao_vpa" in campos ? campos.acao_vpa : antesRF?.acao_vpa;
      campos.acao_valor_justo = calcularValorJustoGraham(lpaFinal as number | null, vpaFinal as number | null);
      campos.acao_fundamentos_origem = (lpaFinal != null || vpaFinal != null) ? "MANUAL" : null;
      campos.acao_fundamentos_referencia = null;
    }

    // Ticker/tipo trocado: o dividendo médio era de outro papel — zera e rebusca.
    const trocouPapel = (typeof campos.ticker === "string" && campos.ticker !== antesRF?.ticker) ||
      (campos.tipo_ativo !== undefined && campos.tipo_ativo !== antesRF?.tipo_ativo);
    if (trocouPapel) { campos.acao_dpa_medio = null; campos.acao_dpa_anos = null; }

    // Checa o par faixa/percentual2 no estado FINAL (existente + alterações),
    // não só no body — um PUT parcial que só mexe num dos dois campos ainda
    // precisa deixar o resultado consistente (mesma regra da constraint
    // chk_inv_ativos_rf_faixa_par no banco).
    const limiteFinal = "rf_limite_faixa" in campos ? campos.rf_limite_faixa : antesRF?.rf_limite_faixa;
    const pct2Final    = "rf_percentual_indice_2" in campos ? campos.rf_percentual_indice_2 : antesRF?.rf_percentual_indice_2;
    const erroFaixa = validarFaixaRF(limiteFinal, pct2Final);
    if (erroFaixa) return erro(erroFaixa);

    // Mesma lógica de estado FINAL (existente + alterações) usada acima pra faixa.
    const indexadorFinal = "rf_indexador" in campos ? campos.rf_indexador : antesRF?.rf_indexador;
    const indiceFinal     = "rf_indice" in campos ? campos.rf_indice : antesRF?.rf_indice;
    const percIndiceFinal = "rf_percentual_indice" in campos ? campos.rf_percentual_indice : antesRF?.rf_percentual_indice;
    const taxaFixaFinal   = "rf_taxa_fixa" in campos ? campos.rf_taxa_fixa : antesRF?.rf_taxa_fixa;
    const erroIndice = validarIndiceObrigatorio(indexadorFinal, indiceFinal, percIndiceFinal, taxaFixaFinal);
    if (erroIndice) return erro(erroIndice);

    const { data, error } = await c.from("inv_ativos").update(campos).eq("id", id).select().single();
    if (!error && trocouPapel && data.tipo_ativo === "ACOES") atualizarDpaEmSegundoPlano(c, data.id, data.ticker);
    if (error) {
      if (error.code === "23505") {
        const tickerConflito = typeof campos.ticker === "string" ? campos.ticker : "";
        const tipoConflito = String(campos.tipo_ativo ?? antesRF?.tipo_ativo ?? "");
        return erro(await mensagemDuplicidade(c, userId, tickerConflito, tipoConflito), 409);
      }
      logError("Editar ativo", error); return erro(error.message);
    }
    // Propaga tipo_ativo para a cópia desnormalizada em inv_dividendos. Existe
    // também um trigger no banco (trg_sync_dividendo_tipo_ativo); repetimos aqui
    // de forma idempotente para garantir a sincronização mesmo que a migration
    // do trigger não esteja aplicada — evitando dados divergentes (backup,
    // dedup de importação, etc. leem a coluna armazenada).
    if (campos.tipo_ativo !== undefined) {
      const { error: errSync } = await c.from("inv_dividendos")
        .update({ tipo_ativo: campos.tipo_ativo })
        .eq("ativo_id", id)
        .neq("tipo_ativo", campos.tipo_ativo);
      if (errSync) logError("Sincronizar tipo_ativo dos dividendos", errSync);
    }

    // Renda fixa: o valor de mercado é DERIVADO do indexador/taxa (não vem de
    // cotação externa). Se a forma de rentabilidade mudou, os snapshots mensais
    // já gravados ficam defasados — ex.: ativo importado SEM indexador teve o
    // histórico achatado no custo; ao marcar "110% CDI" depois, os meses antigos
    // continuariam parados e todo o rendimento se acumularia num único mês.
    // Apaga a série defasada e a reconstrói do 1º aporte até o mês corrente.
    const ehRFTipo = (t: unknown) => t === "RENDA_FIXA" || t === "TESOURO_DIRETO";
    const mudouRF = !!antesRF && (
      antesRF.tipo_ativo    !== data.tipo_ativo    ||
      antesRF.rf_indexador  !== data.rf_indexador  ||
      antesRF.rf_taxa       !== data.rf_taxa       ||
      antesRF.rf_vencimento !== data.rf_vencimento ||
      antesRF.rf_limite_faixa        !== data.rf_limite_faixa        ||
      antesRF.rf_percentual_indice_2 !== data.rf_percentual_indice_2
    );
    if (mudouRF && (ehRFTipo(data.tipo_ativo) || ehRFTipo(antesRF?.tipo_ativo))) {
      try {
        await c.from("inv_historico_mensal").delete().eq("ativo_id", id);
        // Só reconstrói se CONTINUA renda fixa. Se virou um tipo cotado, o
        // histórico será preenchido pelo backfill/snapshot a partir da cotação.
        if (ehRFTipo(data.tipo_ativo)) await rebuildHistoricoRF(c, userId, id);
      } catch (e) {
        logError("Recalcular histórico de renda fixa", e);
      }
    }
    return json({ dados: data });
  }

  if (m === "DELETE" && id) {
    logRequest("DELETE", `/investimentos/ativos/${id}`);
    const naoEncontrado = await verificarExistencia(c, "inv_ativos", id, "Ativo não encontrado", userId);
    if (naoEncontrado) return naoEncontrado;

    // As FKs de posições, operações, dividendos e histórico têm ON DELETE
    // CASCADE → excluir o ativo remove tudo junto. As transações de extrato
    // de proventos permanecem (transacao_extrato_id é ON DELETE SET NULL).
    const { data: apagados, error } = await c.from("inv_ativos").delete().eq("id", id).select("id");
    if (error) { logError("Excluir ativo", error); return erro(error.message); }
    // RLS apaga zero linhas, em silêncio, quando o agregado não tem todas as contas do ativo.
    if (!apagados?.length) return erro("Este ativo tem dados em contas não compartilhadas com você; só o dono pode excluí-lo.", 403);
    return json({ mensagem: "Ativo e dados vinculados excluídos com sucesso" });
  }

  return erro("Rota não encontrada", 404);
}

// Mensagem de erro (409) quando o INSERT/UPDATE colide com a constraint
// uq_inv_ativos_user_ticker. Busca o ativo já existente pra citar o nome dele
// e explicar POR QUE colidiu — sem isso a mensagem genérica ("já existe um
// ativo com este ticker") não deixa claro que, no caso comum de Tesouro
// Direto, o motivo é o título ser o MESMO (indexador+vencimento), mesmo com
// taxa contratada diferente entre compras — e que a ação certa é registrar
// uma nova operação no ativo existente, não cadastrar outro.
async function mensagemDuplicidade(
  c: Db, userId: string, ticker: string, tipoAtivo: string,
): Promise<string> {
  if (!ticker) return "Já existe um ativo com este ticker na sua carteira.";
  const { data: existente } = await c.from("inv_ativos")
    .select("nome").eq("user_id", userId).eq("ticker", ticker).maybeSingle();
  const nome = existente?.nome ? `"${existente.nome}"` : `o ticker ${ticker}`;
  if (tipoAtivo === "TESOURO_DIRETO") {
    return `Você já tem ${nome} cadastrado — no Tesouro Direto o título é identificado ` +
      `por indexador + vencimento, não pela taxa contratada (a taxa muda a cada compra, ` +
      `o título é o mesmo). Para registrar esta nova compra, abra "Movimentações" no ` +
      `ativo existente em vez de cadastrar um novo.`;
  }
  return `Já existe um ativo (${nome}) com o ticker ${ticker} na sua carteira. Se é uma ` +
    `nova compra do mesmo ativo, registre-a como operação nele; se é um ativo diferente, ` +
    `ajuste o identificador antes de salvar.`;
}

// rf_limite_faixa e rf_percentual_indice_2 (taxa escalonada por valor, ex.:
// CDB "até R$10.000 = 120% CDI, acima = 100% CDI") são tudo-ou-nada — mesma
// regra da constraint chk_inv_ativos_rf_faixa_par no banco.
export function validarFaixaRF(limite: unknown, percentual2: unknown): string | null {
  if ((limite != null) !== (percentual2 != null)) {
    return "rf_limite_faixa e rf_percentual_indice_2 devem ser informados juntos";
  }
  return null;
}

// POS_FIXADO/HIBRIDO com taxa numérica (rf_percentual_indice ou rf_taxa_fixa)
// exige rf_indice: sem ele, o rótulo rf_taxa (derivado em DrawerAtivo.rotuloTaxaRF
// e usado como fonte do cálculo por primeiraTaxa() em mercado.ts) nunca é
// montado — fica null — e o motor de renda fixa cai no fallback de 100% do
// índice, ignorando o percentual configurado. Achado ago/2026: CDB cadastrado
// sem rf_indice rendeu a 100% CDI em vez dos 120% configurados.
export function validarIndiceObrigatorio(
  indexador: unknown, indice: unknown, percentualIndice: unknown, taxaFixa: unknown,
): string | null {
  const usaTaxa = percentualIndice != null || taxaFixa != null;
  if (usaTaxa && (indexador === "POS_FIXADO" || indexador === "HIBRIDO") && indice == null) {
    return "rf_indice é obrigatório quando rf_percentual_indice ou rf_taxa_fixa é informado";
  }
  return null;
}

export function validarNota(nota: unknown): string | null {
  if (nota == null) return null;
  const n = Number(nota);
  if (!Number.isFinite(n) || n < 0 || n > 10) return "nota_usuario deve estar entre 0 e 10";
  return null;
}

// Respostas do questionário: objeto { pergunta_id: indice 0..4 }
export function validarRespostas(respostas: unknown): string | null {
  if (respostas == null) return null;
  if (typeof respostas !== "object" || Array.isArray(respostas)) {
    return "questionario_respostas deve ser um objeto { pergunta: indice }";
  }
  for (const [k, v] of Object.entries(respostas as Record<string, unknown>)) {
    const n = Number(v);
    if (!k || !Number.isInteger(n) || n < 0 || n > 4) {
      return "questionario_respostas: cada resposta deve ser um índice inteiro entre 0 e 4";
    }
  }
  return null;
}

// Características de renda fixa (rf_*) — válidas para RENDA_FIXA/TESOURO_DIRETO
// — e categoria de FII (fii_categoria) — válida para tipo FII.
export function validarCamposRF(body: Record<string, unknown>): string | null {
  if (body.rf_subtipo != null && !SUBTIPOS_RF.includes(String(body.rf_subtipo))) {
    return `rf_subtipo inválido: ${SUBTIPOS_RF.join(" | ")}`;
  }
  if (body.rf_indexador != null && !INDEXADORES_RF.includes(String(body.rf_indexador))) {
    return `rf_indexador inválido: ${INDEXADORES_RF.join(" | ")}`;
  }
  if (body.rf_indice != null && !INDICES_RF.includes(String(body.rf_indice))) {
    return `rf_indice inválido: ${INDICES_RF.join(" | ")}`;
  }
  for (const campo of ["rf_percentual_indice", "rf_taxa_fixa", "rf_limite_faixa", "rf_percentual_indice_2"]) {
    const v = body[campo];
    if (v != null && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) {
      return `${campo} deve ser um número ≥ 0`;
    }
  }
  if (body.rf_taxa != null && String(body.rf_taxa).length > 80) {
    return "rf_taxa deve ter no máximo 80 caracteres";
  }
  if (body.rf_emissor != null && String(body.rf_emissor).length > 80) {
    return "rf_emissor deve ter no máximo 80 caracteres";
  }
  if (body.rf_vencimento != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(body.rf_vencimento))) {
    return "rf_vencimento deve estar no formato YYYY-MM-DD";
  }
  if (body.fii_categoria != null && !CATEGORIAS_FII.includes(String(body.fii_categoria))) {
    return `fii_categoria inválida: ${CATEGORIAS_FII.join(" | ")}`;
  }
  if (body.fii_vp != null && (typeof body.fii_vp !== "number" || !Number.isFinite(body.fii_vp) || body.fii_vp <= 0)) {
    return "fii_vp deve ser um número > 0";
  }
  if (body.acoes_subtipo != null && !SUBTIPOS_ACOES.includes(String(body.acoes_subtipo))) {
    return `acoes_subtipo inválido: ${SUBTIPOS_ACOES.join(" | ")}`;
  }
  // LPA pode ser negativo (empresa no prejuízo) — só valida que é número finito.
  if (body.acao_lpa != null && (typeof body.acao_lpa !== "number" || !Number.isFinite(body.acao_lpa))) {
    return "acao_lpa deve ser um número";
  }
  if (body.acao_vpa != null && (typeof body.acao_vpa !== "number" || !Number.isFinite(body.acao_vpa) || body.acao_vpa <= 0)) {
    return "acao_vpa deve ser um número > 0";
  }
  if (body.cripto_rendimento_aa != null) {
    const v = Number(body.cripto_rendimento_aa);
    if (!Number.isFinite(v) || v < 0 || v > 1000) {
      return "cripto_rendimento_aa deve ser um número entre 0 e 1000 (% a.a.)";
    }
  }
  if (body.cripto_rendimento_inicio != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(body.cripto_rendimento_inicio))) {
    return "cripto_rendimento_inicio deve estar no formato YYYY-MM-DD";
  }
  if (body.cripto_rendimento_periodicidade != null
      && !["DIARIA", "SEMANAL", "MENSAL"].includes(String(body.cripto_rendimento_periodicidade))) {
    return "cripto_rendimento_periodicidade inválida: DIARIA | SEMANAL | MENSAL";
  }
  return null;
}

// ============================================================
// /investimentos/alocacoes — alocação ideal por tipo
// GET lista; PUT faz upsert do conjunto (soma deve ser 100%)
// ============================================================

export async function rotaAlocacoes(c: Db, req: Request, m: string, userId: string) {
  if (m === "GET") {
    logRequest("GET", "/investimentos/alocacoes");
    const { data, error } = await c.from("inv_alocacoes_tipo").select("*").eq("user_id", userId).order("tipo_ativo");
    if (error) { logError("Listar alocacoes", error); return erro(error.message); }
    return json({ dados: data });
  }

  if (m === "PUT") {
    const body = await req.json();
    logRequest("PUT", "/investimentos/alocacoes", body);

    const itens = Array.isArray(body.alocacoes) ? body.alocacoes : null;
    if (!itens || itens.length === 0) {
      return erro("alocacoes (array de { tipo_ativo, percentual_ideal }) é obrigatório");
    }

    let soma = 0;
    const linhas = [];
    for (const item of itens) {
      const tipo = String(item?.tipo_ativo ?? "");
      if (!TIPOS_ATIVO.includes(tipo)) return erro(`tipo_ativo inválido: ${tipo}`);
      const pct = Number(item?.percentual_ideal);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) return erro(`percentual_ideal inválido para ${tipo}`);
      soma += pct;
      linhas.push({ user_id: userId, tipo_ativo: tipo, percentual_ideal: pct, updated_at: new Date().toISOString() });
    }

    // Tolerância para arredondamento de ponto flutuante
    if (Math.abs(soma - 100) > 0.01) {
      return erro(`a soma dos percentuais deve ser 100% (atual: ${soma.toFixed(2)}%)`);
    }

    const { data, error } = await c
      .from("inv_alocacoes_tipo")
      .upsert(linhas, { onConflict: "user_id,tipo_ativo" })
      .select();
    if (error) { logError("Upsert alocacoes", error); return erro(error.message); }
    logSuccess("Alocações atualizadas", { count: data?.length });
    return json({ dados: data });
  }

  return erro("Método não permitido", 405);
}
