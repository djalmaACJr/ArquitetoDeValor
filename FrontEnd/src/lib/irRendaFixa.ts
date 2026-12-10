// Tributação da renda fixa para pessoa física — lib pura (sem rede/React).
// Usada pelo simulador de renda fixa; pode ser reaproveitada pelos Investimentos.

// Tabela regressiva de IR sobre o rendimento (dias CORRIDOS desde o aporte).
export const FAIXAS_IR_REGRESSIVO = [
  { ateDias: 180, aliquota: 0.225 },
  { ateDias: 360, aliquota: 0.20 },
  { ateDias: 720, aliquota: 0.175 },
  { ateDias: Infinity, aliquota: 0.15 },
] as const

export function aliquotaIR(dias: number): number {
  for (const f of FAIXAS_IR_REGRESSIVO) if (dias <= f.ateDias) return f.aliquota
  return 0.15
}

// IOF regressivo sobre o rendimento: 96% no dia 1, caindo ~3 pontos por dia até
// zerar no dia 30. O simulador trabalha em meses inteiros (≥ 30 dias), então na
// prática não incide — fica aqui só para uso/consulta futuros.
export function aliquotaIOF(dias: number): number {
  if (dias >= 30) return 0
  if (dias <= 0) return IOF_TABELA[0]
  return IOF_TABELA[dias - 1]
}

// Tabela oficial (% do rendimento) por dia de aplicação, 1..29.
const IOF_TABELA = [
  0.96, 0.93, 0.90, 0.86, 0.83, 0.80, 0.76, 0.73, 0.70, 0.66,
  0.63, 0.60, 0.56, 0.53, 0.50, 0.46, 0.43, 0.40, 0.36, 0.33,
  0.30, 0.26, 0.23, 0.20, 0.16, 0.13, 0.10, 0.06, 0.03,
]

// Dias corridos equivalentes a N meses (convenção do simulador: 365/12).
export function diasDeMeses(meses: number): number {
  return Math.round(meses * 365 / 12)
}

// Taxa bruta (% do CDI) que um título TRIBUTADO precisa pagar para empatar,
// no líquido, com um título ISENTO que paga `pctCdiIsento` % do CDI.
export function pctCdiTributadoEquivalente(pctCdiIsento: number, dias: number): number {
  return pctCdiIsento / (1 - aliquotaIR(dias))
}

// ── Prazo por extenso ─────────────────────────────────────────
const plural = (n: number, un: string, pl: string) => `${n} ${n === 1 ? un : pl}`
function juntar(partes: string[]): string {
  if (partes.length === 0) return '0 dias'
  if (partes.length === 1) return partes[0]
  return partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1]
}

// Meses → "2 anos e 6 meses".
export function mesesParaAnosMeses(meses: number): string {
  const m = Math.round(meses)
  const partes: string[] = []
  if (Math.floor(m / 12) > 0) partes.push(plural(Math.floor(m / 12), 'ano', 'anos'))
  if (m % 12 > 0) partes.push(plural(m % 12, 'mês', 'meses'))
  return juntar(partes.length ? partes : [plural(0, 'mês', 'meses')])
}

// Dias → anos/meses/dias no calendário COMERCIAL dos bancos (ano de 360 dias, mês de 30):
// 720 dias = 2 anos, 1080 = 3 anos, 540 = 1 ano e 6 meses.
export function diasParaAnosMeses(dias: number): string {
  const d = Math.round(dias)
  const anos = Math.floor(d / 360), meses = Math.floor((d % 360) / 30), resto = d % 30
  const partes: string[] = []
  if (anos > 0) partes.push(plural(anos, 'ano', 'anos'))
  if (meses > 0) partes.push(plural(meses, 'mês', 'meses'))
  if (resto > 0) partes.push(plural(resto, 'dia', 'dias'))
  return juntar(partes)
}

// ── Estimativa de impostos num resgate ────────────────────────
export interface LoteRF {
  custo: number // R$ aplicado
  dias:  number // dias corridos desde o aporte
}

export interface EstimativaResgate {
  bruto: number; rendimento: number; iof: number; ir: number; liquido: number
}

const c2 = (v: number) => Math.round(v * 100) / 100

// O rendimento total (mercado − aplicado) é repartido entre os lotes na
// proporção de valor × tempo, e o resgate consome primeiro os mais antigos.
// `valorResgate` acima do saldo = resgate total.
export function estimarResgateRF(lotes: LoteRF[], mercado: number, valorResgate: number, isento: boolean): EstimativaResgate {
  const custoTotal = lotes.reduce((s, l) => s + l.custo, 0)
  const pesoTotal = lotes.reduce((s, l) => s + l.custo * Math.max(1, l.dias), 0)
  const ganhoTotal = mercado - custoTotal
  const bruto = Math.max(0, Math.min(valorResgate, mercado))
  let falta = bruto, rendimento = 0, iof = 0, ir = 0
  for (const l of [...lotes].sort((a, b) => b.dias - a.dias)) {
    const valorLote = l.custo + (pesoTotal > 0 ? ganhoTotal * l.custo * Math.max(1, l.dias) / pesoTotal : 0)
    if (falta <= 0 || valorLote <= 0) continue
    const usado = Math.min(falta, valorLote)
    const ganho = (valorLote - l.custo) * (usado / valorLote)
    falta -= usado
    rendimento += ganho
    if (isento || ganho <= 0) continue
    const iofLote = ganho * aliquotaIOF(l.dias)
    iof += iofLote
    ir += (ganho - iofLote) * aliquotaIR(l.dias)
  }
  return { bruto: c2(bruto), rendimento: c2(rendimento), iof: c2(iof), ir: c2(ir), liquido: c2(bruto - c2(iof) - c2(ir)) }
}
