// Simulador de renda fixa — lib pura (sem rede/Supabase); roda no job api-base.
import { converterPrazo } from '../FrontEnd/src/lib/simuladorRendaFixa'
import { aliquotaIR, aliquotaIOF, diasDeMeses, pctCdiTributadoEquivalente, mesesParaAnosMeses, diasParaAnosMeses } from '../FrontEnd/src/lib/irRendaFixa'
import { feriadosDoAno, ehDiaUtil } from '../FrontEnd/src/lib/calendarioBR'
import { atualizarValor, agruparPorAno, mediaMensalUltimos12, competenciaDe, proximaCompetencia, competenciaAnterior } from '../FrontEnd/src/lib/atualizacaoMonetaria'
import {
  PRODUTOS_PADRAO, calcularProduto, compararProdutos, fatorAcumulado, rendimentoDiario,
  type Premissas, type ProdutoSim, type EntradaSimulacao,
} from '../FrontEnd/src/lib/simuladorRendaFixa'

const prem: Premissas = { cdiAA: 14.65, selicAA: 14.75, ipcaAA: 4.5, trAA: 0 }
const prod = (id: string): ProdutoSim => PRODUTOS_PADRAO.find((p) => p.id === id)!
const unico = (valor: number, meses: number): EntradaSimulacao =>
  ({ valorInicial: valor, aporteMensal: 0, meses, aporteNoInicio: true })

describe('IR/IOF', () => {
  it('CA-SIM01 — faixas da tabela regressiva nas bordas', () => {
    expect(aliquotaIR(180)).toBe(0.225)
    expect(aliquotaIR(181)).toBe(0.20)
    expect(aliquotaIR(360)).toBe(0.20)
    expect(aliquotaIR(361)).toBe(0.175)
    expect(aliquotaIR(720)).toBe(0.175)
    expect(aliquotaIR(721)).toBe(0.15)
  })

  it('CA-SIM02 — meses → dias corridos e IOF zera a partir de 30 dias', () => {
    expect(diasDeMeses(6)).toBe(183)    // > 180 → 20%
    expect(diasDeMeses(12)).toBe(365)   // > 360 → 17,5%
    expect(diasDeMeses(24)).toBe(730)   // > 720 → 15%
    expect(aliquotaIOF(1)).toBe(0.96)
    expect(aliquotaIOF(29)).toBe(0.03)
    expect(aliquotaIOF(30)).toBe(0)
  })

  it('CA-SIM03 — taxa equivalente: LCI 90% do CDI ≈ CDB 105,9% do CDI (>720 dias)', () => {
    expect(pctCdiTributadoEquivalente(90, 730)).toBeCloseTo(105.88, 2)   // 90 / 0,85
    expect(pctCdiTributadoEquivalente(90, 100)).toBeCloseTo(116.13, 2)   // 90 / 0,775
  })
})

