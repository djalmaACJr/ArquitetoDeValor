// ============================================================
// Arquiteto de Valor — Testes automatizados
// tests/12_investimentos.test.ts
//
// Cobre critérios de aceite: CA-INV01 a CA-INV18
// (ativos, posições, alocações, dividendos + extrato,
//  histórico mensal e dashboard)
// ============================================================

import { api } from "./setup";

let contaId:      string;
let categoriaId:  string;
let ativoId:      string;
let posicaoId:    string;
let tipoDivId:    string;       // tipo mapeado em categoria
let tipoDivSemCatId: string;    // tipo SEM categoria (CA-INV10)
let dividendoPagoId:  string;
let dividendoProjId:  string;
let txPagaId:    string;
let txProjId:    string;

const TICKER = "JESTINV1";

function hoje(): string {
  return new Date().toISOString().split("T")[0];
}

function dataFutura(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toISOString().split("T")[0];
}

function mesOffset(offset: number): string {
  const d = new Date();
  // dia 1 ANTES de aplicar o offset — sem isso, rodar em dia 29/30/31 e
  // recuar pra um mês mais curto (ex.: hoje 31/ago, offset -2 → cai em
  // 31/jun, que não existe → JS ROLA pra 01/jul) faz dois offsets
  // DIFERENTES colidirem no mesmo mês. Achado real (ago/2026): CA-INV30
  // rodando no dia 31 fazia mesOffset(-2) e mesOffset(-1) caírem os dois em
  // "2026-07" (um sobrescrevia o histórico do outro via upsert), quebrando
  // o cenário "histórico completo -2→-1→0" que o teste monta.
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return d.toISOString().slice(0, 7);
}

// Payload válido de questionário: 10 perguntas cobrindo os 4 critérios
// (FUNDAMENTOS, CRESCIMENTO, DIVIDENDOS, VALUATION) + pesos somando 100.
function questionarioValido(prefixoId: string) {
  const criterios = ["FUNDAMENTOS", "CRESCIMENTO", "DIVIDENDOS", "VALUATION"];
  const perguntas = Array.from({ length: 10 }, (_, i) => ({
    id: `${prefixoId}_${i}`,
    criterio: criterios[i % criterios.length],
    texto: `Pergunta de teste ${i}`,
    opcoes: ["Muito baixo", "Baixo", "Médio", "Alto", "Muito alto"],
  }));
  return { perguntas, pesos: { FUNDAMENTOS: 25, CRESCIMENTO: 25, DIVIDENDOS: 25, VALUATION: 25 } };
}

