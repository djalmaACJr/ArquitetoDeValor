// Antecipação de parcelas de um financiamento/parcelamento — lib pura (sem rede/React).
//
// Ao antecipar uma parcela, o credor deve retirar os juros dos meses que ainda faltavam (CDC art. 52 §2º):
// a parcela vale hoje o seu valor descontado à taxa do contrato, por t meses. A economia é a soma das
// parcelas antecipadas menos o que se paga hoje por elas. Credores reais podem usar outro critério de
// desconto e cobrar tarifas/IOF: o valor exato é o da proposta de quitação que eles emitem.
import { taxaLiquidaMensal } from './comparadorDecisao'

export type QuaisParcelas = 'ULTIMAS' | 'PROXIMAS'

export interface EntradaAntecipacao {
  parcela: number
  restantes: number               // parcelas ainda a pagar
  taxaMensalPct: number           // juros do contrato, % a.m.
  quantidade: number              // quantas parcelas antecipar (1..restantes)
  quais: QuaisParcelas            // ULTIMAS: economiza mais; PROXIMAS: alivia o fluxo já
  mesesAteProxima: number         // meses até a próxima parcela vencer (≥ 0)
  rendimentoAA: number            // % a.a. bruto do dinheiro se ficasse aplicado (0 = não comparar)
  irPct: number
}

export interface LinhaAntecipacao {
  numero: number                  // nº da parcela no contrato (1 = a próxima a vencer)
  meses: number                   // meses de antecipação (até o vencimento original)
  valor: number                   // valor de face
  valorPago: number               // valor a pagar hoje (face descontada)
  desconto: number                // juros retirados
}

export interface ResultadoAntecipacao {
  erro?: 'DADOS_INVALIDOS'
  linhas: LinhaAntecipacao[]
  totalFace: number               // soma das parcelas antecipadas
  totalPagoHoje: number           // o que desembolsa hoje
  economia: number                // totalFace − totalPagoHoje
  economiaPct: number             // % da face
  saldoRestanteAposAntecipar: number // parcelas que continuam a vencer (face)
  /** Antecipar vs deixar o dinheiro aplicado: >0 = antecipar rende mais, em valor de hoje (null sem rendimento). */
  vantagemSobreAplicar: number | null
  compensaAntecipar: boolean | null
}

export function antecipar(e: EntradaAntecipacao): ResultadoAntecipacao {
  const vazio: ResultadoAntecipacao = {
    erro: 'DADOS_INVALIDOS', linhas: [], totalFace: 0, totalPagoHoje: 0, economia: 0, economiaPct: 0,
    saldoRestanteAposAntecipar: 0, vantagemSobreAplicar: null, compensaAntecipar: null,
  }
  const N = Math.floor(e.restantes), k = Math.floor(e.quantidade)
  if (!(e.parcela > 0) || N < 1 || k < 1 || k > N || e.taxaMensalPct < 0 || e.mesesAteProxima < 0) return vazio

  const c = e.taxaMensalPct / 100
  const primeira = e.quais === 'ULTIMAS' ? N - k + 1 : 1
  const linhas: LinhaAntecipacao[] = []
  for (let numero = primeira; numero < primeira + k; numero++) {
    const meses = e.mesesAteProxima + (numero - 1)
    const valorPago = e.parcela / Math.pow(1 + c, meses)
    linhas.push({ numero, meses, valor: e.parcela, valorPago, desconto: e.parcela - valorPago })
  }
  const totalFace = e.parcela * k
  const totalPagoHoje = linhas.reduce((a, l) => a + l.valorPago, 0)

  let vantagem: number | null = null
  if (e.rendimentoAA > 0) {
    const iL = taxaLiquidaMensal(e.rendimentoAA, e.irPct)
    // Quanto seria preciso aplicar hoje para pagar essas parcelas no vencimento, menos o que se paga hoje.
    const custoAplicando = linhas.reduce((a, l) => a + l.valor / Math.pow(1 + iL, l.meses), 0)
    vantagem = custoAplicando - totalPagoHoje
  }
  return {
    linhas, totalFace, totalPagoHoje, economia: totalFace - totalPagoHoje,
    economiaPct: ((totalFace - totalPagoHoje) / totalFace) * 100,
    saldoRestanteAposAntecipar: e.parcela * (N - k),
    vantagemSobreAplicar: vantagem,
    compensaAntecipar: vantagem == null ? null : vantagem > 0.005,
  }
}