describe('Cálculo do produto', () => {
  it('CA-SIM04 — CDB 100% CDI, aporte único, 12 meses: fórmula fechada e IR de 17,5%', () => {
    const r = calcularProduto(prod('CDB'), unico(10000, 12), prem)
    const esperadoBruto = 10000 * Math.pow(1.1465, 252 / 252)   // 12 meses = 252 d.u. = 1 ano
    expect(r.saldoBruto).toBeCloseTo(esperadoBruto, 4)
    expect(r.ir).toBeCloseTo((esperadoBruto - 10000) * 0.175, 4)
    expect(r.saldoLiquido).toBeCloseTo(esperadoBruto - r.ir, 6)
    expect(r.investido).toBe(10000)
  })

  it('CA-SIM05 — isentos não pagam IR; LCI 90% rende menos bruto que CDB 100%', () => {
    const lci = calcularProduto(prod('LCI'), unico(10000, 12), prem)
    const cdb = calcularProduto(prod('CDB'), unico(10000, 12), prem)
    expect(lci.ir).toBe(0)
    expect(lci.saldoBruto).toBeLessThan(cdb.saldoBruto)
    expect(lci.saldoLiquido).toBeGreaterThan(cdb.saldoLiquido)   // 90% isento > 100% a 17,5%
  })

  it('CA-SIM06 — prefixado e IPCA+ seguem a fórmula composta anual', () => {
    expect(fatorAcumulado(prod('TESOURO_PRE'), 24, { ...prem })).toBeCloseTo(Math.pow(1.13, 2), 8)
    const ipca = fatorAcumulado({ ...prod('TESOURO_IPCA'), custodiaAA: 0 }, 12, prem)
    expect(ipca).toBeCloseTo(1.045 * 1.07, 8)
  })

  it('CA-SIM07 — poupança: 0,5% a.m. com Selic > 8,5% e 70% da Selic abaixo disso', () => {
    expect(fatorAcumulado(prod('POUPANCA'), 12, prem)).toBeCloseTo(Math.pow(1.005, 12), 8)
    const baixa = { ...prem, selicAA: 8 }
    expect(fatorAcumulado(prod('POUPANCA'), 12, baixa)).toBeCloseTo(Math.pow(1 + 0.7 * 0.08 / 12, 12), 8)
    expect(calcularProduto(prod('POUPANCA'), unico(1000, 12), prem).ir).toBe(0)
  })

  it('CA-SIM08 — aportes periódicos: IR por aporte (aportes novos pagam alíquota maior)', () => {
    const ent: EntradaSimulacao = { valorInicial: 0, aporteMensal: 1000, meses: 24, aporteNoInicio: true }
    const r = calcularProduto(prod('CDB'), ent, prem)
    expect(r.investido).toBe(24000)
    // alíquota média fica entre 15% e 22,5% e acima de 15% (aportes recentes pagam mais)
    expect(r.aliquotaMediaIR).toBeGreaterThan(0.15)
    expect(r.aliquotaMediaIR).toBeLessThan(0.225)
    // conferência independente aporte a aporte
    let ir = 0
    for (let m = 0; m < 24; m++) {
      const k = 24 - m
      const g = 1000 * (fatorAcumulado(prod('CDB'), k, prem) - 1)
      ir += g * aliquotaIR(diasDeMeses(k))
    }
    expect(r.ir).toBeCloseTo(ir, 6)
  })

  it('CA-SIM09 — aporte no fim do mês rende menos que no início; último não rende', () => {
    const ini = calcularProduto(prod('CDB'), { valorInicial: 0, aporteMensal: 500, meses: 12, aporteNoInicio: true }, prem)
    const fim = calcularProduto(prod('CDB'), { valorInicial: 0, aporteMensal: 500, meses: 12, aporteNoInicio: false }, prem)
    expect(fim.saldoBruto).toBeLessThan(ini.saldoBruto)
    expect(fim.investido).toBe(6000)
  })

  it('CA-SIM10 — evolução: mês 0 = investido; cresce; último ponto = resultado final', () => {
    const r = calcularProduto(prod('CDB'), unico(5000, 18), prem)
    expect(r.evolucao).toHaveLength(19)
    expect(r.evolucao[0].bruto).toBe(5000)
    expect(r.evolucao[18].liquido).toBeCloseTo(r.saldoLiquido, 8)
    for (let i = 1; i < r.evolucao.length; i++) expect(r.evolucao[i].bruto).toBeGreaterThan(r.evolucao[i - 1].bruto)
  })

  it('CA-SIM11 — comparativo ordena por líquido e calcula diferença vs escolhido', () => {
    const linhas = compararProdutos(PRODUTOS_PADRAO, unico(10000, 12), prem, 'CDB')
    for (let i = 1; i < linhas.length; i++) expect(linhas[i - 1].saldoLiquido).toBeGreaterThanOrEqual(linhas[i].saldoLiquido)
    const escolhido = linhas.find((l) => l.escolhido)!
    expect(escolhido.produto.id).toBe('CDB')
    expect(escolhido.difLiquidoVsEscolhido).toBe(0)
    expect(linhas.find((l) => l.produto.id === 'POUPANCA')!.difLiquidoVsEscolhido).toBeLessThan(0)
  })

  it('CA-SIM12 — entrada zerada não gera NaN', () => {
    const r = calcularProduto(prod('CDB'), unico(0, 12), prem)
    expect(r.saldoLiquido).toBe(0)
    expect(r.ganhoLiquidoPct).toBe(0)
    expect(r.aliquotaMediaIR).toBe(0)
  })
})

