// Comparadores de decisão com custo de oportunidade — lib pura (sem rede/React).
//
// Ideia comum: o dinheiro que NÃO sai do bolso agora fica aplicado rendendo. Compara-se o que cada
// caminho deixa no bolso no fim (ou em valor presente), em termos nominais (sem inflação explícita:
// use um rendimento/reajuste coerentes entre si).
//
// Imposto sobre o rendimento: simplificação — a alíquota única incide sobre o rendimento de cada mês
// (taxa líquida mensal = taxa bruta mensal × (1 − IR)). Não reproduz a tabela regressiva exata.

export const taxaMensalDeAnual = (aaPct: number): number => Math.pow(1 + aaPct / 100, 1 / 12) - 1
export const taxaAnualDeMensal = (am: number): number => (Math.pow(1 + am, 12) - 1) * 100

/** Taxa líquida mensal (fração) de uma aplicação a `rendimentoAA`% a.a. bruto com `irPct`% de IR. */
export const taxaLiquidaMensal = (rendimentoAA: number, irPct: number): number =>
  taxaMensalDeAnual(rendimentoAA) * (1 - Math.min(Math.max(irPct, 0), 100) / 100)

// ───────────────────────── À vista × Parcelado ─────────────────────────

export interface EntradaParcelado {
  precoVista: number
  entrada: number            // pago no ato na compra parcelada (além das parcelas)
  parcelas: number           // quantidade de parcelas (≥ 1)
  valorParcela: number
  primeiraNoAto: boolean     // true: 1ª parcela paga hoje (mês 0); false: 1ª em 30 dias (mês 1)
  rendimentoAA: number       // % a.a. bruto
  irPct: number              // % de IR sobre o rendimento
}

export interface LinhaParcelado {
  mes: number
  rendimento: number         // rendimento do mês sobre o saldo anterior
  pagamento: number          // parcela paga neste mês
  saldo: number              // dinheiro que ainda está aplicado (pode ficar negativo = faltou)
}

export type VencedorParcelado = 'PARCELADO' | 'VISTA' | 'EMPATE'

export interface ResultadoParcelado {
  erro?: 'DADOS_INVALIDOS'
  valorAplicado: number              // o que sobra aplicado hoje no parcelado (preço à vista − entrada − 1ª parcela no ato)
  totalParcelado: number             // entrada + soma das parcelas (sem juros de aplicação)
  jurosPagos: number                 // totalParcelado − precoVista
  valorPresenteParcelado: number     // entrada + parcelas descontadas à taxa líquida
  vantagemValorPresente: number      // precoVista − valorPresenteParcelado (>0: parcelar compensa)
  saldoFinal: number                 // dinheiro que sobra ao pagar a última parcela (>0: parcelar compensa)
  taxaEmbutidaAM: number | null      // juros mensais embutidos no parcelamento (%)
  taxaEmbutidaAA: number | null
  rendimentoEquilibrioAA: number | null // rendimento BRUTO a.a. em que as duas opções empatam (com o IR informado)
  faltouDinheiro: boolean            // o saldo aplicado zera antes da última parcela
  vencedor: VencedorParcelado
  linhas: LinhaParcelado[]
}

const mesesDosPagamentos = (e: EntradaParcelado): number[] =>
  Array.from({ length: e.parcelas }, (_, j) => (e.primeiraNoAto ? j : j + 1))

