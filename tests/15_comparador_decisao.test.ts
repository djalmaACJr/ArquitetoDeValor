// Comparadores de decisão (à vista × parcelado, alugar × comprar) — lib pura; roda no job api-base.
import {
  compararParcelado, compararAluguelCompra, taxaLiquidaMensal,
  type EntradaParcelado, type EntradaAluguelCompra,
} from '../FrontEnd/src/lib/comparadorDecisao'

const parc = (o: Partial<EntradaParcelado> = {}): EntradaParcelado => ({
  precoVista: 1000, entrada: 0, parcelas: 10, valorParcela: 100, primeiraNoAto: false,
  rendimentoAA: 12, irPct: 0, ...o,
})

describe('À vista × parcelado', () => {
  it('CA-DEC01 — parcelado sem juros: rendimento positivo faz o parcelado vencer', () => {
    const r = compararParcelado(parc())
    expect(r.totalParcelado).toBe(1000)
    expect(r.jurosPagos).toBe(0)
    expect(r.vencedor).toBe('PARCELADO')
    expect(r.vantagemValorPresente).toBeGreaterThan(0)
    expect(r.saldoFinal).toBeGreaterThan(0)
    expect(r.taxaEmbutidaAM).toBeCloseTo(0, 6)
  })

  it('CA-DEC02 — rendimento zero e sem juros dá empate; saldo final = 0', () => {
    const r = compararParcelado(parc({ rendimentoAA: 0 }))
    expect(r.vencedor).toBe('EMPATE')
    expect(r.saldoFinal).toBeCloseTo(0, 6)
  })

  it('CA-DEC03 — com juros embutidos altos, o à vista vence', () => {
    const r = compararParcelado(parc({ parcelas: 10, valorParcela: 130 }))   // paga 1300 por 1000
    expect(r.jurosPagos).toBe(300)
    expect(r.vencedor).toBe('VISTA')
    expect(r.saldoFinal).toBeLessThan(0)
    expect(r.taxaEmbutidaAM!).toBeGreaterThan(3)
  })

  it('CA-DEC04 — o rendimento de equilíbrio empata as duas opções', () => {
    const base = parc({ valorParcela: 110 })
    const eq = compararParcelado(base).rendimentoEquilibrioAA!
    const r = compararParcelado({ ...base, rendimentoAA: eq })
    expect(Math.abs(r.vantagemValorPresente)).toBeLessThan(0.01)
    expect(Math.abs(r.saldoFinal)).toBeLessThan(0.05)
  })

  it('CA-DEC05 — IR reduz o ganho do parcelado e sobe o rendimento de equilíbrio', () => {
    const sem = compararParcelado(parc({ valorParcela: 105, irPct: 0 }))
    const com = compararParcelado(parc({ valorParcela: 105, irPct: 15 }))
    expect(com.vantagemValorPresente).toBeLessThan(sem.vantagemValorPresente)
    expect(com.rendimentoEquilibrioAA!).toBeGreaterThan(sem.rendimentoEquilibrioAA!)
    expect(taxaLiquidaMensal(12, 15)).toBeLessThan(taxaLiquidaMensal(12, 0))
  })

  it('CA-DEC06 — entrada e 1ª parcela no ato reduzem o dinheiro aplicado', () => {
    const r = compararParcelado(parc({ entrada: 200, parcelas: 8, valorParcela: 100 }))
    expect(r.valorAplicado).toBe(800)
    expect(r.totalParcelado).toBe(1000)
    const atoCom = compararParcelado(parc({ primeiraNoAto: true }))
    const atoSem = compararParcelado(parc({ primeiraNoAto: false }))
    expect(atoCom.vantagemValorPresente).toBeLessThan(atoSem.vantagemValorPresente)
    expect(atoCom.linhas[0].pagamento).toBe(100)
  })

  it('CA-DEC07 — entradas inválidas', () => {
    expect(compararParcelado(parc({ precoVista: 0 })).erro).toBe('DADOS_INVALIDOS')
    expect(compararParcelado(parc({ parcelas: 0 })).erro).toBe('DADOS_INVALIDOS')
    expect(compararParcelado(parc({ entrada: 2000 })).erro).toBe('DADOS_INVALIDOS')
  })
})