// ── Conferência com simuladores externos (coletados em 30/11/2026, R$ 10.000 aporte único) ──
// Premissas dos sites: CDI 13,65% a.a., Selic 13,65%, poupança 0,5% a.m. Fontes:
//  • CalculaCentro (simulador de CDB): https://calculacentro.com/calculadora/simulador-cdb
//  • ValorFinal (comparador de renda fixa): https://valorfinal.com.br/calculadora-comparador-renda-fixa
describe('Referências externas', () => {
  const premSites: Premissas = { cdiAA: 13.65, selicAA: 13.65, selicOverAA: 13.65, ipcaAA: 4.5, trAA: 0 }
  const liq = (p: ProdutoSim, meses: number) => calcularProduto(p, unico(10000, meses), premSites).saldoLiquido

  it('CA-SIM13 — CDB 100% do CDI bate com o CalculaCentro (±R$ 0,02) de 3 a 60 meses', () => {
    const ref: [number, number][] = [[3, 10251.92], [6, 10528.54], [12, 11126.12], [24, 12478.87], [36, 13977.49], [60, 17616.33]]
    for (const [meses, esperado] of ref) expect(Math.abs(liq(prod('CDB'), meses) - esperado)).toBeLessThanOrEqual(0.02)
  })

  it('CA-SIM14 — LCI 90% do CDI, CDB 100% e poupança batem com o ValorFinal (±R$ 0,02) de 6 a 60 meses', () => {
    const ref: { m: number; lci: number; cdb: number; poup: number }[] = [
      { m: 6,  lci: 10592.71, cdb: 10528.54, poup: 10303.78 },
      { m: 12, lci: 11220.54, cdb: 11126.12, poup: 10616.78 },
      { m: 24, lci: 12590.05, cdb: 12478.87, poup: 11271.60 },
      { m: 36, lci: 14126.72, cdb: 13977.49, poup: 11966.81 },
      { m: 60, lci: 17785.61, cdb: 17616.33, poup: 13488.50 },
    ]
    for (const r of ref) {
      expect(Math.abs(liq(prod('LCI'), r.m) - r.lci)).toBeLessThanOrEqual(0.02)
      expect(Math.abs(liq(prod('CDB'), r.m) - r.cdb)).toBeLessThanOrEqual(0.02)
      expect(Math.abs(liq(prod('POUPANCA'), r.m) - r.poup)).toBeLessThanOrEqual(0.02)
    }
  })

  it('CA-SIM15 — Tesouro Selic (custódia só acima de R$ 10 mil) fica a ≤ R$ 1 do ValorFinal', () => {
    const ref: [number, number][] = [[6, 10528.21], [12, 11124.78], [24, 12473.29], [36, 13964.35], [60, 17576.27]]
    for (const [meses, esperado] of ref) expect(Math.abs(liq(prod('TESOURO_SELIC'), meses) - esperado)).toBeLessThanOrEqual(1)
  })

  it('CA-SIM16 — Tesouro Selic com saldo ≤ R$ 10 mil não paga custódia; Prefixado paga sobre tudo', () => {
    const selic = calcularProduto(prod('TESOURO_SELIC'), unico(5000, 3), premSites)
    expect(selic.custodia).toBe(0)
    const pre = calcularProduto(prod('TESOURO_PRE'), unico(5000, 12), premSites)
    expect(pre.custodia).toBeGreaterThan(0)
  })

  it('CA-SIM17 — convenção de "% do CDI": fator diário × percentual (mesma do ValorFinal), não taxa anual × percentual', () => {
    // CalculaCentro usaria 13,65% × 1,1 = 15,015% a.a. (bruto R$ 1.501,50 em 12 meses); a convenção de mercado dá mais.
    const r = calcularProduto(prod('CDB'), { ...unico(10000, 12) }, premSites)
    const cdb110 = calcularProduto({ ...prod('CDB'), taxa: 110 }, unico(10000, 12), premSites)
    expect(r.rendimentoBruto).toBeCloseTo(1365, 2)
    expect(cdb110.rendimentoBruto).toBeGreaterThan(1501.5)
    expect(cdb110.rendimentoBruto).toBeLessThan(1520)
  })
})

