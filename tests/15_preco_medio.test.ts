import { posicaoAposOperacoes, precoMedioAposOperacoes, type OperacaoPrecoMedio } from '../FrontEnd/src/lib/precoMedio'

const op = (id: string, tipo: string, quantidade: number, preco: number, data: string, posicao = 'p1'): OperacaoPrecoMedio =>
  ({ id, posicao_id: posicao, tipo_operacao: tipo, quantidade, preco_unitario: preco, data_operacao: data, created_at: `${data}T00:00:00Z` })

describe('preço médio após cada operação', () => {
  it('CA-PM01: compra recalcula, venda mantém, zerar reinicia', () => {
    const r = precoMedioAposOperacoes([
      op('d', 'COMPRA', 5, 40, '2026-04-01'),
      op('c', 'VENDA', 20, 25, '2026-03-01'),
      op('b', 'COMPRA', 10, 20, '2026-02-01'),
      op('a', 'COMPRA', 10, 10, '2026-01-01'),
    ], '2026-12-31')
    expect([r.get('a'), r.get('b'), r.get('c'), r.get('d')]).toEqual([10, 15, null, 40])
  })

  it('CA-PM02: soma posições, cada venda abate o custo da própria posição', () => {
    const r = precoMedioAposOperacoes([
      op('a', 'COMPRA', 10, 10, '2026-01-01', 'p1'),
      op('b', 'COMPRA', 10, 30, '2026-02-01', 'p2'),
      op('c', 'VENDA', 10, 50, '2026-03-01', 'p1'),
    ], '2026-12-31')
    expect([r.get('b'), r.get('c')]).toEqual([20, 30])
  })

  it('CA-PM03: rendimento dilui e operação programada fica de fora', () => {
    const r = precoMedioAposOperacoes([
      op('a', 'COMPRA', 10, 10, '2026-01-01'),
      op('b', 'RENDIMENTO', 10, 0, '2026-02-01'),
      op('c', 'COMPRA', 10, 99, '2027-01-01'),
    ], '2026-12-31')
    expect(r.get('b')).toBe(5)
    expect(r.has('c')).toBe(false)
  })
})


describe('quantidade após cada operação', () => {
  it('CA-PM04: soma as posições, abate vendas e zera', () => {
    const r = posicaoAposOperacoes([
      op('a', 'COMPRA', 10, 10, '2026-01-01', 'p1'),
      op('b', 'COMPRA', 5, 30, '2026-02-01', 'p2'),
      op('c', 'VENDA', 10, 50, '2026-03-01', 'p1'),
      op('d', 'VENDA', 5, 50, '2026-04-01', 'p2'),
    ], '2026-12-31')
    expect(['a', 'b', 'c', 'd'].map(id => r.get(id)?.qtd)).toEqual([10, 15, 5, 0])
  })
})