const imv = (o: Partial<EntradaAluguelCompra> = {}): EntradaAluguelCompra => ({
  valorImovel: 500000, aluguelMensal: 2500, anos: 10, valorizacaoAA: 6, reajusteAluguelAA: 5,
  custoCompraPct: 4, custoManterAA: 1, custoVendaPct: 6, rendimentoAA: 10, irPct: 15,
  financiar: false, entradaPct: 20, jurosFinAA: 11, prazoFinAnos: 30, sistema: 'PRICE', ...o,
})

describe('Alugar × comprar', () => {
  it('CA-DEC08 — compra à vista: desembolso inicial = valor + custos; linhas por ano', () => {
    const r = compararAluguelCompra(imv())
    expect(r.desembolsoInicialCompra).toBeCloseTo(520000, 2)
    expect(r.saldoDevedorFinal).toBe(0)
    expect(r.linhas).toHaveLength(10)
    expect(r.linhas[9].patrimonioAlugar).toBeCloseTo(r.patrimonioAlugar, 6)
    expect(r.rendaAluguelBrutaAA).toBeCloseTo(6, 6)
  })

  it('CA-DEC09 — valorização maior favorece comprar (diferença monotônica)', () => {
    const baixa = compararAluguelCompra(imv({ valorizacaoAA: 2 }))
    const alta = compararAluguelCompra(imv({ valorizacaoAA: 10 }))
    expect(alta.diferenca).toBeGreaterThan(baixa.diferenca)
  })

  it('CA-DEC10 — valorização de equilíbrio empata os patrimônios', () => {
    const base = imv()
    const eq = compararAluguelCompra(base).valorizacaoEquilibrioAA!
    expect(eq).not.toBeNull()
    const r = compararAluguelCompra({ ...base, valorizacaoAA: eq })
    expect(Math.abs(r.diferenca)).toBeLessThan(1)
  })

  it('CA-DEC11 — financiamento Price: 1ª parcela > 0 e dívida cai; SAC começa maior que Price', () => {
    const price = compararAluguelCompra(imv({ financiar: true }))
    const sac = compararAluguelCompra(imv({ financiar: true, sistema: 'SAC' }))
    expect(price.primeiraParcelaFin).toBeGreaterThan(0)
    expect(price.desembolsoInicialCompra).toBeCloseTo(100000 + 20000, 2)
    expect(price.saldoDevedorFinal).toBeLessThan(400000)
    expect(price.saldoDevedorFinal).toBeGreaterThan(0)
    expect(sac.primeiraParcelaFin).toBeGreaterThan(price.primeiraParcelaFin)
  })

  it('CA-DEC12 — financiamento quitado dentro do horizonte zera a dívida', () => {
    const r = compararAluguelCompra(imv({ financiar: true, prazoFinAnos: 5, anos: 10 }))
    expect(r.saldoDevedorFinal).toBe(0)
  })

  it('CA-DEC13 — rendimento maior favorece alugar', () => {
    const baixo = compararAluguelCompra(imv({ rendimentoAA: 4 }))
    const alto = compararAluguelCompra(imv({ rendimentoAA: 14 }))
    expect(alto.diferenca).toBeLessThan(baixo.diferenca)
  })

  it('CA-DEC14 — entradas inválidas', () => {
    expect(compararAluguelCompra(imv({ valorImovel: 0 })).erro).toBe('DADOS_INVALIDOS')
    expect(compararAluguelCompra(imv({ anos: 0 })).erro).toBe('DADOS_INVALIDOS')
  })
})