describe('Cenário futuro (Selic e IPCA variando por ano)', () => {
  it('CA-SIM18 — Selic cai no ano 2: CDI acompanha (spread mantido) e o rendimento é o produto dos dois anos', () => {
    const cen: Premissas = { ...prem, cenario: { selicAA: [prem.selicAA, 10.75] } }   // CDI: 14,65 → 10,65
    const r = calcularProduto(prod('CDB'), unico(10000, 24), cen)
    expect(r.saldoBruto).toBeCloseTo(10000 * 1.1465 * 1.1065, 4)
    const constante = calcularProduto(prod('CDB'), unico(10000, 24), prem)
    expect(r.saldoLiquido).toBeLessThan(constante.saldoLiquido)
  })

  it('CA-SIM19 — cenário igual às premissas atuais reproduz o cálculo constante; lista curta estende o último valor', () => {
    const base = calcularProduto(prod('CDB'), unico(10000, 36), prem)
    const igual = calcularProduto(prod('CDB'), unico(10000, 36), { ...prem, cenario: { selicAA: [prem.selicAA], ipcaAA: [prem.ipcaAA] } })
    expect(igual.saldoLiquido).toBeCloseTo(base.saldoLiquido, 6)
    const estendido = calcularProduto(prod('CDB'), unico(10000, 36), { ...prem, cenario: { selicAA: [prem.selicAA, 10.75] } })
    const explicito = calcularProduto(prod('CDB'), unico(10000, 36), { ...prem, cenario: { selicAA: [prem.selicAA, 10.75, 10.75] } })
    expect(estendido.saldoLiquido).toBeCloseTo(explicito.saldoLiquido, 6)
  })

  it('CA-SIM20 — IPCA futuro afeta só os produtos indexados à inflação; prefixado e CDB não mudam', () => {
    const cen: Premissas = { ...prem, cenario: { ipcaAA: [4.5, 8] } }
    const tIpca = { ...prod('TESOURO_IPCA'), custodiaAA: 0 }
    expect(fatorAcumulado(tIpca, 24, cen)).toBeCloseTo((1.045 * 1.07) * (1.08 * 1.07), 8)
    expect(calcularProduto(prod('TESOURO_PRE'), unico(10000, 24), cen).saldoLiquido)
      .toBeCloseTo(calcularProduto(prod('TESOURO_PRE'), unico(10000, 24), prem).saldoLiquido, 6)
    expect(calcularProduto(prod('CDB'), unico(10000, 24), cen).saldoLiquido)
      .toBeCloseTo(calcularProduto(prod('CDB'), unico(10000, 24), prem).saldoLiquido, 6)
  })

  it('CA-SIM21 — poupança muda de regime quando a Selic cai abaixo de 8,5% no cenário', () => {
    const cen: Premissas = { ...prem, cenario: { selicAA: [prem.selicAA, 8] } }
    expect(fatorAcumulado(prod('POUPANCA'), 24, cen)).toBeCloseTo(Math.pow(1.005, 12) * Math.pow(1 + 0.7 * 0.08 / 12, 12), 8)
  })

  it('CA-SIM22 — aportes periódicos com cenário: aporte novo só pega os anos que restam', () => {
    const cen: Premissas = { ...prem, cenario: { selicAA: [prem.selicAA, 10.75] } }
    const ent: EntradaSimulacao = { valorInicial: 0, aporteMensal: 1000, meses: 24, aporteNoInicio: true }
    const r = calcularProduto(prod('CDB'), ent, cen)
    let esperado = 0
    for (let m = 0; m < 24; m++) {
      let f = 1
      for (let t = m; t < 24; t++) {
        const cdi = t < 12 ? 14.65 : 10.65
        f *= Math.pow(1 + (Math.pow(1 + cdi / 100, 1 / 252) - 1), 21)
      }
      esperado += 1000 * f
    }
    expect(r.saldoBruto).toBeCloseTo(esperado, 4)
  })
})

