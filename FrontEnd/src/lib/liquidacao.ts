// Contas da liquidação de um ativo com entrega de cotas de outro (+ dinheiro).
// Função pura: o usuário confere e pode ajustar os valores na tela.

export interface EntradaLiquidacao {
  quantidade: number       // cotas que saem
  precoMedio: number       // PM das cotas que saem
  valorPorCota: number     // valor de liquidação por cota que sai
  fator: number            // cotas do destino por cota que sai
  precoDestino: number     // custo de cada cota recebida
  dinheiroPorCota: number  // parcela em dinheiro, antes do IR
  aliquotaIrPct: number
}

const c2 = (v: number) => Math.round(v * 100) / 100

export function calcularLiquidacao(e: EntradaLiquidacao) {
  const cotas = e.quantidade * e.fator
  const inteiras = Math.floor(cotas + 1e-9)
  const fracao = Math.max(0, Math.round((cotas - inteiras) * 1e8) / 1e8)
  const dinheiroBruto = c2(e.quantidade * e.dinheiroPorCota)
  // IR sobre o ganho na liquidação, retido só da parcela em dinheiro
  const ir = c2(Math.min(dinheiroBruto, Math.max(0, e.valorPorCota - e.precoMedio) * e.quantidade * (e.aliquotaIrPct / 100)))
  return {
    valorSaida: c2(e.quantidade * e.valorPorCota),
    inteiras, fracao,
    custoEntrada: c2(inteiras * e.precoDestino),
    valorFracao: c2(fracao * e.precoDestino),
    dinheiroBruto, ir,
  }
}
