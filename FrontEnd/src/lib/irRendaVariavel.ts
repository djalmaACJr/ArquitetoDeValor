// Estimativa de IR sobre ganho de capital numa venda (pessoa física, operação
// comum — não considera day trade, prejuízos a compensar nem o IR retido na
// fonte). Regras:
//  - Ações: 15%; isento se as vendas de ações no mês somarem até R$ 20 mil.
//  - FII: 20%, sem isenção.  ETF: 15%, sem isenção.
//  - Cripto (exchange no Brasil): 15%; isento até R$ 35 mil de vendas no mês.
//  - Ativos no exterior (Lei 14.754/2023): 15% na declaração anual, sem isenção.
// Alíquotas de cripto acima de R$ 5 milhões de ganho não são tratadas.
import type { TipoAtivoInvestimento } from '../types'

export interface EntradaIRVenda {
  tipoAtivo:   TipoAtivoInvestimento
  exterior:    boolean
  quantidade:  number
  preco:       number // R$ por unidade, na venda
  precoMedio:  number // R$ por unidade
  vendasNoMes: number // R$ já vendidos no mês, no mesmo tipo (conta para a isenção)
}

export interface EstimativaIR {
  valorVenda:  number
  lucro:       number // negativo = prejuízo
  aliquota:    number // fração
  limiteIsencao: number | null
  isento:      boolean // dentro do limite mensal
  ir:          number
  liquido:     number
}

export function limiteIsencaoMensal(tipo: TipoAtivoInvestimento, exterior: boolean): number | null {
  if (exterior) return null
  if (tipo === 'ACOES') return 20_000
  if (tipo === 'CRIPTOMOEDAS') return 35_000
  return null
}

const c2 = (v: number) => Math.round(v * 100) / 100

export function estimarIRVenda(e: EntradaIRVenda): EstimativaIR {
  const valorVenda = c2(e.quantidade * e.preco)
  const lucro = c2(valorVenda - e.quantidade * e.precoMedio)
  const aliquota = !e.exterior && e.tipoAtivo === 'FII' ? 0.20 : 0.15
  const limiteIsencao = limiteIsencaoMensal(e.tipoAtivo, e.exterior)
  const isento = limiteIsencao != null && c2(e.vendasNoMes + valorVenda) <= limiteIsencao
  const ir = isento || lucro <= 0 ? 0 : c2(lucro * aliquota)
  return { valorVenda, lucro, aliquota, limiteIsencao, isento, ir, liquido: c2(valorVenda - ir) }
}