describe('Prazo em dias (como nos internet bankings)', () => {
  const emDias = (dias: number): EntradaSimulacao => ({ valorInicial: 10000, aporteMensal: 0, meses: dias * 12 / 365, aporteNoInicio: true })

  it('CA-SIM23 — 720 dias cai na faixa de 17,5% (≤ 720) e 730/1080 dias na de 15%', () => {
    const r720 = calcularProduto(prod('CDB'), emDias(720), prem)
    expect(r720.ir / r720.rendimentoBruto).toBeCloseTo(0.175, 6)
    expect(r720.saldoBruto).toBeCloseTo(10000 * Math.pow(1.1465, 720 / 365), 4)   // 21 d.u./mês ⇒ 252 d.u./ano × (dias/365)
    expect(calcularProduto(prod('CDB'), emDias(730), prem).aliquotaMediaIR).toBeCloseTo(0.15, 6)
    expect(calcularProduto(prod('CDB'), emDias(1080), prem).aliquotaMediaIR).toBeCloseTo(0.15, 6)
    expect(calcularProduto(prod('CDB'), emDias(180), prem).aliquotaMediaIR).toBeCloseTo(0.225, 6)
  })

  it('CA-SIM24 — prazo fracionário gera evolução até o último ponto e igual ao resultado final', () => {
    const r = calcularProduto(prod('CDB'), emDias(720), prem)
    const ultimo = r.evolucao[r.evolucao.length - 1]
    expect(ultimo.mes).toBeCloseTo(720 * 12 / 365, 8)
    expect(ultimo.liquido).toBeCloseTo(r.saldoLiquido, 8)
    // prazo em dias inteiros de meses reproduz o cálculo em meses
    const m24 = calcularProduto(prod('CDB'), unico(10000, 24), prem)
    const d730 = calcularProduto(prod('CDB'), emDias(730), prem)
    expect(d730.saldoLiquido).toBeCloseTo(m24.saldoLiquido, 4)
  })

  it('CA-SIM25 — período por extenso: dias no ano comercial (360) e meses em anos e meses', () => {
    expect(diasParaAnosMeses(720)).toBe('2 anos')
    expect(diasParaAnosMeses(1080)).toBe('3 anos')
    expect(diasParaAnosMeses(540)).toBe('1 ano e 6 meses')
    expect(diasParaAnosMeses(365)).toBe('1 ano e 5 dias')
    expect(diasParaAnosMeses(45)).toBe('1 mês e 15 dias')
    expect(mesesParaAnosMeses(30)).toBe('2 anos e 6 meses')
    expect(mesesParaAnosMeses(12)).toBe('1 ano')
    expect(mesesParaAnosMeses(1)).toBe('1 mês')
    expect(mesesParaAnosMeses(25)).toBe('2 anos e 1 mês')
  })
})