// Remove resíduos de execuções anteriores (idempotência da suíte)
async function limparResiduosJest(): Promise<void> {
  const { data: divs } = await api("/investimentos/dividendos");
  for (const d of (divs?.dados ?? []).filter((d: any) => d.inv_ativos?.ticker?.startsWith("JESTINV"))) {
    await api(`/investimentos/dividendos/${d.id}`, "DELETE");
  }
  const { data: ativos } = await api("/investimentos/ativos");
  for (const a of (ativos?.dados ?? []).filter((a: any) => (a.ticker as string).startsWith("JESTINV"))) {
    const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${a.id}`);
    for (const p of pos?.dados ?? []) {
      const { data: hist } = await api(`/investimentos/historico-mensal?ativo_id=${a.id}`);
      for (const h of hist?.dados ?? []) await api(`/investimentos/historico-mensal/${h.id}`, "DELETE");
      await api(`/investimentos/posicoes/${p.id}`, "DELETE");
    }
    await api(`/investimentos/ativos/${a.id}`, "DELETE");
  }
  const { data: tipos } = await api("/investimentos/tipos-dividendo");
  for (const t of (tipos?.dados ?? []).filter((t: any) => (t.nome as string).startsWith("Jest"))) {
    await api(`/investimentos/tipos-dividendo/${t.id}`, "DELETE");
  }
}

describe("Investimentos — CA-INV01 a CA-INV18", () => {

  beforeAll(async () => {
    // Conta e categoria existentes do usuário de teste
    const { data: contas } = await api("/contas") as { data: { dados: Record<string, unknown>[] } };
    expect(contas.dados.length).toBeGreaterThan(0);
    contaId = (contas.dados[0].conta_id ?? contas.dados[0].id) as string;

    const { data: cats } = await api("/categorias?apenas_pai=true") as { data: { dados: Record<string, unknown>[] } };
    expect(cats.dados.length).toBeGreaterThan(0);
    categoriaId = cats.dados[0].id as string;

    await limparResiduosJest();

    // Tipos de dividendo: um mapeado em categoria, outro sem
    const { data: t1 } = await api("/investimentos/tipos-dividendo", "POST", {
      nome: "Jest Dividendo", categoria_id: categoriaId,
    });
    tipoDivId = t1.dados.id as string;

    const { data: t2 } = await api("/investimentos/tipos-dividendo", "POST", {
      nome: "Jest Sem Categoria",
    });
    tipoDivSemCatId = t2.dados.id as string;
  }, 30000);

  afterAll(async () => {
    await limparResiduosJest();
  }, 30000);

  // ── Ativos ──────────────────────────────────────────────────

  test("CA-INV01 — POST /investimentos/ativos cria ativo com ticker normalizado", async () => {
    const { status, data } = await api("/investimentos/ativos", "POST", {
      ticker: "jestinv1", nome: "Jest Ativo Cripto", tipo_ativo: "CRIPTOMOEDAS", nota_usuario: 7.5,
    });
    expect(status).toBe(201);
    expect(data.dados.ticker).toBe(TICKER);
    expect(data.dados.tipo_ativo).toBe("CRIPTOMOEDAS");
    expect(Number(data.dados.nota_usuario)).toBe(7.5);
    ativoId = data.dados.id;
  });

  test("CA-INV02 — POST /investimentos/ativos com tipo_ativo inválido retorna 400", async () => {
    const { status } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINV9", nome: "Tipo inválido", tipo_ativo: "BITCOIN",
    });
    expect(status).toBe(400);
  });

  test("CA-INV03 — POST /investimentos/ativos com ticker duplicado retorna 409", async () => {
    const { status } = await api("/investimentos/ativos", "POST", {
      ticker: TICKER, nome: "Duplicado", tipo_ativo: "ACOES",
    });
    expect(status).toBe(409);
  });

  test("CA-INV04 — GET /investimentos/ativos filtra por tipo", async () => {
    const { status, data } = await api("/investimentos/ativos?tipo=CRIPTOMOEDAS");
    expect(status).toBe(200);
    const tickers = data.dados.map((a: any) => a.ticker);
    expect(tickers).toContain(TICKER);
    for (const a of data.dados) expect(a.tipo_ativo).toBe("CRIPTOMOEDAS");
  });

  test("CA-INV05 — PUT /investimentos/ativos/:id valida nota_usuario (0..10)", async () => {
    const { status: sErr } = await api(`/investimentos/ativos/${ativoId}`, "PUT", { nota_usuario: 11 });
    expect(sErr).toBe(400);

    const { status, data } = await api(`/investimentos/ativos/${ativoId}`, "PUT", { nota_usuario: 9 });
    expect(status).toBe(200);
    expect(Number(data.dados.nota_usuario)).toBe(9);
  });

  test("CA-INV19 — características de renda fixa e categoria de FII são validadas e persistidas", async () => {
    // rf_indexador inválido → 400
    const { status: sErr } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINV8", nome: "RF inválida", tipo_ativo: "RENDA_FIXA", rf_indexador: "FLUTUANTE",
    });
    expect(sErr).toBe(400);

    // fii_categoria inválida → 400
    const { status: sErr2 } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINV8", nome: "FII inválido", tipo_ativo: "FII", fii_categoria: "HIBRIDO",
    });
    expect(sErr2).toBe(400);

    // CDB pós-fixado com FGC e tabela regressiva (características da tabela de referência)
    const { status, data } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINV8", nome: "Jest CDB 110% CDI", tipo_ativo: "RENDA_FIXA",
      rf_subtipo: "CDB", rf_indexador: "POS_FIXADO", rf_taxa: "110% CDI",
      rf_emissor: "Banco Jest", rf_vencimento: "2028-01-15",
      rf_garantia_fgc: true, rf_isento_ir: false,
    });
    expect(status).toBe(201);
    expect(data.dados.rf_subtipo).toBe("CDB");
    expect(data.dados.rf_indexador).toBe("POS_FIXADO");
    expect(data.dados.rf_garantia_fgc).toBe(true);
    expect(data.dados.rf_isento_ir).toBe(false);

    // PUT muda para LCI isenta de IR
    const { status: sPut, data: dPut } = await api(`/investimentos/ativos/${data.dados.id}`, "PUT", {
      rf_subtipo: "LCI", rf_isento_ir: true,
    });
    expect(sPut).toBe(200);
    expect(dPut.dados.rf_subtipo).toBe("LCI");
    expect(dPut.dados.rf_isento_ir).toBe(true);

    await api(`/investimentos/ativos/${data.dados.id}`, "DELETE");
  });

  test("CA-INV21 — editar a forma de rentabilidade de renda fixa reconstrói o histórico mensal", async () => {
    // Ativo importado SEM indexador (rentabilidade não marcada)
    const { status: sAtivo, data: dAtivo } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINV9", nome: "Jest CDB sem indexador", tipo_ativo: "RENDA_FIXA", rf_subtipo: "CDB",
    });
    expect(sAtivo).toBe(201);
    const aId = dAtivo.dados.id as string;

    // Aporte de 3 meses atrás
    const compra = `${mesOffset(-3)}-10`;
    const { status: sPos } = await api("/investimentos/posicoes", "POST", {
      ativo_id: aId, conta_id: contaId, quantidade: 1, preco_custo: 1000, data_compra: compra,
    });
    expect(sPos).toBe(201);

    // Simula o snapshot achatado no custo que a importação gravou (sem indexador, taxa 0)
    const { status: sSnap } = await api("/investimentos/historico-mensal", "POST", {
      ativo_id: aId, conta_id: contaId, mes_ano: mesOffset(-2), valor_mercado: 1000,
    });
    expect(sSnap).toBe(201);

    // Marca pós-fixado 110% CDI → deve apagar o histórico defasado e reconstruir
    const { status: sPut } = await api(`/investimentos/ativos/${aId}`, "PUT", {
      rf_indexador: "POS_FIXADO", rf_indice: "CDI", rf_percentual_indice: 110, rf_taxa: "110% CDI",
    });
    expect(sPut).toBe(200);

    const { data: hist } = await api(`/investimentos/historico-mensal?ativo_id=${aId}`);
    const serie = (hist?.dados ?? []) as { mes_ano: string; valor_mercado: number }[];
    // Série reconstruída do aporte até o mês corrente (3 meses atrás .. atual)
    expect(serie.length).toBeGreaterThanOrEqual(4);
    const porMes = new Map(serie.map((h) => [h.mes_ano, Number(h.valor_mercado)]));
    // O mês que estava achatado no custo agora rende acima dele
    expect(porMes.get(mesOffset(-2))!).toBeGreaterThan(1000);
    // E a rentabilidade acumula no tempo (mês corrente > primeiro mês)
    expect(porMes.get(mesOffset(0))!).toBeGreaterThan(porMes.get(mesOffset(-3))!);

    // Limpeza
    for (const h of serie) await api(`/investimentos/historico-mensal/${(h as any).id}`, "DELETE");
    const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
    for (const p of pos?.dados ?? []) await api(`/investimentos/posicoes/${p.id}`, "DELETE");
    await api(`/investimentos/ativos/${aId}`, "DELETE");
  });

  test("CA-INV22 — pós-fixado aditivo (CDI + 2%) rende diferente do multiplicativo (102% CDI)", async () => {
    const compra = `${mesOffset(-3)}-10`;

    // Cria um CDB pós-fixado, aporta 3 meses atrás e marca a taxa (dispara o
    // rebuild do histórico). Devolve o valor de mercado do mês corrente.
    async function valorAtual(ticker: string, taxa: string): Promise<number> {
      const { data: dA } = await api("/investimentos/ativos", "POST", {
        ticker, nome: `Jest ${taxa}`, tipo_ativo: "RENDA_FIXA", rf_subtipo: "CDB",
      });
      const id = dA.dados.id as string;
      await api("/investimentos/posicoes", "POST", {
        ativo_id: id, conta_id: contaId, quantidade: 1, preco_custo: 1000, data_compra: compra,
      });
      await api(`/investimentos/ativos/${id}`, "PUT", {
        rf_indexador: "POS_FIXADO", rf_indice: "CDI", rf_taxa: taxa,
      });
      const { data: hist } = await api(`/investimentos/historico-mensal?ativo_id=${id}`);
      const serie = (hist?.dados ?? []) as { mes_ano: string; valor_mercado: number; id: string }[];
      const atual = serie.find((h) => h.mes_ano === mesOffset(0));
      // Limpeza
      for (const h of serie) await api(`/investimentos/historico-mensal/${h.id}`, "DELETE");
      const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${id}`);
      for (const p of pos?.dados ?? []) await api(`/investimentos/posicoes/${p.id}`, "DELETE");
      await api(`/investimentos/ativos/${id}`, "DELETE");
      return Number(atual?.valor_mercado ?? 0);
    }

    const aditivo       = await valorAtual("JESTINVA", "CDI + 2%");
    const multiplicativo = await valorAtual("JESTINVB", "102% CDI");

    // Para qualquer CDI < 100% a.a., (CDI + 2%) > (1,02 × CDI). Ambos > custo.
    expect(aditivo).toBeGreaterThan(1000);
    expect(multiplicativo).toBeGreaterThan(1000);
    expect(aditivo).toBeGreaterThan(multiplicativo);
  });

  test("CA-INV28 — taxa escalonada por faixa (rf_limite_faixa/rf_percentual_indice_2): validação e cálculo progressivo", async () => {
    // `valorAtual()` (abaixo) faz ~8 chamadas HTTP sequenciais por chamada e
    // é invocado 3x — quase 30 round-trips no total. Sob o mesmo pico de
    // carga do Supabase (compute burstable, achado ago/2026 — ver CLAUDE.md
    // e o timeout de 11_objetivos.test.ts) os 60s padrão às vezes não bastam
    // (achado real em CI: timeout aos 60000ms exatos). Timeout maior só
    // aqui, não em todo o arquivo.
    // Só um dos dois campos → 400 (tudo-ou-nada, tanto no POST quanto no PUT parcial)
    const { status: sErr1 } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVF1", nome: "Jest CDB faixa inválida", tipo_ativo: "RENDA_FIXA", rf_subtipo: "CDB",
      rf_indexador: "POS_FIXADO", rf_indice: "CDI", rf_percentual_indice: 120, rf_limite_faixa: 10000,
    });
    expect(sErr1).toBe(400);

    const { data: dValido } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVF1", nome: "Jest CDB faixa válida", tipo_ativo: "RENDA_FIXA", rf_subtipo: "CDB",
      rf_indexador: "POS_FIXADO", rf_indice: "CDI", rf_percentual_indice: 120,
      rf_limite_faixa: 10000, rf_percentual_indice_2: 100,
    });
    const idValido = dValido.dados.id as string;
    const { status: sErr2 } = await api(`/investimentos/ativos/${idValido}`, "PUT", { rf_percentual_indice_2: null });
    expect(sErr2).toBe(400); // deixaria rf_limite_faixa órfão no estado final
    await api(`/investimentos/ativos/${idValido}`, "DELETE");

    // Cálculo: CDB "até R$10.000 = 120% CDI, acima = 100% CDI" aportado com
    // R$14.000 deve render um valor ENTRE o de 100% CDI flat sobre 14.000 e o
    // de 120% CDI flat sobre 14.000 (progressivo, não tudo-ou-nada) — mesma
    // técnica comparativa do CA-INV22 (evita depender do valor real do CDI).
    const compra = `${mesOffset(-3)}-10`;
    async function valorAtual(ticker: string, campos: Record<string, unknown>): Promise<number> {
      const { data: dA } = await api("/investimentos/ativos", "POST", {
        ticker, nome: `Jest ${ticker}`, tipo_ativo: "RENDA_FIXA", rf_subtipo: "CDB",
      });
      const id = dA.dados.id as string;
      await api("/investimentos/posicoes", "POST", {
        ativo_id: id, conta_id: contaId, quantidade: 14000, preco_custo: 1, data_compra: compra,
      });
      await api(`/investimentos/ativos/${id}`, "PUT", {
        rf_indexador: "POS_FIXADO", rf_indice: "CDI", ...campos,
      });
      const { data: hist } = await api(`/investimentos/historico-mensal?ativo_id=${id}`);
      const serie = (hist?.dados ?? []) as { mes_ano: string; valor_mercado: number; id: string }[];
      const atual = serie.find((h) => h.mes_ano === mesOffset(0));
      for (const h of serie) await api(`/investimentos/historico-mensal/${h.id}`, "DELETE");
      const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${id}`);
      for (const p of pos?.dados ?? []) await api(`/investimentos/posicoes/${p.id}`, "DELETE");
      await api(`/investimentos/ativos/${id}`, "DELETE");
      return Number(atual?.valor_mercado ?? 0);
    }

    const flat100 = await valorAtual("JESTINVF2", { rf_percentual_indice: 100, rf_taxa: "100% CDI" });
    const flat120 = await valorAtual("JESTINVF3", { rf_percentual_indice: 120, rf_taxa: "120% CDI" });
    const faixa    = await valorAtual("JESTINVF4", {
      rf_percentual_indice: 120, rf_limite_faixa: 10000, rf_percentual_indice_2: 100,
      rf_taxa: "120% CDI até R$10.000, 100% CDI acima",
    });

    expect(flat100).toBeGreaterThan(14000);
    expect(faixa).toBeGreaterThan(flat100);
    expect(faixa).toBeLessThan(flat120);
  }, 120_000);

  test("CA-INV29 — rf_indice é obrigatório junto de rf_percentual_indice/rf_taxa_fixa (POS_FIXADO/HIBRIDO)", async () => {
    // Achado ago/2026: sem essa validação, um CDB podia ser salvo com
    // rf_percentual_indice preenchido mas rf_indice vazio — o rótulo rf_taxa
    // (fonte do cálculo em mercado.ts) nunca era gerado e a posição rendia
    // com o fallback de 100% do índice, ignorando o percentual configurado.
    const { status: sErr1 } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVIDX", nome: "Jest CDB sem índice", tipo_ativo: "RENDA_FIXA", rf_subtipo: "CDB",
      rf_indexador: "POS_FIXADO", rf_percentual_indice: 110,
    });
    expect(sErr1).toBe(400);

    // rf_taxa livre sem rf_percentual_indice/rf_taxa_fixa continua permitido
    // sem rf_indice (não é o cenário que dispara o cálculo por índice).
    const { status: sOk, data: dOk } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVIDX", nome: "Jest CDB taxa livre", tipo_ativo: "RENDA_FIXA", rf_subtipo: "CDB",
      rf_indexador: "POS_FIXADO", rf_taxa: "110% CDI",
    });
    expect(sOk).toBe(201);
    const idOk = dOk.dados.id as string;

    // PUT parcial que só adiciona rf_percentual_indice, sem rf_indice — checa
    // o estado FINAL (existente + alteração), mesma regra da faixa acima.
    const { status: sErr2 } = await api(`/investimentos/ativos/${idOk}`, "PUT", { rf_percentual_indice: 110 });
    expect(sErr2).toBe(400);

    const { status: sErr3 } = await api(`/investimentos/ativos/${idOk}`, "PUT", {
      rf_indice: "CDI", rf_percentual_indice: 110,
    });
    expect(sErr3).toBe(200);

    await api(`/investimentos/ativos/${idOk}`, "DELETE");
  });

  test("CA-INV31 — Ações: valida acao_lpa/acao_vpa e recalcula acao_valor_justo (Graham) no cadastro e no PUT parcial", async () => {
    // acao_vpa <= 0 → 400 (VPA não pode ser negativo/zero; LPA pode)
    const { status: sErrVpa } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVGRA", nome: "Jest Graham", tipo_ativo: "ACOES", acao_lpa: 2, acao_vpa: 0,
    });
    expect(sErrVpa).toBe(400);

    // acao_lpa não-numérico → 400
    const { status: sErrLpa } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVGRA", nome: "Jest Graham", tipo_ativo: "ACOES", acao_lpa: "dois", acao_vpa: 8,
    });
    expect(sErrLpa).toBe(400);

    // Cadastro com LPA=2, VPA=8 → Valor Justo = raiz(22,5 × 2 × 8) = raiz(360)
    const { status, data } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVGRA", nome: "Jest Graham", tipo_ativo: "ACOES", acao_lpa: 2, acao_vpa: 8,
    });
    expect(status).toBe(201);
    const id = data.dados.id as string;
    expect(Number(data.dados.acao_lpa)).toBe(2);
    expect(Number(data.dados.acao_vpa)).toBe(8);
    expect(Number(data.dados.acao_valor_justo)).toBeCloseTo(Math.sqrt(22.5 * 2 * 8), 6);
    expect(data.dados.acao_fundamentos_origem).toBe("MANUAL");

    // PUT parcial só com acao_lpa — precisa recalcular o Valor Justo usando
    // o acao_vpa JÁ SALVO (8), não perdê-lo. Mesma classe de bug que já
    // mordeu o rf_indice (ver validarIndiceObrigatorio) — um recálculo que
    // só olha o body, não o estado final, silenciosamente derrapa.
    const { status: sPut1, data: dPut1 } = await api(`/investimentos/ativos/${id}`, "PUT", { acao_lpa: 4 });
    expect(sPut1).toBe(200);
    expect(Number(dPut1.dados.acao_lpa)).toBe(4);
    expect(Number(dPut1.dados.acao_vpa)).toBe(8);
    expect(Number(dPut1.dados.acao_valor_justo)).toBeCloseTo(Math.sqrt(22.5 * 4 * 8), 6);

    // PUT parcial só com acao_vpa — mesma checagem, agora usando o
    // acao_lpa já salvo (4).
    const { status: sPut2, data: dPut2 } = await api(`/investimentos/ativos/${id}`, "PUT", { acao_vpa: 2 });
    expect(sPut2).toBe(200);
    expect(Number(dPut2.dados.acao_lpa)).toBe(4);
    expect(Number(dPut2.dados.acao_vpa)).toBe(2);
    expect(Number(dPut2.dados.acao_valor_justo)).toBeCloseTo(Math.sqrt(22.5 * 4 * 2), 6);

    // LPA negativo (empresa no prejuízo) é válido, mas zera o Valor Justo
    // (Graham não se aplica) — não é erro de validação.
    const { status: sPut3, data: dPut3 } = await api(`/investimentos/ativos/${id}`, "PUT", { acao_lpa: -1 });
    expect(sPut3).toBe(200);
    expect(Number(dPut3.dados.acao_lpa)).toBe(-1);
    expect(dPut3.dados.acao_valor_justo).toBeNull();

    await api(`/investimentos/ativos/${id}`, "DELETE");
  });

  test("CA-INV32 — questionário por categoria de FII: ?categoria= valida, isola a chave de unicidade e não afeta o genérico", async () => {
    // categoria só se aplica a FII
    const { status: sErrTipo } = await api("/investimentos/questionarios/ACOES?categoria=PAPEL");
    expect(sErrTipo).toBe(400);

    // categoria inválida
    const { status: sErrCat } = await api("/investimentos/questionarios/FII?categoria=HIBRIDO");
    expect(sErrCat).toBe(400);

    // Sem nenhum questionário salvo ainda → 404 (nem genérico nem por categoria)
    const { status: s404Generico } = await api("/investimentos/questionarios/FII");
    expect(s404Generico).toBe(404);
    const { status: s404Papel } = await api("/investimentos/questionarios/FII?categoria=PAPEL");
    expect(s404Papel).toBe(404);

    // Salva o genérico (sem categoria)
    const generico = questionarioValido("gen");
    const { status: sPutGen, data: dPutGen } = await api("/investimentos/questionarios/FII", "PUT", generico);
    expect(sPutGen).toBe(200);
    expect(dPutGen.dados.fii_categoria).toBe("");

    // Salva um específico pra PAPEL — chave de unicidade diferente, não
    // deve sobrescrever nem ser sobrescrito pelo genérico.
    const papel = questionarioValido("pap");
    const { status: sPutPapel, data: dPutPapel } = await api(
      "/investimentos/questionarios/FII?categoria=PAPEL", "PUT", papel,
    );
    expect(sPutPapel).toBe(200);
    expect(dPutPapel.dados.fii_categoria).toBe("PAPEL");

    // GET sem categoria continua devolvendo o genérico, intacto
    const { status: sGetGen, data: dGetGen } = await api("/investimentos/questionarios/FII");
    expect(sGetGen).toBe(200);
    expect(dGetGen.dados.fii_categoria).toBe("");
    expect(dGetGen.dados.perguntas[0].id).toBe("gen_0");

    // GET ?categoria=PAPEL devolve o específico, não o genérico
    const { status: sGetPapel, data: dGetPapel } = await api("/investimentos/questionarios/FII?categoria=PAPEL");
    expect(sGetPapel).toBe(200);
    expect(dGetPapel.dados.perguntas[0].id).toBe("pap_0");

    // Categoria sem custom próprio (TIJOLO) continua 404 — sem fallback
    // automático no backend (é decisão de UI usar o genérico nesse caso).
    const { status: s404Tijolo } = await api("/investimentos/questionarios/FII?categoria=TIJOLO");
    expect(s404Tijolo).toBe(404);

    // DELETE só do específico — genérico sobrevive
    const { status: sDelPapel } = await api("/investimentos/questionarios/FII?categoria=PAPEL", "DELETE");
    expect(sDelPapel).toBe(200);
    const { status: sGetPapelApos } = await api("/investimentos/questionarios/FII?categoria=PAPEL");
    expect(sGetPapelApos).toBe(404);
    const { status: sGetGenApos } = await api("/investimentos/questionarios/FII");
    expect(sGetGenApos).toBe(200);

    await api("/investimentos/questionarios/FII", "DELETE");
  });

  test("CA-INV24 — vencimento limita a série: passado para no vencimento, futuro volta a render", async () => {
    const { data: dA } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVV", nome: "Jest CDB com vencimento", tipo_ativo: "RENDA_FIXA", rf_subtipo: "CDB",
    });
    const aId = dA.dados.id as string;

    // Aporte 4 meses atrás
    await api("/investimentos/posicoes", "POST", {
      ativo_id: aId, conta_id: contaId, quantidade: 1, preco_custo: 1000, data_compra: `${mesOffset(-4)}-10`,
    });

    const vencMesPassado = mesOffset(-2);
    // Classifica (110% CDI) + vencimento 2 meses atrás → rebuild
    const { status: sPut } = await api(`/investimentos/ativos/${aId}`, "PUT", {
      rf_indexador: "POS_FIXADO", rf_indice: "CDI", rf_percentual_indice: 110, rf_taxa: "110% CDI",
      rf_vencimento: `${vencMesPassado}-15`,
    });
    expect(sPut).toBe(200);

    const { data: h1 } = await api(`/investimentos/historico-mensal?ativo_id=${aId}`);
    const serie1 = (h1?.dados ?? []) as { mes_ano: string; valor_mercado: number; id: string }[];
    const meses1 = serie1.map((h) => h.mes_ano);
    // Nenhum mês depois do vencimento; o mês de vencimento rende acima do custo
    expect(meses1.every((m) => m <= vencMesPassado)).toBe(true);
    expect(meses1).toContain(vencMesPassado);
    expect(meses1).not.toContain(mesOffset(0));
    const noVenc = serie1.find((h) => h.mes_ano === vencMesPassado);
    expect(Number(noVenc?.valor_mercado)).toBeGreaterThan(1000);

    // Estende o vencimento para o futuro → série volta a ir até o mês corrente
    const { status: sPut2 } = await api(`/investimentos/ativos/${aId}`, "PUT", {
      rf_vencimento: `${mesOffset(12)}-15`,
    });
    expect(sPut2).toBe(200);

    const { data: h2 } = await api(`/investimentos/historico-mensal?ativo_id=${aId}`);
    const serie2 = (h2?.dados ?? []) as { mes_ano: string; valor_mercado: number; id: string }[];
    expect(serie2.map((h) => h.mes_ano)).toContain(mesOffset(0));

    // Limpeza
    for (const h of serie2) await api(`/investimentos/historico-mensal/${h.id}`, "DELETE");
    const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
    for (const p of pos?.dados ?? []) await api(`/investimentos/posicoes/${p.id}`, "DELETE");
    await api(`/investimentos/ativos/${aId}`, "DELETE");
  });

  test("CA-INV20 — GET /investimentos/busca-externa valida tipo e tamanho mínimo da query", async () => {
    const { status: s1 } = await api("/investimentos/busca-externa?tipo=BITCOIN&q=petr");
    expect(s1).toBe(400); // tipo inválido

    const { status: s2 } = await api("/investimentos/busca-externa?tipo=ACOES&q=p");
    expect(s2).toBe(400); // q < 2 caracteres
  });

  // ── Posições ────────────────────────────────────────────────

  test("CA-INV06 — POST /investimentos/posicoes exige conta válida", async () => {
    const { status: s1 } = await api("/investimentos/posicoes", "POST", {
      ativo_id: ativoId, quantidade: 1, preco_custo: 10, data_compra: hoje(),
    });
    expect(s1).toBe(400); // sem conta_id

    const { status: s2 } = await api("/investimentos/posicoes", "POST", {
      ativo_id: ativoId, conta_id: "00000000-0000-0000-0000-000000000000",
      quantidade: 1, preco_custo: 10, data_compra: hoje(),
    });
    expect(s2).toBe(404); // conta inexistente
  });

  test("CA-INV07 — POST /investimentos/posicoes calcula valor_custo = qtd × preço", async () => {
    const { status, data } = await api("/investimentos/posicoes", "POST", {
      ativo_id: ativoId, conta_id: contaId, quantidade: 10, preco_custo: 25.5, data_compra: hoje(),
    });
    expect(status).toBe(201);
    expect(Number(data.dados.valor_custo)).toBe(255.0);
    posicaoId = data.dados.id;
  });

  test("CA-INV23 — operação mantém a posição (compra soma c/ preço médio, venda abate/encerra, delete recalcula)", async () => {
    const { data: dA } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVOP", nome: "Jest Operações", tipo_ativo: "ACOES",
    });
    const aId = dA.dados.id as string;
    const posDoAtivo = async () => {
      const { data } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
      return (data?.dados ?? [])[0] as { id: string; quantidade: number; preco_custo: number; status: string };
    };

    // 1) Compra (sem posicao_id) cria a posição via ativo_id + conta_id
    const { status: s1 } = await api("/investimentos/operacoes", "POST", {
      ativo_id: aId, conta_id: contaId, tipo_operacao: "COMPRA",
      quantidade: 10, preco_unitario: 20, valor_total: 200, data_operacao: `${mesOffset(-2)}-10`,
    });
    expect(s1).toBe(201);
    let p = await posDoAtivo();
    expect(Number(p.quantidade)).toBe(10);
    expect(Number(p.preco_custo)).toBeCloseTo(20, 6);
    expect(p.status).toBe("ATIVA");

    // 2) Segunda compra → preço médio ponderado: (10×20 + 10×30)/20 = 25
    await api("/investimentos/operacoes", "POST", {
      ativo_id: aId, conta_id: contaId, tipo_operacao: "COMPRA",
      quantidade: 10, preco_unitario: 30, valor_total: 300, data_operacao: `${mesOffset(-1)}-10`,
    });
    p = await posDoAtivo();
    expect(Number(p.quantidade)).toBe(20);
    expect(Number(p.preco_custo)).toBeCloseTo(25, 6);

    // 3) Venda parcial abate a quantidade (média preservada)
    const { data: dV } = await api("/investimentos/operacoes", "POST", {
      ativo_id: aId, conta_id: contaId, tipo_operacao: "VENDA",
      quantidade: 5, preco_unitario: 40, valor_total: 200, data_operacao: hoje(),
    });
    const opVenda = dV.dados.id as string;
    p = await posDoAtivo();
    expect(Number(p.quantidade)).toBe(15);
    expect(Number(p.preco_custo)).toBeCloseTo(25, 6);

    // 4) PUT com tipo_operacao inválido → 400
    const { status: sErr } = await api(`/investimentos/operacoes/${opVenda}`, "PUT", { tipo_operacao: "INVALIDO" });
    expect(sErr).toBe(400);

    // 5) DELETE da venda recalcula a posição de volta para 20
    const { status: sDel } = await api(`/investimentos/operacoes/${opVenda}`, "DELETE");
    expect(sDel).toBe(200);
    p = await posDoAtivo();
    expect(Number(p.quantidade)).toBe(20);

    // 6) Venda total → posição ENCERRADA (quantidade 0)
    await api("/investimentos/operacoes", "POST", {
      ativo_id: aId, conta_id: contaId, tipo_operacao: "VENDA",
      quantidade: 20, preco_unitario: 50, valor_total: 1000, data_operacao: hoje(),
    });
    p = await posDoAtivo();
    expect(Number(p.quantidade)).toBe(0);
    expect(p.status).toBe("ENCERRADA");

    // Limpeza (DELETE da posição cascateia as operações)
    const { data: posAll } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
    for (const pp of posAll?.dados ?? []) await api(`/investimentos/posicoes/${pp.id}`, "DELETE");
    await api(`/investimentos/ativos/${aId}`, "DELETE");
  });

  test("CA-INV33 — transferência de ativo carrega o custo (origem encerra, destino herda), bloqueia edição isolada e exclui o par", async () => {
    const { data: dO } = await api("/investimentos/ativos", "POST", { ticker: "JESTINVTO", nome: "Jest Transf Origem", tipo_ativo: "FII" });
    const { data: dD } = await api("/investimentos/ativos", "POST", { ticker: "JESTINVTD", nome: "Jest Transf Destino", tipo_ativo: "FII" });
    const oId = dO.dados.id as string, dId = dD.dados.id as string;
    const posDe = async (id: string) => {
      const { data } = await api(`/investimentos/posicoes?ativo_id=${id}`);
      return (data?.dados ?? [])[0] as { id: string; quantidade: number; preco_custo: number; status: string } | undefined;
    };
    await api("/investimentos/operacoes", "POST", {
      ativo_id: oId, conta_id: contaId, tipo_operacao: "COMPRA",
      quantidade: 10, preco_unitario: 50, valor_total: 500, data_operacao: `${mesOffset(-2)}-10`,
    });

    // validações
    const base = { ativo_origem_id: oId, conta_origem_id: contaId, ativo_destino_id: dId, quantidade_entrada: 25, data_operacao: hoje() };
    expect((await api("/investimentos/transferencias-ativo", "POST", { ...base, quantidade_entrada: 0 })).status).toBe(400);
    expect((await api("/investimentos/transferencias-ativo", "POST", { ...base, ativo_destino_id: oId })).status).toBe(400);
    expect((await api("/investimentos/transferencias-ativo", "POST", { ...base, quantidade_saida: 999 })).status).toBe(400);
    // destino de OUTRO tipo (ação) é recusado
    const { data: dA } = await api("/investimentos/ativos", "POST", { ticker: "JESTINVTA", nome: "Jest Transf Acao", tipo_ativo: "ACOES" });
    expect((await api("/investimentos/transferencias-ativo", "POST", { ...base, ativo_destino_id: dA.dados.id })).status).toBe(400);
    await api(`/investimentos/ativos/${dA.dados.id}`, "DELETE");

    // transferência total: 10 cotas (custo 500) → 25 cotas do destino
    const { status, data } = await api("/investimentos/transferencias-ativo", "POST", base);
    expect(status).toBe(201);
    expect(Number(data.dados.custo_transferido)).toBeCloseTo(500, 2);
    const idPar = data.dados.id_par_transferencia as string;
    expect(idPar).toBeTruthy();

    const pO = await posDe(oId), pD = await posDe(dId);
    expect(pO?.status).toBe("ENCERRADA");
    expect(Number(pO?.quantidade)).toBe(0);
    expect(pD?.status).toBe("ATIVA");
    expect(Number(pD?.quantidade)).toBe(25);
    expect(Number(pD?.preco_custo)).toBeCloseTo(20, 6); // 500 / 25 — custo carregado, sem ganho/perda

    // operação isolada de um par não pode ser editada nem excluída
    const { data: ops } = await api(`/investimentos/operacoes?ativo_id=${dId}`);
    const opPar = (ops.dados as any[]).find((o) => o.id_par_transferencia === idPar);
    expect(opPar).toBeTruthy();
    expect((await api(`/investimentos/operacoes/${opPar.id}`, "DELETE")).status).toBe(409);
    expect((await api(`/investimentos/operacoes/${opPar.id}`, "PUT", { quantidade: 1 })).status).toBe(409);

    // GET ?id_par_transferencia= devolve as 2 pernas (venda+compra), mesmo
    // com ativos diferentes — usado pelo front pra pré-preencher a edição
    const { data: opsDoPar } = await api(`/investimentos/operacoes?id_par_transferencia=${idPar}`);
    expect((opsDoPar.dados as any[]).map((o) => o.tipo_operacao).sort()).toEqual(["COMPRA", "VENDA"]);
    expect((opsDoPar.dados as any[]).every((o) => o.id_par_transferencia === idPar)).toBe(true);

    // excluir o par restaura a origem e zera o destino
    expect((await api(`/investimentos/transferencias-ativo/${idPar}`, "DELETE")).status).toBe(200);
    expect(Number((await posDe(oId))?.quantidade)).toBe(10);
    expect(Number((await posDe(dId))?.quantidade)).toBe(0);
    expect((await api(`/investimentos/transferencias-ativo/${idPar}`, "DELETE")).status).toBe(404);

    for (const id of [oId, dId]) {
      const { data: posAll } = await api(`/investimentos/posicoes?ativo_id=${id}`);
      for (const pp of posAll?.dados ?? []) await api(`/investimentos/posicoes/${pp.id}`, "DELETE");
      await api(`/investimentos/ativos/${id}`, "DELETE");
    }
  }, 60000);

  test("CA-INV39 — prazos e notícias: lista, marca como feito e valida a entrada", async () => {
    const lista = await api("/investimentos/prazos");
    expect(lista.status).toBe(200);
    expect(Array.isArray(lista.data.dados)).toBe(true);
    expect((await api("/investimentos/prazos", "POST", {})).status).toBe(400);
    const chave = "jest|CUSTO_MEDIO|2000-01-01";
    expect((await api("/investimentos/prazos", "POST", { chave })).status).toBe(200);
    expect((await api("/investimentos/prazos", "POST", { chave })).status).toBe(200); // repetir não falha
    const feitos = await api("/investimentos/prazos?feitos=1");
    expect((feitos.data.dados as { chave: string }[]).filter((f) => f.chave === chave)).toHaveLength(1);

    // resumo pelo mentor: entrada inválida é recusada antes de chamar a IA
    expect((await api("/investimentos/noticias", "POST", { modo: "X", noticias: [] })).status).toBe(400);
    expect((await api("/investimentos/noticias", "POST", { modo: "RESUMO", noticias: [] })).status).toBe(400);
  }, 30000);

  // v7.8.0 — análise de relatórios também para stocks/REITs (EDGAR) e ações (CVM).
  // Sem depender de rede/IA: só o contrato das rotas (tipos aceitos, ativo inexistente,
  // sincronização por ativo sem documento) — a leitura real da SEC/CVM é coberta pelos
  // testes Deno (textoResultados/fundamentosAcao) e por validação manual.
  test("CA-INV34 — relatórios: stocks entram no fluxo (disponíveis/sincronizar), ETF e ativo inexistente são rejeitados", async () => {
    const { data: dS } = await api("/investimentos/ativos", "POST", { ticker: "JESTRELSTK", nome: "Jest Stock Relatorio", tipo_ativo: "STOCKS" });
    const { data: dE } = await api("/investimentos/ativos", "POST", { ticker: "JESTRELETF", nome: "Jest ETF Relatorio", tipo_ativo: "ETF" });
    const sId = dS.dados.id as string, eId = dE.dados.id as string;

    // stock: lista de documentos disponíveis vem vazia (ticker fictício fora da SEC), mas a rota aceita o tipo
    const disp = await api(`/investimentos/relatorios-fii/disponiveis?ativo_id=${sId}`);
    expect(disp.status).toBe(200);
    expect(Array.isArray(disp.data.dados)).toBe(true);
    expect(disp.data.dados).toHaveLength(0);

    // sincronizar por ativo: não falha e não insere nada para um ticker inexistente na SEC
    const sync = await api("/investimentos/relatorios-fii/sincronizar", "POST", { ativo_id: sId });
    expect(sync.status).toBe(200);
    expect(sync.data.dados.inseridos).toBe(0);

    // analisar sem nenhum documento: nunca cria análise (404 sem documento ou 4xx de config de IA)
    const an = await api("/investimentos/relatorios-fii/analisar", "POST", { ativo_id: sId });
    expect([400, 404, 422]).toContain(an.status);

    // ETF não tem relatório periódico; ativo inexistente → 404
    expect((await api("/investimentos/relatorios-fii/analisar", "POST", { ativo_id: eId })).status).toBe(400);
    expect((await api("/investimentos/relatorios-fii/analisar", "POST", { ativo_id: "00000000-0000-0000-0000-000000000000" })).status).toBe(404);

    for (const id of [sId, eId]) await api(`/investimentos/ativos/${id}`, "DELETE");
  }, 90000);

  // Etapa 2 da análise (v7.9.0): validações da rota sem gastar IA — a conta de
  // pesos/rentabilidade/tempo de casa é coberta pelos testes Deno (analisePessoal).
  test("CA-INV35 — análise pessoal (etapa 2): exige analise_id válido, 404 para análise inexistente/de outro usuário", async () => {
    expect((await api("/investimentos/relatorios-fii/analise-pessoal", "POST", {})).status).toBe(400);
    expect((await api("/investimentos/relatorios-fii/analise-pessoal", "POST", { analise_id: "nao-e-uuid" })).status).toBe(400);
    expect((await api("/investimentos/relatorios-fii/analise-pessoal", "POST", { analise_id: "00000000-0000-0000-0000-000000000000" })).status).toBe(404);
  }, 60000);

  // Assembleias de FIIs (v8.0.0): só o contrato das rotas, sem rede/IA — a leitura do Fundos.NET
  // e o resumo por IA são validados manualmente; as funções puras têm testes Deno (assembleiasFii.test.ts).
  test("CA-INV36 — assembleias de FIIs: lista do próprio usuário; analisar valida ativo_id, tipo (só FII) e existência", async () => {
    const lista = await api("/investimentos/assembleias-fii");
    expect(lista.status).toBe(200);
    expect(Array.isArray(lista.data.dados)).toBe(true);
    expect((await api("/investimentos/assembleias-fii?nao_vistas=1")).status).toBe(200);

    expect((await api("/investimentos/assembleias-fii/analisar", "POST", {})).status).toBe(400);
    expect((await api("/investimentos/assembleias-fii/analisar", "POST", { ativo_id: "nao-e-uuid" })).status).toBe(400);
    expect((await api("/investimentos/assembleias-fii/analisar", "POST", { ativo_id: "00000000-0000-0000-0000-000000000000" })).status).toBe(404);

    const { data: dE } = await api("/investimentos/ativos", "POST", { ticker: "JESTASSETF", nome: "Jest ETF Assembleia", tipo_ativo: "ETF" });
    const eId = dE.dados.id as string;
    expect((await api("/investimentos/assembleias-fii/analisar", "POST", { ativo_id: eId })).status).toBe(400); // só FII
    await api(`/investimentos/ativos/${eId}`, "DELETE");

    expect((await api("/investimentos/assembleias-fii/00000000-0000-0000-0000-000000000000", "PUT", { visto: true })).status).toBe(404);
  }, 60000);

  // E-mail de entrada (v8.0.0, fase 2): só o contrato das rotas do usuário. O webhook (`entrada_email`)
  // é do provedor e tem testes Deno (assinatura, remetentes); aqui não se cria endereço (ficaria na conta de teste).
  test("CA-INV37 — e-mail de entrada: lista, valida retenção (7–365), apelido, remetente e ações de mensagem", async () => {
    const lista = await api("/investimentos/email-entrada");
    expect(lista.status).toBe(200);
    expect(Array.isArray(lista.data.dados.remetentes)).toBe(true);
    expect(Array.isArray(lista.data.dados.mensagens)).toBe(true);

    expect((await api("/investimentos/email-entrada/config", "PUT", { retencao_dias: 3 })).status).toBe(400);
    expect((await api("/investimentos/email-entrada/config", "PUT", { retencao_dias: 400 })).status).toBe(400);
    expect((await api("/investimentos/email-entrada/config", "PUT", {})).status).toBe(400);
    expect((await api("/investimentos/email-entrada/endereco", "POST", { apelido: "A" })).status).toBe(400);

    expect((await api("/investimentos/email-entrada/remetentes", "POST", { padrao: "sem-arroba" })).status).toBe(400);
    const { status: sR, data: dR } = await api("/investimentos/email-entrada/remetentes", "POST", { padrao: "@jest-teste.com.br" });
    expect(sR).toBe(201);
    expect((await api(`/investimentos/email-entrada/remetentes/${dR.dados.id}`, "DELETE")).status).toBe(200);

    const inexistente = "00000000-0000-0000-0000-000000000000";
    expect((await api(`/investimentos/email-entrada/mensagens/${inexistente}`, "PUT", { acao: "aprovar" })).status).toBe(404);
    expect((await api(`/investimentos/email-entrada/mensagens/${inexistente}`, "PUT", { acao: "xyz" })).status).toBe(400);
    // v8.2.0: texto completo (opt-in) — mensagem de outro usuário/inexistente nunca devolve corpo; a listagem não traz o texto.
    expect((await api(`/investimentos/email-entrada/mensagens/${inexistente}/corpo`)).status).toBe(404);
    for (const m of lista.data.dados.mensagens) {
      expect(m).not.toHaveProperty("corpo");
      expect(typeof m.tem_corpo).toBe("boolean");
    }
  }, 60000);

  // Relatório enviado à mão (v8.2.0): só validações de entrada (não cria documento na conta de teste).
  test("CA-INV38 — relatório manual e cobertura: validam entrada e nunca criam dado com PDF inválido", async () => {
    expect((await api("/investimentos/relatorios-fii/manual", "POST", {})).status).toBe(400);
    const naoPdf = Buffer.from("isto não é um pdf".repeat(50)).toString("base64");
    expect((await api("/investimentos/relatorios-fii/manual", "POST", { pdf_base64: naoPdf })).status).toBe(400);
    expect((await api("/investimentos/relatorios-fii/manual?id=qualquer", "DELETE")).status).toBe(400);
    expect((await api("/investimentos/relatorios-fii/cobertura?mes=2026-13")).status).toBe(400);
    expect((await api("/investimentos/relatorios-fii/cobertura")).status).toBe(400);
    const ok = await api("/investimentos/relatorios-fii/cobertura?mes=2026-10");
    expect(ok.status).toBe(200);
    expect(Array.isArray(ok.data.dados.itens)).toBe(true);
  }, 60000);

  // O pré-agendamento do RESGATE no vencimento foi REMOVIDO do backend
  // (poluía a lista de operações e distorcia totais sem filtro de data —
  // ver comentário em fecharPosicoesVencidas). Hoje o fechamento é só via
  // snapshot-auto/cron quando o vencimento passa (coberto pelo CA-INV26).
  // Este teste valida o comportamento atual: vencimento futuro NÃO gera
  // operação de resgate e as aplicações mantêm o saldo normalmente.
  test("CA-INV25 — RF com vencimento futuro não pré-agenda resgate e aplicações somam o saldo", async () => {
    const venc = `${mesOffset(6)}-15`;
    const { data: dA } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVRP", nome: "Jest RF Resgate Programado", tipo_ativo: "RENDA_FIXA",
      rf_subtipo: "CDB", rf_indexador: "POS_FIXADO", rf_taxa: "110% CDI",
      rf_emissor: "Banco Jest", rf_vencimento: venc,
    });
    const aId = dA.dados.id as string;
    const posDoAtivo = async () => {
      const { data } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
      return (data?.dados ?? [])[0] as { id: string; quantidade: number; status: string };
    };
    const opsDoAtivo = async (posId: string) => {
      const { data } = await api(`/investimentos/operacoes?posicao_id=${posId}`);
      return (data?.dados ?? []) as { tipo_operacao: string; quantidade: number; data_operacao: string }[];
    };

    // Aplicação (APORTE) cria a posição — sem resgate pré-agendado.
    await api("/investimentos/operacoes", "POST", {
      ativo_id: aId, conta_id: contaId, tipo_operacao: "APORTE",
      quantidade: 1, preco_unitario: 1000, valor_total: 1000, data_operacao: `${mesOffset(-1)}-10`,
    });
    let p = await posDoAtivo();
    expect(Number(p.quantidade)).toBe(1);
    expect(p.status).toBe("ATIVA");

    let ops = await opsDoAtivo(p.id);
    expect(ops.find((o) => o.tipo_operacao === "RESGATE")).toBeUndefined();

    // Nova aplicação soma no saldo — e continua sem resgate pré-agendado.
    await api("/investimentos/operacoes", "POST", {
      ativo_id: aId, conta_id: contaId, tipo_operacao: "APORTE",
      quantidade: 2, preco_unitario: 1000, valor_total: 2000, data_operacao: `${mesOffset(-1)}-20`,
    });
    p = await posDoAtivo();
    expect(Number(p.quantidade)).toBe(3);
    expect(p.status).toBe("ATIVA");
    ops = await opsDoAtivo(p.id);
    expect(ops.find((o) => o.tipo_operacao === "RESGATE")).toBeUndefined();

    const { data: posAll } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
    for (const pp of posAll?.dados ?? []) await api(`/investimentos/posicoes/${pp.id}`, "DELETE");
    await api(`/investimentos/ativos/${aId}`, "DELETE");
  });

  test("CA-INV26 — snapshot-auto encerra posição de RF cujo vencimento já passou", async () => {
    const venc = `${mesOffset(-2)}-15`;
    const { data: dA } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVVE", nome: "Jest RF Vencida", tipo_ativo: "RENDA_FIXA",
      rf_subtipo: "CDB", rf_indexador: "POS_FIXADO", rf_taxa: "110% CDI",
      rf_emissor: "Banco Jest", rf_vencimento: venc,
    });
    const aId = dA.dados.id as string;
    const posDoAtivo = async () => {
      const { data } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
      return (data?.dados ?? [])[0] as { id: string; quantidade: number; status: string };
    };

    await api("/investimentos/operacoes", "POST", {
      ativo_id: aId, conta_id: contaId, tipo_operacao: "APORTE",
      quantidade: 1, preco_unitario: 1000, valor_total: 1000, data_operacao: `${mesOffset(-6)}-10`,
    });
    let p = await posDoAtivo();
    expect(p.status).toBe("ATIVA"); // ainda não passou pelo snapshot

    const { status: sSnap } = await api("/investimentos/snapshot-auto", "POST", {});
    expect(sSnap).toBe(200);
    p = await posDoAtivo();
    expect(p.status).toBe("ENCERRADA");
    expect(Number(p.quantidade)).toBe(0);

    const { data: posAll } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
    for (const pp of posAll?.dados ?? []) await api(`/investimentos/posicoes/${pp.id}`, "DELETE");
    await api(`/investimentos/ativos/${aId}`, "DELETE");
  }, 180000); // snapshot-auto sem conta_id recalcula TODAS as posições ATIVA do usuário (3 min: tolera o compute throttled da CI)
             // (cotação real via brapi por ticker) — custo varia com a API externa.

  // O DELETE de ativo passou a excluir EM CASCATA (FKs ON DELETE CASCADE
  // de posições/operações/dividendos/histórico) — o antigo bloqueio 409 não
  // existe mais. Usa um ativo descartável próprio: excluir o `ativoId`
  // compartilhado aqui derrubaria os testes de dividendos seguintes.
  test("CA-INV18 — DELETE /investimentos/ativos/:id exclui posições e operações em cascata", async () => {
    const { data: dA } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVDEL", nome: "Jest Delete Cascata", tipo_ativo: "ACOES",
    });
    const aId = dA.dados.id as string;
    await api("/investimentos/posicoes", "POST", {
      ativo_id: aId, conta_id: contaId, quantidade: 1, preco_custo: 10, data_compra: hoje(),
    });

    const { status } = await api(`/investimentos/ativos/${aId}`, "DELETE");
    expect(status).toBe(200);

    // Cascata: posições somem junto e o ativo não existe mais.
    const { data: posAll } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
    expect((posAll?.dados ?? []).length).toBe(0);
    const { status: sGet } = await api(`/investimentos/ativos/${aId}`);
    expect(sGet).toBe(404);
  });

  // ── Alocação ideal ──────────────────────────────────────────

  test("CA-INV08 — PUT /investimentos/alocacoes com soma ≠ 100% retorna 400", async () => {
    const { status, data } = await api("/investimentos/alocacoes", "PUT", {
      alocacoes: [
        { tipo_ativo: "ACOES", percentual_ideal: 50 },
        { tipo_ativo: "CRIPTOMOEDAS", percentual_ideal: 30 },
      ],
    });
    expect(status).toBe(400);
    expect(String(data.erro)).toMatch(/100/);
  });

  test("CA-INV09 — PUT /investimentos/alocacoes com soma 100% persiste e GET reflete", async () => {
    const { status } = await api("/investimentos/alocacoes", "PUT", {
      alocacoes: [
        { tipo_ativo: "ACOES", percentual_ideal: 60 },
        { tipo_ativo: "CRIPTOMOEDAS", percentual_ideal: 40 },
      ],
    });
    expect(status).toBe(200);

    const { data } = await api("/investimentos/alocacoes");
    const cripto = data.dados.find((a: any) => a.tipo_ativo === "CRIPTOMOEDAS");
    expect(Number(cripto?.percentual_ideal)).toBe(40);
  });

  // ── Dividendos + extrato ────────────────────────────────────

  test("CA-INV10 — POST /investimentos/dividendos com tipo sem categoria retorna 409", async () => {
    const { status, data } = await api("/investimentos/dividendos", "POST", {
      ativo_id: ativoId, conta_id: contaId, valor: 10, data_pagamento: hoje(),
      tipo_ativo: "CRIPTOMOEDAS", tipo_dividendo_id: tipoDivSemCatId,
    });
    expect(status).toBe(409);
    expect(String(data.erro)).toMatch(/categoria/i);
  });

  test("CA-INV11 — POST /investimentos/dividendos (data ≤ hoje) gera transação PAGO no extrato", async () => {
    const { status, data } = await api("/investimentos/dividendos", "POST", {
      ativo_id: ativoId, conta_id: contaId, valor: 12.34, data_pagamento: hoje(),
      tipo_ativo: "CRIPTOMOEDAS", tipo_dividendo_id: tipoDivId, descricao: "Jest div pago",
    });
    expect(status).toBe(201);
    dividendoPagoId = data.dados.id;
    txPagaId = data.dados.transacao_extrato_id;
    expect(txPagaId).toBeTruthy();
    expect(data.dados.transacoes?.status).toBe("PAGO");

    // Transação visível no extrato com descrição "TICKER - Tipo" e RECEITA
    const { status: sTx, data: tx } = await api(`/transacoes/${txPagaId}`);
    expect(sTx).toBe(200);
    expect(tx.status).toBe("PAGO");
    expect(tx.tipo).toBe("RECEITA");
    expect(tx.descricao).toContain(TICKER);
    expect(Number(tx.valor)).toBe(12.34);
  });

  test("CA-INV12 — POST /investimentos/dividendos com data futura gera PROJECAO", async () => {
    const { status, data } = await api("/investimentos/dividendos", "POST", {
      ativo_id: ativoId, conta_id: contaId, valor: 50, data_pagamento: dataFutura(15),
      tipo_ativo: "CRIPTOMOEDAS", tipo_dividendo_id: tipoDivId,
    });
    expect(status).toBe(201);
    dividendoProjId = data.dados.id;
    txProjId = data.dados.transacao_extrato_id;
    expect(data.dados.transacoes?.status).toBe("PROJECAO");

    const { data: tx } = await api(`/transacoes/${txProjId}`);
    expect(tx.status).toBe("PROJECAO");
    expect(Number(tx.valor_projetado)).toBe(50);
  });

  test("CA-INV14 — PUT /investimentos/dividendos/:id sincroniza valor na transação", async () => {
    const { status, data } = await api(`/investimentos/dividendos/${dividendoProjId}`, "PUT", { valor: 55 });
    expect(status).toBe(200);
    expect(Number(data.dados.valor)).toBe(55);

    const { data: tx } = await api(`/transacoes/${txProjId}`);
    expect(Number(tx.valor)).toBe(55);
    expect(Number(tx.valor_projetado)).toBe(55); // projeção acompanha
  });

  test("CA-INV13 — POST /investimentos/dividendos/:id/confirmar converte PROJECAO em PAGO", async () => {
    const { status, data } = await api(`/investimentos/dividendos/${dividendoProjId}/confirmar`, "POST", {
      valor: 52.5, data_pagamento: hoje(),
    });
    expect(status).toBe(200);
    expect(data.dados.transacoes?.status).toBe("PAGO");
    expect(Number(data.dados.valor)).toBe(52.5);

    const { data: tx } = await api(`/transacoes/${txProjId}`);
    expect(tx.status).toBe("PAGO");
    expect(Number(tx.valor)).toBe(52.5);

    // Confirmar de novo → 409
    const { status: s2 } = await api(`/investimentos/dividendos/${dividendoProjId}/confirmar`, "POST");
    expect(s2).toBe(409);
  });

  test("CA-INV15 — DELETE /investimentos/dividendos/:id remove a transação do extrato", async () => {
    const { status } = await api(`/investimentos/dividendos/${dividendoPagoId}`, "DELETE");
    expect(status).toBe(200);
    dividendoPagoId = "";

    const { status: sTx } = await api(`/transacoes/${txPagaId}`);
    expect(sTx).toBe(404);
  });

  // ── Histórico mensal ────────────────────────────────────────

  test("CA-INV16 — POST /investimentos/historico-mensal calcula variação contra o mês anterior", async () => {
    // Mês passado: 255 (= custo). Quantidade derivada das posições (10)
    const { status: s1, data: d1 } = await api("/investimentos/historico-mensal", "POST", {
      ativo_id: ativoId, conta_id: contaId, mes_ano: mesOffset(-1), valor_mercado: 255,
    });
    expect(s1).toBe(201);
    expect(Number(d1.dados.quantidade)).toBe(10);
    expect(Number(d1.dados.variacao_percentual)).toBe(0); // sem mês anterior

    // Mês atual: 280 → +25 sobre 255 = +9.8039%
    const { status: s2, data: d2 } = await api("/investimentos/historico-mensal", "POST", {
      ativo_id: ativoId, conta_id: contaId, mes_ano: mesOffset(0), valor_mercado: 280,
    });
    expect(s2).toBe(201);
    expect(Number(d2.dados.rentabilidade_mes)).toBe(25);
    expect(Number(d2.dados.variacao_percentual)).toBeCloseTo(9.8039, 3);

    // mes_ano inválido → 400
    const { status: s3 } = await api("/investimentos/historico-mensal", "POST", {
      ativo_id: ativoId, conta_id: contaId, mes_ano: "2026/06", valor_mercado: 100,
    });
    expect(s3).toBe(400);
  });

  test("CA-INV17 — GET /investimentos/dashboard consolida por tipo com snapshot e alocação", async () => {
    const { status, data } = await api("/investimentos/dashboard");
    expect(status).toBe(200);
    expect(data.dados).toHaveProperty("tipos");

    const cripto = data.dados.tipos.find((t: any) => t.tipo_ativo === "CRIPTOMOEDAS");
    expect(cripto).toBeTruthy();
    // Snapshot mais recente (280) prevalece sobre o custo (255)
    expect(Number(cripto.valor_mercado)).toBeGreaterThanOrEqual(280);
    expect(Number(cripto.percentual_ideal)).toBe(40);
    expect(cripto).toHaveProperty("desvio_pct");
  });

  test("CA-INV27 — GET /investimentos/ranking: sem periodo mantém compatibilidade; com periodo, usa o snapshot mensal (ou degrada com graça sem um)", async () => {
    // Escopado à conta de teste (conta_id) — não precisa da carteira real
    // inteira da conta compartilhada de testes: o filtro de período lê só
    // arqvalor.inv_historico_mensal (sem busca externa nenhuma).
    const qs = `conta_id=${contaId}`;

    // Sem `periodo` → default TUDO, 100% igual ao comportamento anterior:
    // valor_mercado_inicio_periodo == valor_custo e rentabilidade_periodo_pct
    // == rentabilidade_pct (nenhum campo antigo muda).
    const { status: s1, data: d1 } = await api(`/investimentos/ranking?${qs}`);
    expect(s1).toBe(200);
    expect(d1.dados).toHaveProperty("ativos");
    expect(d1.dados).toHaveProperty("categorias");
    expect(d1.dados.periodo).toBe("TUDO");

    const semPeriodo = d1.dados.ativos.find((a: any) => a.ticker === TICKER);
    expect(semPeriodo).toBeTruthy();
    expect(Number(semPeriodo.valor_mercado_inicio_periodo)).toBeCloseTo(Number(semPeriodo.valor_custo), 6);
    expect(Number(semPeriodo.rentabilidade_periodo_pct)).toBeCloseTo(Number(semPeriodo.rentabilidade_pct), 6);
    expect(semPeriodo.periodo_desde_compra).toBe(false);

    const catCripto = d1.dados.categorias.find((c: any) => c.tipo_ativo === "CRIPTOMOEDAS");
    expect(catCripto).toBeTruthy();
    expect(catCripto).toHaveProperty("rentabilidade_periodo_pct");

    // Fixture dedicada pra exercitar as DUAS pontas do filtro de período:
    // comprado há 2 anos (bem antes de qualquer período testado, pra nunca
    // cair no atalho "comprado dentro do período") + só 1 snapshot mensal,
    // do mês passado.
    const { data: dA } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVPER", nome: "Jest Período", tipo_ativo: "ACOES",
    });
    const aId = dA.dados.id as string;
    await api("/investimentos/posicoes", "POST", {
      ativo_id: aId, conta_id: contaId, quantidade: 10, preco_custo: 20, data_compra: `${mesOffset(-24)}-05`,
    });
    await api("/investimentos/historico-mensal", "POST", {
      ativo_id: aId, conta_id: contaId, mes_ano: mesOffset(-1), valor_mercado: 220,
    });

    // periodo=MES: acha o snapshot do mês passado (220) — usa ELE, não o
    // custo — e marca periodo_desde_compra=false (achou dado de verdade).
    const { status: s2, data: d2 } = await api(`/investimentos/ranking?${qs}&periodo=MES`);
    expect(s2).toBe(200);
    expect(d2.dados.periodo).toBe("MES");
    const comMes = d2.dados.ativos.find((a: any) => a.ticker === "JESTINVPER");
    expect(comMes).toBeTruthy();
    expect(comMes.periodo_desde_compra).toBe(false);
    expect(Number(comMes.valor_mercado_inicio_periodo)).toBeCloseTo(220, 2);

    // periodo=ANO: não existe snapshot tão antigo (só o de 1 mês atrás) —
    // degrada com graça pra "desde a compra" (valor_custo = 10×20 = 200) em
    // vez de quebrar/dividir por zero.
    const { status: s3, data: d3 } = await api(`/investimentos/ranking?${qs}&periodo=ANO`);
    expect(s3).toBe(200);
    expect(d3.dados.periodo).toBe("ANO");
    const comAno = d3.dados.ativos.find((a: any) => a.ticker === "JESTINVPER");
    expect(comAno).toBeTruthy();
    expect(comAno.periodo_desde_compra).toBe(true);
    expect(Number(comAno.valor_mercado_inicio_periodo)).toBeCloseTo(200, 2);

    // periodo=SEMANA e periodo=MES_ATUAL: o ticker de teste (JESTINVPER) não
    // existe em fonte externa nenhuma (Yahoo/CoinGecko) — o backfill diário
    // não acha nada e cai pro MESMO fallback de snapshot mensal usado por
    // MES/SEMESTRE/ANO (não quebra, não crasha, não fica preso tentando
    // resolver o preço). Os dois usam a mesma busca diária (ver ranking()).
    for (const periodoDiario of ["SEMANA", "MES_ATUAL"]) {
      const { status, data } = await api(`/investimentos/ranking?${qs}&periodo=${periodoDiario}`);
      expect(status).toBe(200);
      expect(data.dados.periodo).toBe(periodoDiario);
      const comPeriodo = data.dados.ativos.find((a: any) => a.ticker === "JESTINVPER");
      expect(comPeriodo).toBeTruthy();
      expect(Number(comPeriodo.valor_mercado_inicio_periodo)).toBeCloseTo(220, 2);
    }

    // periodo inválido → cai pro default (TUDO), não quebra a requisição
    for (const invalido of ["SECULO", "DECADA"]) {
      const { status, data } = await api(`/investimentos/ranking?${qs}&periodo=${invalido}`);
      expect(status).toBe(200);
      expect(data.dados.periodo).toBe("TUDO");
    }

    // limpeza (histórico cascateia com a posição)
    const { data: posAll } = await api(`/investimentos/posicoes?ativo_id=${aId}`);
    for (const pp of posAll?.dados ?? []) await api(`/investimentos/posicoes/${pp.id}`, "DELETE");
    await api(`/investimentos/ativos/${aId}`, "DELETE");
  }, 45000);

  test("CA-INV30 — ranking: rentabilidade_periodo_pct de categoria/total é composta mês a mês, não a diferença simples início↔fim", async () => {
    // Achado ago/2026: a agregação por categoria (e o total geral) somava o
    // "valor no início" já composto de CADA ativo e tirava UMA razão simples
    // sobre a soma — matematicamente diferente de agregar ganho/início de
    // TODOS os ativos por MÊS primeiro e só então compor os meses (mesma
    // técnica do quadro "Rentabilidade", QuadroRentabilidadeIndices.tsx).
    // As duas formas só coincidem (por telescoping) quando todo ativo do
    // grupo tem histórico mensal completo, sem lacunas, cobrindo os MESMOS
    // meses — daí o cenário abaixo usa 2 ativos da mesma categoria com
    // cobertura de meses DIFERENTE (um com lacuna no meio) pra garantir que
    // a soma simples e a composição mês a mês DIVIRJAM de verdade.
    const { data: dP } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVGRPP", nome: "Jest Grupo P", tipo_ativo: "ACOES",
    });
    const pId = dP.dados.id as string;
    await api("/investimentos/posicoes", "POST", {
      ativo_id: pId, conta_id: contaId, quantidade: 1, preco_custo: 100, data_compra: `${mesOffset(-4)}-05`,
    });
    // Histórico completo: -2 (baseline) → -1 (+10%) → 0 (-10%)
    await api("/investimentos/historico-mensal", "POST", { ativo_id: pId, conta_id: contaId, mes_ano: mesOffset(-2), valor_mercado: 100 });
    await api("/investimentos/historico-mensal", "POST", { ativo_id: pId, conta_id: contaId, mes_ano: mesOffset(-1), valor_mercado: 110 });
    await api("/investimentos/historico-mensal", "POST", { ativo_id: pId, conta_id: contaId, mes_ano: mesOffset(0),  valor_mercado: 99 });

    const { data: dQ } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTINVGRPQ", nome: "Jest Grupo Q", tipo_ativo: "ACOES",
    });
    const qId = dQ.dados.id as string;
    await api("/investimentos/posicoes", "POST", {
      ativo_id: qId, conta_id: contaId, quantidade: 1, preco_custo: 1000, data_compra: `${mesOffset(-4)}-05`,
    });
    // Histórico COM LACUNA: -2 (baseline) → [sem snapshot em -1] → 0 (+50%
    // vs o último snapshot existente, -2).
    await api("/investimentos/historico-mensal", "POST", { ativo_id: qId, conta_id: contaId, mes_ano: mesOffset(-2), valor_mercado: 1000 });
    await api("/investimentos/historico-mensal", "POST", { ativo_id: qId, conta_id: contaId, mes_ano: mesOffset(0),  valor_mercado: 1500 });

    const { status, data } = await api(`/investimentos/ranking?conta_id=${contaId}&periodo=SEMESTRE`);
    expect(status).toBe(200);
    expect(typeof data.dados.rentabilidade_periodo_pct_total).toBe("number");

    const catAcoes = data.dados.categorias.find((c: any) => c.tipo_ativo === "ACOES");
    expect(catAcoes).toBeTruthy();
    const naiveCat = ((catAcoes.valor_mercado - catAcoes.valor_mercado_inicio_periodo) / catAcoes.valor_mercado_inicio_periodo) * 100;
    // Composto (nosso cálculo) precisa DIVERGIR visivelmente do simples
    // início↔fim — se algum dia isso voltar a ser igual, é sinal de que a
    // agregação regrediu pro cálculo simples (bug original).
    expect(Math.abs(catAcoes.rentabilidade_periodo_pct - naiveCat)).toBeGreaterThan(1);

    const naiveTotal = ((data.dados.total_mercado - data.dados.categorias.reduce((s: number, c: any) => s + c.valor_mercado_inicio_periodo, 0))
      / data.dados.categorias.reduce((s: number, c: any) => s + c.valor_mercado_inicio_periodo, 0)) * 100;
    expect(Math.abs(data.dados.rentabilidade_periodo_pct_total - naiveTotal)).toBeGreaterThan(1);

    // limpeza
    for (const aid of [pId, qId]) {
      const { data: hist } = await api(`/investimentos/historico-mensal?ativo_id=${aid}`);
      for (const h of hist?.dados ?? []) await api(`/investimentos/historico-mensal/${h.id}`, "DELETE");
      const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${aid}`);
      for (const p of pos?.dados ?? []) await api(`/investimentos/posicoes/${p.id}`, "DELETE");
      await api(`/investimentos/ativos/${aid}`, "DELETE");
    }
  });

  // Limpeza encadeada do que sobrou (projeção confirmada vira PAGO no extrato)
  test("CA-INV — limpeza: excluir dividendo confirmado, snapshots, posição e ativo", async () => {
    const { status: sDiv } = await api(`/investimentos/dividendos/${dividendoProjId}`, "DELETE");
    expect(sDiv).toBe(200);

    const { data: hist } = await api(`/investimentos/historico-mensal?ativo_id=${ativoId}`);
    for (const h of hist?.dados ?? []) {
      const { status } = await api(`/investimentos/historico-mensal/${h.id}`, "DELETE");
      expect(status).toBe(200);
    }

    const { status: sPos } = await api(`/investimentos/posicoes/${posicaoId}`, "DELETE");
    expect(sPos).toBe(200);

    const { status: sAtv } = await api(`/investimentos/ativos/${ativoId}`, "DELETE");
    expect(sAtv).toBe(200);
  });
});

