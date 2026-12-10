// Previsto × realizado: compara o valor projetado com o que foi de fato pago.
// O valor original só é guardado para lançamentos com status Projeção
// (`valor_projetado`, preenchido quando viram Pago).

export interface LancamentoPR {
  id: string
  data: string
  descricao: string
  valor: number
  tipo: 'RECEITA' | 'DESPESA'
  status: 'PAGO' | 'PENDENTE' | 'PROJECAO'
  tipo_recorrencia?: string | null
  valor_projetado: number | null
  id_par_transferencia?: string | null
  categoria_nome?: string | null
  categoria_pai_nome?: string | null
}

export interface LinhaPR {
  chave: string
  titulo: string
  data: string | null
  projetado: number  // dos já pagos
  pago: number
  diferenca: number  // pago − projetado
  emAberto: number   // projetado que ainda não foi pago
  itens: ItemPR[]    // lançamentos que formam a linha
}

export interface ItemPR {
  id: string
  data: string
  descricao: string
  projetado: number
  pago: number | null  // null = ainda não pago
}

export interface SecaoPR {
  linhas: LinhaPR[]
  total: Omit<LinhaPR, 'chave' | 'titulo' | 'data' | 'itens'>
  /** Pago que nunca teve projeção: fica fora da comparação. */
  pagoSemProjecao: number
}

const centavos = (v: number) => Math.round(v * 100) / 100

const nomeCategoria = (l: LancamentoPR) =>
  [l.categoria_pai_nome, l.categoria_nome].filter(Boolean).join(' › ') || 'Sem categoria'

export function compararPrevistoRealizado(
  lancamentos: LancamentoPR[], tipo: 'RECEITA' | 'DESPESA', agrupar: 'categoria' | 'lancamento',
): SecaoPR {
  const linhas = new Map<string, LinhaPR>()
  let pagoSemProjecao = 0

  for (const l of lancamentos) {
    if (l.tipo !== tipo || l.id_par_transferencia) continue
    const pago = l.status === 'PAGO'
    // Parcela antecipada: `valor_projetado` é o valor unitário, não uma previsão.
    const antecipada = l.tipo_recorrencia === 'PARCELA' && l.valor_projetado != null
      && Number(l.valor) > Number(l.valor_projetado)
    const original = antecipada ? null : l.valor_projetado != null ? Number(l.valor_projetado)
      : l.status === 'PROJECAO' ? Number(l.valor) : null
    if (original === null) {
      if (pago) pagoSemProjecao += Number(l.valor)
      continue
    }
    const chave = agrupar === 'categoria' ? nomeCategoria(l) : l.id
    const linha = linhas.get(chave) ?? {
      chave, titulo: agrupar === 'categoria' ? chave : l.descricao,
      data: agrupar === 'categoria' ? null : l.data,
      projetado: 0, pago: 0, diferenca: 0, emAberto: 0, itens: [],
    }
    linha.itens.push({
      id: l.id, data: l.data, descricao: l.descricao,
      projetado: original, pago: pago ? Number(l.valor) : null,
    })
    if (pago) {
      linha.projetado = centavos(linha.projetado + original)
      linha.pago = centavos(linha.pago + Number(l.valor))
      linha.diferenca = centavos(linha.pago - linha.projetado)
    } else {
      linha.emAberto = centavos(linha.emAberto + Number(l.valor))
    }
    linhas.set(chave, linha)
  }

  const ordenadas = [...linhas.values()].sort((a, b) =>
    agrupar === 'categoria' ? a.titulo.localeCompare(b.titulo, 'pt-BR')
      : (a.data ?? '').localeCompare(b.data ?? '') || a.titulo.localeCompare(b.titulo, 'pt-BR'))
  for (const linha of ordenadas) linha.itens.sort((a, b) => a.data.localeCompare(b.data))
  const soma = (campo: 'projetado' | 'pago' | 'emAberto') => centavos(ordenadas.reduce((s, x) => s + x[campo], 0))
  const total = { projetado: soma('projetado'), pago: soma('pago'), emAberto: soma('emAberto'), diferenca: 0 }
  total.diferenca = centavos(total.pago - total.projetado)
  return { linhas: ordenadas, total, pagoSemProjecao: centavos(pagoSemProjecao) }
}
