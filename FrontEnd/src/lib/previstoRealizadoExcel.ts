// Exporta o Previsto × Realizado para Excel: uma aba para despesas e outra para receitas.
import { exportToExcel, type ExportRow } from './exportUtils'
import type { ItemPR, SecaoPR } from './previstoRealizado'
import { formatData, mesLabel } from './utils'

const centavos = (v: number) => Math.round(v * 100) / 100

function valores(projetado: number, pago: number | null) {
  return { projetado, pago, diferenca: pago === null ? null : centavos(pago - projetado) }
}

const linhaDoItem = (i: ItemPR, recuo: string): ExportRow => ({
  item: `${recuo}${formatData(i.data)}  ${i.descricao}`, ...valores(i.projetado, i.pago),
})

function linhas(secao: SecaoPR): ExportRow[] {
  const r: ExportRow[] = []
  for (const l of secao.linhas) {
    // Por lançamento: a linha já é o próprio lançamento.
    if (l.data !== null) { r.push(linhaDoItem(l.itens[0], '')); continue }
    r.push({ item: l.titulo, ...valores(l.projetado, l.pago > 0 ? l.pago : null), _style: 'group' })
    for (const mes of [...new Set(l.itens.map((i) => i.data.slice(0, 7)))]) {
      const itens = l.itens.filter((i) => i.data.startsWith(mes))
      const pagos = itens.filter((i) => i.pago !== null)
      r.push({
        item: `  ${mesLabel(mes)}`, _style: 'subtotal',
        ...valores(centavos(pagos.reduce((s, i) => s + i.projetado, 0)),
          pagos.length ? centavos(pagos.reduce((s, i) => s + (i.pago ?? 0), 0)) : null),
      })
      r.push(...itens.map((i) => linhaDoItem(i, '    ')))
    }
  }
  r.push({ item: 'TOTAL', ...valores(secao.total.projetado, secao.total.pago), _style: 'total' })
  if (secao.total.emAberto > 0) r.push({ item: 'Projetado em aberto (fora do total)', projetado: secao.total.emAberto })
  if (secao.pagoSemProjecao > 0) r.push({ item: 'Sem projeção (fora da comparação)', pago: secao.pagoSemProjecao })
  return r
}

export async function exportarPrevistoRealizado(
  despesas: SecaoPR, receitas: SecaoPR, periodo: string, arquivo: string,
): Promise<void> {
  await exportToExcel({
    filename: arquivo,
    sheets: [
      { name: 'Despesas', secao: despesas, pago: 'Pago' },
      { name: 'Receitas', secao: receitas, pago: 'Recebido' },
    ].map((a) => ({
      name: a.name, title: `Previsto x Realizado: ${a.name}`, subtitle: periodo, autoFilter: false,
      columns: [
        { key: 'item', label: 'Item', width: 52 },
        { key: 'projetado', label: 'Projetado', type: 'currency' as const, width: 16 },
        { key: 'pago', label: a.pago, type: 'currency' as const, width: 16 },
        { key: 'diferenca', label: 'Diferença', type: 'currency' as const, width: 16 },
      ],
      rows: linhas(a.secao),
    })),
  })
}