export function compararParcelado(e: EntradaParcelado): ResultadoParcelado {
  const vazio: ResultadoParcelado = {
    erro: 'DADOS_INVALIDOS', valorAplicado: 0, totalParcelado: 0, jurosPagos: 0, valorPresenteParcelado: 0,
    vantagemValorPresente: 0, saldoFinal: 0, taxaEmbutidaAM: null, taxaEmbutidaAA: null,
    rendimentoEquilibrioAA: null, faltouDinheiro: false, vencedor: 'EMPATE', linhas: [],
  }
  const n = Math.floor(e.parcelas)
  if (!(e.precoVista > 0) || n < 1 || !(e.valorParcela >= 0) || e.entrada < 0 || e.entrada > e.precoVista) return vazio
  const ent = { ...e, parcelas: n }

  const iL = taxaLiquidaMensal(ent.rendimentoAA, ent.irPct)
  const meses = mesesDosPagamentos(ent)
  const ultimo = meses[meses.length - 1]
  const principal = ent.precoVista - ent.entrada   // dinheiro financiado pela loja

  // Simulação mês a mês: saldo aplicado rende e paga as parcelas.
  const linhas: LinhaParcelado[] = []
  let saldo = principal, faltou = false
  for (let t = 0; t <= ultimo; t++) {
    const rendimento = t === 0 ? 0 : saldo * iL
    saldo += rendimento
    const pagamento = meses.includes(t) ? ent.valorParcela : 0
    saldo -= pagamento
    if (saldo < -0.005) faltou = true
    linhas.push({ mes: t, rendimento, pagamento, saldo })
  }
  const saldoFinal = saldo

  const totalParcelado = ent.entrada + ent.valorParcela * n
  const vpParcelas = meses.reduce((a, t) => a + ent.valorParcela / Math.pow(1 + iL, t), 0)
  const valorPresenteParcelado = ent.entrada + vpParcelas

  // Taxa embutida: r tal que principal = Σ parcela/(1+r)^t.
  const taxaEmbutida = raizMonotona((r) => meses.reduce((a, t) => a + ent.valorParcela / Math.pow(1 + r, t), 0) - principal, -0.99, 10)
  const rendEq = taxaEmbutida == null ? null : taxaAnualDeMensal(taxaEmbutida / (1 - Math.min(Math.max(ent.irPct, 0), 99.9) / 100))

  const vantagem = ent.precoVista - valorPresenteParcelado
  return {
    valorAplicado: principal,
    totalParcelado,
    jurosPagos: totalParcelado - ent.precoVista,
    valorPresenteParcelado,
    vantagemValorPresente: vantagem,
    saldoFinal,
    taxaEmbutidaAM: taxaEmbutida == null ? null : taxaEmbutida * 100,
    taxaEmbutidaAA: taxaEmbutida == null ? null : taxaAnualDeMensal(taxaEmbutida),
    rendimentoEquilibrioAA: rendEq,
    faltouDinheiro: faltou,
    vencedor: Math.abs(vantagem) < 0.005 ? 'EMPATE' : vantagem > 0 ? 'PARCELADO' : 'VISTA',
    linhas,
  }
}

/** Raiz de f em [lo, hi] por bisecção; null se não há troca de sinal. */
export function raizMonotona(f: (x: number) => number, lo: number, hi: number): number | null {
  let a = lo, b = hi
  const fa = f(a), fb = f(b)
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null
  if ((fa > 0) === (fb > 0)) return null
  for (let k = 0; k < 200; k++) {
    const m = (a + b) / 2
    const fm = f(m)
    if (Math.abs(fm) < 1e-10) return m
    // mantém o intervalo que contém a troca de sinal
    if ((fm > 0) === (fa > 0)) a = m; else b = m
  }
  return (a + b) / 2
}

// ───────────────────────── Alugar × Comprar ─────────────────────────

export type SistemaAmortizacao = 'PRICE' | 'SAC'

export interface EntradaAluguelCompra {
  valorImovel: number
  aluguelMensal: number          // aluguel do 1º ano
  anos: number                   // horizonte da comparação (1..40)
  valorizacaoAA: number          // valorização do imóvel, % a.a.
  reajusteAluguelAA: number      // reajuste anual do aluguel, %
  custoCompraPct: number         // ITBI + escritura + registro, % do valor (pago no ato)
  custoManterAA: number          // IPTU/manutenção/seguro do dono, % do valor ao ano (aluguel não paga)
  custoVendaPct: number          // corretagem etc. na venda ao fim do horizonte, % do valor final
  rendimentoAA: number           // % a.a. bruto da aplicação
  irPct: number
  financiar: boolean
  entradaPct: number             // % do imóvel pago de entrada (só se financiar)
  jurosFinAA: number             // juros do financiamento, % a.a.
  prazoFinAnos: number
  sistema: SistemaAmortizacao
}

export interface LinhaAnoAluguelCompra {
  ano: number
  valorImovel: number
  saldoDevedor: number
  patrimonioComprar: number      // imóvel líquido da venda − dívida + carteira
  patrimonioAlugar: number       // carteira
}

export interface ResultadoAluguelCompra {
  erro?: 'DADOS_INVALIDOS'
  desembolsoInicialCompra: number     // entrada + custos de compra (o que o "alugar" deixa aplicado no dia 0)
  primeiraParcelaFin: number          // 0 sem financiamento
  valorImovelFinal: number
  saldoDevedorFinal: number
  patrimonioComprar: number
  patrimonioAlugar: number
  diferenca: number                   // comprar − alugar (>0: comprar vence)
  vencedor: 'COMPRAR' | 'ALUGAR' | 'EMPATE'
  valorizacaoEquilibrioAA: number | null // valorização a.a. do imóvel em que empatam
  rendaAluguelBrutaAA: number         // aluguel anual ÷ valor do imóvel, %
  linhas: LinhaAnoAluguelCompra[]
}

