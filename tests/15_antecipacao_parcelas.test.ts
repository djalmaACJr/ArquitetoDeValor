// Antecipação de parcelas — lib pura; roda no job api-base.
import { antecipar, type EntradaAntecipacao } from '../FrontEnd/src/lib/antecipacaoParcelas'
import { resolverFinanceira } from '../FrontEnd/src/lib/calculadoraFinanceira'

const ent = (o: Partial<EntradaAntecipacao> = {}): EntradaAntecipacao => ({
  parcela: 100, restantes: 12, taxaMensalPct: 2, quantidade: 1, quais: 'ULTIMAS',
  mesesAteProxima: 1, rendimentoAA: 0, irPct: 0, ...o,
})

describe('Antecipação de parcelas', () => {
  it('CA-ANT01 — antecipar a última parcela tira os juros dos 12 meses', () => {
    const r = antecipar(ent())
    expect(r.totalFace).toBe(100)
    expect(r.totalPagoHoje).toBeCloseTo(100 / Math.pow(1.02, 12), 6)   // 78,85
    expect(r.economia).toBeCloseTo(21.15, 2)
    expect(r.linhas[0].numero).toBe(12)
    expect(r.saldoRestanteAposAntecipar).toBe(1100)
  })

  it('CA-ANT02 — quitar tudo = valor presente das parcelas à taxa do contrato', () => {
    const r = antecipar(ent({ quantidade: 12, quais: 'PROXIMAS' }))
    const pv = resolverFinanceira('PV', { pv: 0, pmt: -100, fv: 0, n: 12, taxaPct: 2, inicio: false }).valor
    expect(r.totalPagoHoje).toBeCloseTo(pv, 6)
    expect(r.economia).toBeCloseTo(1200 - pv, 6)
    expect(r.saldoRestanteAposAntecipar).toBe(0)
  })

  it('CA-ANT03 — as últimas parcelas economizam mais que as próximas', () => {
    const ult = antecipar(ent({ quantidade: 3, quais: 'ULTIMAS' }))
    const prox = antecipar(ent({ quantidade: 3, quais: 'PROXIMAS' }))
    expect(ult.economia).toBeGreaterThan(prox.economia)
    expect(ult.linhas.map((l) => l.numero)).toEqual([10, 11, 12])
    expect(prox.linhas.map((l) => l.numero)).toEqual([1, 2, 3])
  })

  it('CA-ANT04 — juros zero: nada a economizar', () => {
    const r = antecipar(ent({ taxaMensalPct: 0, quantidade: 5 }))
    expect(r.economia).toBeCloseTo(0, 9)
  })

  it('CA-ANT05 — vence no vencimento: parcela com 0 mês de antecipação não tem desconto', () => {
    const r = antecipar(ent({ quantidade: 1, quais: 'PROXIMAS', mesesAteProxima: 0 }))
    expect(r.economia).toBeCloseTo(0, 9)
  })

  it('CA-ANT06 — compara com deixar aplicado: rendimento igual aos juros do contrato dá empate', () => {
    const rendAA = (Math.pow(1.02, 12) - 1) * 100
    const r = antecipar(ent({ quantidade: 6, rendimentoAA: rendAA, irPct: 0 }))
    expect(Math.abs(r.vantagemSobreAplicar!)).toBeLessThan(1e-6)
  })

  it('CA-ANT07 — rendimento menor que os juros: antecipar compensa; maior: não compensa', () => {
    const baixo = antecipar(ent({ quantidade: 6, rendimentoAA: 8 }))
    const alto = antecipar(ent({ quantidade: 6, rendimentoAA: 40 }))
    expect(baixo.compensaAntecipar).toBe(true)
    expect(alto.compensaAntecipar).toBe(false)
    expect(antecipar(ent()).vantagemSobreAplicar).toBeNull()
  })

  it('CA-ANT08 — entradas inválidas', () => {
    expect(antecipar(ent({ quantidade: 13 })).erro).toBe('DADOS_INVALIDOS')
    expect(antecipar(ent({ parcela: 0 })).erro).toBe('DADOS_INVALIDOS')
    expect(antecipar(ent({ taxaMensalPct: -1 })).erro).toBe('DADOS_INVALIDOS')
  })
})