// ============================================================
// Importação em lote — POST /investimentos/importar
// CA-INV-IMP01 a CA-INV-IMP05
// ============================================================
describe("Investimentos — importação em lote (CA-INV-IMP)", () => {
  const TICKER_IMP = "JESTINVIMP";
  let contaImpId: string;
  let categoriaImpId: string;

  const ontem = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().split("T")[0]; })();

  async function limparImp(): Promise<void> {
    const { data: divs } = await api("/investimentos/dividendos");
    for (const d of (divs?.dados ?? []).filter((d: any) => d.inv_ativos?.ticker === TICKER_IMP)) {
      await api(`/investimentos/dividendos/${d.id}`, "DELETE");
    }
    const { data: ativos } = await api("/investimentos/ativos");
    for (const a of (ativos?.dados ?? []).filter((a: any) => a.ticker === TICKER_IMP)) {
      const { data: hist } = await api(`/investimentos/historico-mensal?ativo_id=${a.id}`);
      for (const h of hist?.dados ?? []) await api(`/investimentos/historico-mensal/${h.id}`, "DELETE");
      const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${a.id}`);
      for (const p of pos?.dados ?? []) await api(`/investimentos/posicoes/${p.id}`, "DELETE");
      await api(`/investimentos/ativos/${a.id}`, "DELETE");
    }
    const { data: tipos } = await api("/investimentos/tipos-dividendo");
    for (const t of (tipos?.dados ?? []).filter((t: any) => (t.nome as string) === "Jest Imp Provento")) {
      await api(`/investimentos/tipos-dividendo/${t.id}`, "DELETE");
    }
  }

  beforeAll(async () => {
    const { data: contas } = await api("/contas") as { data: { dados: any[] } };
    contaImpId = (contas.dados[0].conta_id ?? contas.dados[0].id) as string;
    const { data: cats } = await api("/categorias?apenas_pai=true") as { data: { dados: any[] } };
    categoriaImpId = cats.dados[0].id as string;
    await limparImp();
    await api("/investimentos/tipos-dividendo", "POST", {
      nome: "Jest Imp Provento", categoria_id: categoriaImpId,
    });
  }, 30000);

  afterAll(async () => { await limparImp(); }, 30000);

  test("CA-INV-IMP01 — importa ativo + posição (custo do extrato) + operações", async () => {
    const { status, data } = await api("/investimentos/importar", "POST", {
      ativos: [{ ticker: TICKER_IMP, nome: "Jest Import Ação", tipo_ativo: "ACOES", moeda: "BRL" }],
      // custo médio = (100*10 + 100*12) / 200 = 11
      posicoes: [{ ticker: TICKER_IMP, conta_id: contaImpId, quantidade: 200, preco_custo: 11,
        data_compra: ontem, valor_mercado: 2600, mes_ano: mesOffset(0) }],
      operacoes: [
        { ticker: TICKER_IMP, conta_id: contaImpId, tipo_operacao: "COMPRA", quantidade: 100, preco_unitario: 10, valor_total: 1000, data_operacao: ontem },
        { ticker: TICKER_IMP, conta_id: contaImpId, tipo_operacao: "COMPRA", quantidade: 100, preco_unitario: 12, valor_total: 1200, data_operacao: ontem },
      ],
      dividendos: [],
      gerar_extrato_proventos: false,
    });
    expect(status).toBe(201);
    expect(data.dados.ativos_criados).toBeGreaterThanOrEqual(1);
    expect(data.dados.posicoes).toBeGreaterThanOrEqual(1);
    expect(data.dados.operacoes).toBe(2);

    // Posição persistida com o custo enviado e valor de mercado no histórico
    const { data: ativos } = await api("/investimentos/ativos");
    const ativo = (ativos.dados as any[]).find(a => a.ticker === TICKER_IMP);
    expect(ativo).toBeTruthy();
    const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${ativo.id}`);
    expect(pos.dados.length).toBe(1);
    expect(Number(pos.dados[0].preco_custo)).toBeCloseTo(11, 2);
    expect(Number(pos.dados[0].quantidade)).toBe(200);
  });

  test("CA-INV-IMP02 — idempotência: reimportar não duplica operações", async () => {
    const { data: ativos } = await api("/investimentos/ativos");
    const ativo = (ativos.dados as any[]).find(a => a.ticker === TICKER_IMP);
    const { data: pos } = await api(`/investimentos/posicoes?ativo_id=${ativo.id}`);
    const posId = pos.dados[0].id;

    const { status, data } = await api("/investimentos/importar", "POST", {
      ativos: [{ ticker: TICKER_IMP, nome: "Jest Import Ação", tipo_ativo: "ACOES" }],
      posicoes: [{ ticker: TICKER_IMP, conta_id: contaImpId, quantidade: 200, preco_custo: 11,
        data_compra: ontem, valor_mercado: 2600, mes_ano: mesOffset(0) }],
      operacoes: [
        { ticker: TICKER_IMP, conta_id: contaImpId, tipo_operacao: "COMPRA", quantidade: 100, preco_unitario: 10, valor_total: 1000, data_operacao: ontem },
        { ticker: TICKER_IMP, conta_id: contaImpId, tipo_operacao: "COMPRA", quantidade: 100, preco_unitario: 12, valor_total: 1200, data_operacao: ontem },
      ],
      dividendos: [],
      gerar_extrato_proventos: false,
    });
    expect(status).toBe(201);
    expect(data.dados.ativos_criados).toBe(0);
    expect(data.dados.operacoes).toBe(0);   // dedup

    const { data: ops } = await api(`/investimentos/operacoes?posicao_id=${posId}`);
    expect(ops.dados.length).toBe(2);        // continua 2, não 4
  });

  test("CA-INV-IMP03 — provento sem extrato não cria transação", async () => {
    const { status, data } = await api("/investimentos/importar", "POST", {
      ativos: [{ ticker: TICKER_IMP, nome: "Jest Import Ação", tipo_ativo: "ACOES" }],
      posicoes: [],
      operacoes: [],
      dividendos: [{ ticker: TICKER_IMP, conta_id: contaImpId, valor: 5.5, data_pagamento: ontem,
        tipo_ativo: "ACOES", tipo_dividendo_nome: "Jest Imp Provento" }],
      gerar_extrato_proventos: false,
    });
    expect(status).toBe(201);
    expect(data.dados.dividendos).toBe(1);
    expect(data.dados.dividendos_no_extrato).toBe(0);

    const { data: divs } = await api("/investimentos/dividendos");
    const div = (divs.dados as any[]).find(d => d.inv_ativos?.ticker === TICKER_IMP && Number(d.valor) === 5.5);
    expect(div).toBeTruthy();
    expect(div.transacao_extrato_id).toBeNull();
  });

  test("CA-INV-IMP04 — provento com extrato cria transação RECEITA", async () => {
    const { status, data } = await api("/investimentos/importar", "POST", {
      ativos: [{ ticker: TICKER_IMP, nome: "Jest Import Ação", tipo_ativo: "ACOES" }],
      posicoes: [],
      operacoes: [],
      dividendos: [{ ticker: TICKER_IMP, conta_id: contaImpId, valor: 9.9, data_pagamento: ontem,
        tipo_ativo: "ACOES", tipo_dividendo_nome: "Jest Imp Provento" }],
      gerar_extrato_proventos: true,
    });
    expect(status).toBe(201);
    expect(data.dados.dividendos).toBe(1);
    expect(data.dados.dividendos_no_extrato).toBe(1);

    const { data: divs } = await api("/investimentos/dividendos");
    const div = (divs.dados as any[]).find(d => d.inv_ativos?.ticker === TICKER_IMP && Number(d.valor) === 9.9);
    expect(div).toBeTruthy();
    expect(div.transacao_extrato_id).toBeTruthy();
  });

  test("CA-INV-IMP05 — payload vazio retorna 400", async () => {
    const { status } = await api("/investimentos/importar", "POST", {
      ativos: [], posicoes: [], operacoes: [], dividendos: [],
    });
    expect(status).toBe(400);
  });
});