describe('Rendimento dia a dia (30 dias) e IOF', () => {
  // 2026-11-30 é segunda-feira (getDay = 1)
  const dia = (id: string, comIOF = true, valor = 10000) => rendimentoDiario(prod(id), valor, prem, { inicioDiaSemana: 1, comIOF })

  it('CA-SIM26 — CDB: 31 pontos (dia 0..30), fim de semana não rende e o bruto bate com os dias úteis', () => {
    const r = dia('CDB')
    expect(r).toHaveLength(31)
    expect(r[0].rendimentoBruto).toBe(0)
    // saldo ao fim do dia: sexta (dia 4) já rende; sábado e domingo (dias 5 e 6) repetem sexta; segunda (dia 7) volta a render
    expect(r[4].diasUteis).toBe(4)
    expect(r[5].diasUteis).toBe(4)
    expect(r[6].diasUteis).toBe(4)
    expect(r[7].diasUteis).toBe(5)
    expect(r[6].rendimentoBruto).toBeCloseTo(r[4].rendimentoBruto, 8)
    expect(r[7].rendimentoBruto).toBeGreaterThan(r[6].rendimentoBruto)
    const d = Math.pow(1.1465, 1 / 252) - 1
    expect(r[30].bruto).toBeCloseTo(10000 * Math.pow(1 + d, r[30].diasUteis), 6)
  })

  it('CA-SIM27 — IOF do CDB: tabela regressiva sobre o rendimento, zera no dia 30; IR sobre o que sobra', () => {
    const r = dia('CDB')
    expect(r[1].aliquotaIOF).toBe(0.96)
    expect(r[10].iof).toBeCloseTo(r[10].rendimentoBruto * 0.66, 8)
    expect(r[29].aliquotaIOF).toBe(0.03)
    expect(r[30].iof).toBe(0)
    expect(r[10].ir).toBeCloseTo((r[10].rendimentoBruto - r[10].iof) * 0.225, 8)
    expect(r[10].liquido).toBeCloseTo(10000 + r[10].rendimentoBruto - r[10].iof - r[10].ir, 8)
    // sem o IOF o líquido é maior; no dia 30 são iguais
    const sem = dia('CDB', false)
    expect(sem[10].iof).toBe(0)
    expect(sem[10].liquido).toBeGreaterThan(r[10].liquido)
    expect(sem[30].liquido).toBeCloseTo(r[30].liquido, 8)
  })

  it('CA-SIM28 — isentos (LCI/LCA/poupança) e produtos sem resgate antecipado não pagam IOF', () => {
    for (const id of ['LCI', 'LCA', 'CRI_CRA', 'DEBENTURE_INC', 'POUPANCA']) {
      const r = dia(id)
      expect(Math.max(...r.map((p) => p.iof))).toBe(0)
      expect(Math.max(...r.map((p) => p.ir))).toBe(0)
    }
    expect(prod('CDB').resgateAntecipado).toBe(true)
    expect(prod('TESOURO_SELIC').resgateAntecipado).toBe(true)
    expect(prod('LCI').resgateAntecipado).toBe(false)
    expect(dia('TESOURO_SELIC')[5].iof).toBeGreaterThan(0)
  })

  it('CA-SIM29 — poupança só credita no aniversário (dia 30)', () => {
    const r = dia('POUPANCA')
    expect(r[29].rendimentoBruto).toBe(0)
    expect(r[30].rendimentoBruto).toBeCloseTo(10000 * 0.005, 8)
  })

  it('CA-SIM30 — no dia 30 o rendimento bate com 1 mês do cálculo mensal (CDB, 21 d.u.)', () => {
    const r = dia('CDB')
    const mensal = calcularProduto(prod('CDB'), unico(10000, 1), prem)
    // 30 dias corridos a partir de uma segunda têm 22 d.u. (calendário real) vs. 21 do modelo mensal
    expect(r[30].diasUteis).toBe(22)
    expect(Math.abs(r[30].rendimentoBruto - mensal.rendimentoBruto)).toBeLessThan(10000 * 0.0015)
  })

  it('CA-SIM31 — feriados nacionais (fixos e móveis) e Natal dentro dos 30 dias não rendem', () => {
    const f26 = feriadosDoAno(2026)
    expect(f26.get('2026-04-03')).toBe('Sexta-feira Santa')
    expect(f26.get('2026-02-17')).toBe('Carnaval')
    expect(f26.get('2026-06-04')).toBe('Corpus Christi')
    expect(f26.get('2026-11-20')).toBe('Consciência Negra')
    expect(ehDiaUtil(new Date(2026, 11, 25))).toBe(false)
    expect(ehDiaUtil(new Date(2026, 11, 24))).toBe(true)
    // aplicação em 30/11/2026 (segunda): 22 dias úteis sem feriado; com o Natal (25/12, sexta) são 21
    const r = rendimentoDiario(prod('CDB'), 10000, prem, { inicio: new Date(2026, 10, 30) })
    expect(r[25].feriado).toBe('Natal')
    expect(r[25].util).toBe(false)
    expect(r[25].rendimentoBruto).toBeCloseTo(r[24].rendimentoBruto, 8)
    expect(r[30].diasUteis).toBe(21)
  })
})

