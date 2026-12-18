// Histórico de preços de uma pesquisa de compras (lib pura — o gráfico só desenha o que sai daqui).
import type { PontoHistoricoCompra } from '../types'

export interface Execucao { quando: string; menor: number; media: number; qtd: number }
export interface SerieOferta { url: string; rotulo: string; valores: (number | null)[]; ultimo: number }

/** Custo da oferta: preço + frete quando o frete é conhecido. */
export const custo = (p: Pick<PontoHistoricoCompra, 'preco' | 'frete'>) => p.preco + (p.frete ?? 0)

/** Uma linha por execução (as ofertas de uma mesma execução têm o mesmo `coletado_em`), em ordem do tempo. */
export function agruparExecucoes(pontos: PontoHistoricoCompra[]): Execucao[] {
  const mapa = new Map<string, number[]>()
  for (const p of pontos) {
    const lista = mapa.get(p.coletado_em) ?? []
    lista.push(custo(p))
    mapa.set(p.coletado_em, lista)
  }
  return [...mapa.entries()]
    .sort(([a], [b]) => Date.parse(a) - Date.parse(b))
    .map(([quando, v]) => ({ quando, menor: Math.min(...v), media: v.reduce((s, x) => s + x, 0) / v.length, qtd: v.length }))
}

/**
 * Séries de ofertas individuais (mesmo link em execuções diferentes), alinhadas às execuções.
 * Só entra oferta vista em 2 ou mais execuções (uma só não forma linha); as mais frequentes primeiro.
 */
export function seriesPorOferta(pontos: PontoHistoricoCompra[], execucoes: Execucao[], max = 5): SerieOferta[] {
  const indice = new Map(execucoes.map((e, i) => [e.quando, i]))
  const porUrl = new Map<string, { rotulo: string; valores: (number | null)[]; vezes: number }>()
  for (const p of pontos) {
    const i = indice.get(p.coletado_em)
    if (i == null) continue
    const s = porUrl.get(p.url_original) ?? { rotulo: `${p.loja ?? ''} ${p.titulo}`.trim(), valores: execucoes.map(() => null), vezes: 0 }
    if (s.valores[i] == null) s.vezes++
    s.valores[i] = custo(p)
    porUrl.set(p.url_original, s)
  }
  return [...porUrl.entries()]
    .filter(([, s]) => s.vezes >= 2)
    .sort(([, a], [, b]) => b.vezes - a.vezes)
    .slice(0, max)
    .map(([url, s]) => ({ url, rotulo: s.rotulo.slice(0, 48), valores: s.valores, ultimo: [...s.valores].reverse().find(v => v != null) ?? 0 }))
}

/** Variação % do menor preço da 1ª para a última execução; null com menos de 2 execuções. */
export function variacaoMenor(execucoes: Execucao[]): number | null {
  if (execucoes.length < 2 || execucoes[0].menor <= 0) return null
  return ((execucoes[execucoes.length - 1].menor - execucoes[0].menor) / execucoes[0].menor) * 100
}
