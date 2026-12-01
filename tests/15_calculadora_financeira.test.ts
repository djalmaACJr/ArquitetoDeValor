// Calculadora financeira (PV/PMT/FV/n/i) — lib pura; roda no job api-base.
import { resolverFinanceira, residuo, evolucaoFinanceira, type EntradaFinanceira } from '../FrontEnd/src/lib/calculadoraFinanceira'

const base = (o: Partial<EntradaFinanceira> = {}): EntradaFinanceira => ({ pv: 0, pmt: 0, fv: 0, n: 12, taxaPct: 1, inicio: false, ...o })

describe('Calculadora financeira', () => {
  it('CA-FIN01 — FV de um aporte único (juros compostos)', () => {
    const r = resolverFinanceira('FV', base({ pv: -1000, n: 12, taxaPct: 1 }))
    expect(r.valor).toBeCloseTo(1000 * Math.pow(1.01, 12), 6)
  })

  it('CA-FIN02 — FV de aportes mensais: fim e início do período', () => {
    const fim = resolverFinanceira('FV', base({ pmt: -100, n: 12, taxaPct: 1 })).valor
    const ini = resolverFinanceira('FV', base({ pmt: -100, n: 12, taxaPct: 1, inicio: true })).valor
    expect(fim).toBeCloseTo(1268.25, 2)
    expect(ini).toBeCloseTo(fim * 1.01, 6)
  })

  it('CA-FIN03 — PV das parcelas (valor presente)', () => {
    const r = resolverFinanceira('PV', base({ pmt: -500, n: 24, taxaPct: 2 }))
    expect(r.valor).toBeCloseTo(9456.96, 2)   // 500 × (1 − 1,02^-24) / 0,02
  })

  it('CA-FIN04 — PMT (Price): parcela de um financiamento', () => {
    const r = resolverFinanceira('PMT', base({ pv: 10000, n: 12, taxaPct: 2 }))
    expect(r.valor).toBeCloseTo(-945.60, 2)
  })

  it('CA-FIN05 — n: tempo para dobrar a 1% por período ≈ 69,66', () => {
    const r = resolverFinanceira('N', base({ pv: -1000, fv: 2000, n: 0, taxaPct: 1 }))
    expect(r.valor).toBeCloseTo(69.66, 2)
  })

  it('CA-FIN06 — taxa i: 10000 financiados em 12 parcelas de 945,60 dá 2% por período', () => {
    const r = resolverFinanceira('I', base({ pv: 10000, pmt: -945.60, n: 12 }))
    expect(r.valor).toBeCloseTo(2, 2)
  })

  it('CA-FIN07 — taxa i: aporte único que dobra em 12 períodos', () => {
    const r = resolverFinanceira('I', base({ pv: -1000, fv: 2000, n: 12 }))
    expect(r.valor).toBeCloseTo((Math.pow(2, 1 / 12) - 1) * 100, 4)
  })

  it('CA-FIN08 — taxa 0%: tudo é soma simples', () => {
    expect(resolverFinanceira('FV', base({ pv: -1000, pmt: -100, n: 10, taxaPct: 0 })).valor).toBeCloseTo(2000, 6)
    expect(resolverFinanceira('PMT', base({ pv: 1200, n: 12, taxaPct: 0 })).valor).toBeCloseTo(-100, 6)
    expect(resolverFinanceira('N', base({ pv: 1200, pmt: -100, taxaPct: 0 })).valor).toBeCloseTo(12, 6)
  })

  it('CA-FIN09 — cada resultado fecha a equação (resíduo ≈ 0), início e fim do período', () => {
    for (const inicio of [false, true]) {
      const e = base({ pv: -2000, pmt: -150, n: 36, taxaPct: 0.8, inicio })
      const fv = resolverFinanceira('FV', e).valor
      const completa = { ...e, fv }
      for (const inc of ['FV', 'PV', 'PMT', 'N', 'I'] as const) {
        const r = resolverFinanceira(inc, completa)
        expect(r.erro).toBeUndefined()
        expect(Math.abs(residuo(r.entrada))).toBeLessThan(1e-6)
      }
    }
  })

  it('CA-FIN10 — sem solução / dados inválidos', () => {
    expect(resolverFinanceira('N', base({ pv: 1000, fv: 2000, taxaPct: 1 })).erro).toBe('SEM_SOLUCAO')
    expect(resolverFinanceira('I', base({ pv: 1000, fv: 2000, n: 12 })).erro).toBe('SEM_SOLUCAO')
    expect(resolverFinanceira('FV', base({ taxaPct: -100 })).erro).toBe('DADOS_INVALIDOS')
  })

  it('CA-FIN11 — evolução: financiamento quita no último período (saldo ≈ 0)', () => {
    const pmt = resolverFinanceira('PMT', base({ pv: 10000, n: 12, taxaPct: 2 })).valor
    const linhas = evolucaoFinanceira(base({ pv: 10000, pmt, n: 12, taxaPct: 2 }))
    expect(linhas).toHaveLength(12)
    expect(linhas[11].saldo).toBeCloseTo(0, 6)
    expect(linhas[0].juros).toBeCloseTo(200, 6)
  })
})