describe('Atualização monetária pelo IPCA', () => {
  const ipca2020 = Array.from({ length: 12 }, (_, i) => ({ competencia: `2020-${String(i + 1).padStart(2, '0')}`, valor: 1 }))
  // IPCA mensal real (BCB/SGS 433), dez/2020 a out/2026
  const REAL: [string, number][] = [["2020-12",1.35],["2021-01",0.25],["2021-02",0.86],["2021-03",0.93],["2021-04",0.31],["2021-05",0.83],["2021-06",0.53],["2021-07",0.96],["2021-08",0.87],["2021-09",1.16],["2021-10",1.25],["2021-11",0.95],["2021-12",0.73],["2022-01",0.54],["2022-02",1.01],["2022-03",1.62],["2022-04",1.06],["2022-05",0.47],["2022-06",0.67],["2022-07",-0.68],["2022-08",-0.36],["2022-09",-0.29],["2022-10",0.59],["2022-11",0.41],["2022-12",0.62],["2023-01",0.53],["2023-02",0.84],["2023-03",0.71],["2023-04",0.61],["2023-05",0.23],["2023-06",-0.08],["2023-07",0.12],["2023-08",0.23],["2023-09",0.26],["2023-10",0.24],["2023-11",0.28],["2023-12",0.56],["2024-01",0.42],["2024-02",0.83],["2024-03",0.16],["2024-04",0.38],["2024-05",0.46],["2024-06",0.21],["2024-07",0.38],["2024-08",-0.02],["2024-09",0.44],["2024-10",0.56],["2024-11",0.39],["2024-12",0.52],["2025-01",0.16],["2025-02",1.31],["2025-03",0.56],["2025-04",0.43],["2025-05",0.26],["2025-06",0.24],["2025-07",0.26],["2025-08",-0.11],["2025-09",0.48],["2025-10",0.09],["2025-11",0.18],["2025-12",0.33],["2026-01",0.33],["2026-02",0.7],["2026-03",0.88],["2026-04",0.67],["2026-05",0.58],["2026-06",0.16],["2026-07",0.07],["2026-08",-0.32],["2026-09",0.82],["2026-10",0.14]]
  const real = REAL.map(([competencia, valor]) => ({ competencia, valor }))

  it('CA-SIM32 — mês inicial e final são inclusivos: jan→dez acumula 12 meses', () => {
    const r = atualizarValor(ipca2020, 1000, '2020-01', '2020-12')
    expect(r.linhas).toHaveLength(12)
    expect(r.fator).toBeCloseTo(Math.pow(1.01, 12), 10)
    expect(r.valorAtualizado).toBeCloseTo(1000 * Math.pow(1.01, 12), 6)
    expect(r.linhas[0].competencia).toBe('2020-01')
    expect(r.linhas[11].valor).toBeCloseTo(r.valorAtualizado, 8)
    expect(r.parcial).toBe(false)
  })

  it('CA-SIM33 — referência externa: 12/2020 a 10/2026 = 40,4639% (Calculadora do Cidadão/BCB, R$ 1.404,64)', () => {
    const r = atualizarValor(real, 1000, '2020-12', '2026-10')
    expect(r.linhas).toHaveLength(71)
    expect(r.fator).toBeCloseTo(1.404639, 5)
    expect(r.valorAtualizado).toBeCloseTo(1404.64, 1)
    expect(competenciaDe('2020-03-05')).toBe('2020-03')
  })

  it('CA-SIM34 — período invertido, sem série e antes do histórico devolvem erro', () => {
    expect(atualizarValor(ipca2020, 100, '2020-06', '2020-01').erro).toBe('PERIODO_INVERTIDO')
    expect(atualizarValor([], 100, '2020-01', '2020-06').erro).toBe('SEM_SERIE')
    expect(atualizarValor(ipca2020, 100, '2019-12', '2020-06').erro).toBe('ANTES_DA_SERIE')
    expect(atualizarValor(ipca2020, 100, '2020-01', '2020-06').erro).toBeUndefined()
  })

  it('CA-SIM35 — meses além do último IPCA: sem projeção o cálculo é parcial; com projeção estima a média', () => {
    const sem = atualizarValor(ipca2020, 1000, '2020-06', '2021-03')
    expect(sem.parcial).toBe(true)
    expect(sem.ate).toBe('2020-12')
    expect(sem.mesesProjetados).toBe(0)
    const media = mediaMensalUltimos12(ipca2020)!
    expect(media).toBeCloseTo(1, 10)
    const com = atualizarValor(ipca2020, 1000, '2020-06', '2021-03', { projecaoMensalPct: media })
    expect(com.parcial).toBe(false)
    expect(com.mesesProjetados).toBe(3)
    expect(com.linhas.filter((l) => l.projetado).map((l) => l.competencia)).toEqual(['2021-01', '2021-02', '2021-03'])
    expect(com.fator).toBeCloseTo(Math.pow(1.01, 10), 10)
    expect(mediaMensalUltimos12(ipca2020.slice(0, 6))).toBeNull()
  })

  it('CA-SIM36 — virada de ano e acumulado por linha', () => {
    const serie = [{ competencia: '2020-12', valor: 2 }, { competencia: '2021-01', valor: 3 }]
    const r = atualizarValor(serie, 100, '2020-12', '2021-01')
    expect(r.linhas.map((l) => l.competencia)).toEqual(['2020-12', '2021-01'])
    expect(r.linhas[0].acumuladoPct).toBeCloseTo(2, 10)
    expect(r.valorAtualizado).toBeCloseTo(100 * 1.02 * 1.03, 8)
    expect(proximaCompetencia('2020-12')).toBe('2021-01')
    expect(competenciaAnterior('2021-01')).toBe('2020-12')
  })

  it('CA-SIM37 — agrupamento por ano: IPCA do ano composto, acumulado e valor ao fim de cada ano', () => {
    const r = atualizarValor(real, 1000, '2020-12', '2022-03')
    const g = agruparPorAno(r.linhas)
    expect(g.map((x) => x.ano)).toEqual(['2020', '2021', '2022'])
    expect(g.map((x) => x.linhas.length)).toEqual([1, 12, 3])
    expect(g[0].ipcaAnoPct).toBeCloseTo(1.35, 8)
    // IPCA de 2021 (jan–dez) divulgado: 10,06%
    expect(g[1].ipcaAnoPct).toBeCloseTo(10.06, 1)
    expect(g[2].valor).toBeCloseTo(r.valorAtualizado, 8)
    expect(g[2].acumuladoPct).toBeCloseTo(r.inflacaoAcumuladaPct, 8)
  })
})

describe('Conversão do prazo ao trocar a unidade', () => {
  it('CA-SIM-PRAZO — converte entre dias, meses e anos', () => {
    expect(converterPrazo(2, 'M', 'D')).toBe(60)
    expect(converterPrazo(60, 'D', 'M')).toBe(2)
    expect(converterPrazo(2, 'A', 'D')).toBe(730)
    expect(converterPrazo(730, 'D', 'A')).toBe(2)
    expect(converterPrazo(18, 'M', 'A')).toBe(2)
    expect(converterPrazo(1080, 'D', 'A')).toBe(3)
    expect(converterPrazo(3, 'A', 'M')).toBe(36)
    expect(converterPrazo(0, 'M', 'D')).toBe(0)
  })
})