function simularAC(e: EntradaAluguelCompra) {
  const N = Math.round(e.anos * 12)
  const iL = taxaLiquidaMensal(e.rendimentoAA, e.irPct)
  const g = taxaMensalDeAnual(e.valorizacaoAA)
  const V = e.valorImovel

  const entradaVal = e.financiar ? V * (Math.min(Math.max(e.entradaPct, 0), 100) / 100) : V
  const F = V - entradaVal                          // valor financiado
  const nFin = e.financiar ? Math.max(1, Math.round(e.prazoFinAnos * 12)) : 0
  const j = taxaMensalDeAnual(e.jurosFinAA)
  const pmtPrice = F > 0 && nFin > 0 ? (j === 0 ? F / nFin : (F * j) / (1 - Math.pow(1 + j, -nFin))) : 0

  const desembolsoInicial = entradaVal + V * (e.custoCompraPct / 100)
  let carteiraA = desembolsoInicial, carteiraC = 0
  let saldoDev = F, primeiraParcela = 0
  const linhas: LinhaAnoAluguelCompra[] = []

  for (let m = 1; m <= N; m++) {
    carteiraA *= 1 + iL
    carteiraC *= 1 + iL

    let parcela = 0
    if (m <= nFin && saldoDev > 0) {
      const juros = saldoDev * j
      if (e.sistema === 'SAC') {
        const amort = F / nFin
        parcela = amort + juros
        saldoDev -= amort
      } else {
        parcela = pmtPrice
        saldoDev -= pmtPrice - juros
      }
      if (m === 1) primeiraParcela = parcela
      if (saldoDev < 1e-6) saldoDev = 0
    }
    const valorAntes = V * Math.pow(1 + g, m - 1)
    const manter = valorAntes * (e.custoManterAA / 100) / 12
    const aluguel = e.aluguelMensal * Math.pow(1 + e.reajusteAluguelAA / 100, Math.floor((m - 1) / 12))

    const saidaComprar = parcela + manter
    const dif = saidaComprar - aluguel
    if (dif > 0) carteiraA += dif; else carteiraC += -dif

    if (m % 12 === 0 || m === N) {
      const valor = V * Math.pow(1 + g, m)
      linhas.push({
        ano: m / 12, valorImovel: valor, saldoDevedor: saldoDev,
        patrimonioComprar: valor * (1 - e.custoVendaPct / 100) - saldoDev + carteiraC,
        patrimonioAlugar: carteiraA,
      })
    }
  }
  const valorFinal = V * Math.pow(1 + g, N)
  return {
    desembolsoInicial, primeiraParcela, valorFinal, saldoDevFinal: saldoDev,
    pc: valorFinal * (1 - e.custoVendaPct / 100) - saldoDev + carteiraC, pa: carteiraA, linhas,
  }
}

export function compararAluguelCompra(e: EntradaAluguelCompra): ResultadoAluguelCompra {
  const vazio: ResultadoAluguelCompra = {
    erro: 'DADOS_INVALIDOS', desembolsoInicialCompra: 0, primeiraParcelaFin: 0, valorImovelFinal: 0, saldoDevedorFinal: 0,
    patrimonioComprar: 0, patrimonioAlugar: 0, diferenca: 0, vencedor: 'EMPATE', valorizacaoEquilibrioAA: null,
    rendaAluguelBrutaAA: 0, linhas: [],
  }
  if (!(e.valorImovel > 0) || !(e.aluguelMensal >= 0) || !(e.anos >= 1) || e.anos > 40) return vazio

  const r = simularAC(e)
  const diferenca = r.pc - r.pa
  // Valorização de equilíbrio: diferença cresce com a valorização.
  const eq = raizMonotona((g) => { const x = simularAC({ ...e, valorizacaoAA: g * 100 }); return x.pc - x.pa }, -0.30, 0.60)
  return {
    desembolsoInicialCompra: r.desembolsoInicial, primeiraParcelaFin: r.primeiraParcela,
    valorImovelFinal: r.valorFinal, saldoDevedorFinal: r.saldoDevFinal,
    patrimonioComprar: r.pc, patrimonioAlugar: r.pa, diferenca,
    vencedor: Math.abs(diferenca) < 0.5 ? 'EMPATE' : diferenca > 0 ? 'COMPRAR' : 'ALUGAR',
    valorizacaoEquilibrioAA: eq == null ? null : eq * 100,
    rendaAluguelBrutaAA: (e.aluguelMensal * 12 / e.valorImovel) * 100,
    linhas: r.linhas,
  }
}
