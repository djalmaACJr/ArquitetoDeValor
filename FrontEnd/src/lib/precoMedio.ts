// Preço médio do ativo depois de cada operação. Mesma regra do backend
// (recomputarPosicao): cada posição tem o próprio preço médio; o do ativo é
// custo somado ÷ quantidade somada.
export interface OperacaoPrecoMedio {
  id: string
  posicao_id: string
  tipo_operacao: string
  quantidade: number
  preco_unitario: number
  data_operacao: string
  created_at: string
}

/** id da operação → saldo do ativo logo após ela: quantidade e preço médio
 *  (pm null = ficou sem saldo). Operação com data posterior a `hoje`
 *  (programada) fica de fora. */
export function posicaoAposOperacoes(ops: OperacaoPrecoMedio[], hoje: string): Map<string, { qtd: number; pm: number | null }> {
  const ordenadas = [...ops].sort((a, b) =>
    a.data_operacao.localeCompare(b.data_operacao) || a.created_at.localeCompare(b.created_at))
  const posicoes = new Map<string, { qtd: number; custo: number }>()
  const resultado = new Map<string, { qtd: number; pm: number | null }>()

  for (const o of ordenadas) {
    if (o.data_operacao > hoje) continue
    const p = posicoes.get(o.posicao_id) ?? { qtd: 0, custo: 0 }
    const q = Number(o.quantidade) || 0
    if (o.tipo_operacao === 'COMPRA' || o.tipo_operacao === 'APORTE') {
      p.qtd += q
      p.custo += q * (Number(o.preco_unitario) || 0)
    } else if (o.tipo_operacao === 'VENDA' || o.tipo_operacao === 'RESGATE') {
      const remover = Math.min(q, p.qtd)
      if (p.qtd > 0) p.custo -= remover * (p.custo / p.qtd)
      p.qtd -= remover
    } else if (o.tipo_operacao === 'RENDIMENTO') {
      p.qtd += q
    }
    // Mesma precisão da coluna: resíduo de ponto flutuante não é saldo.
    if (Number(p.qtd.toFixed(8)) <= 0) { p.qtd = 0; p.custo = 0 }
    posicoes.set(o.posicao_id, p)

    let qtd = 0, custo = 0
    for (const x of posicoes.values()) { qtd += x.qtd; custo += x.custo }
    resultado.set(o.id, { qtd: Number(qtd.toFixed(8)), pm: qtd > 0 ? custo / qtd : null })
  }
  return resultado
}

/** Só o preço médio de `posicaoAposOperacoes`. */
export function precoMedioAposOperacoes(ops: OperacaoPrecoMedio[], hoje: string): Map<string, number | null> {
  return new Map([...posicaoAposOperacoes(ops, hoje)].map(([id, p]) => [id, p.pm]))
}
