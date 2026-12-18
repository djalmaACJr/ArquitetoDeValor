// Filtros dos resultados do assistente de compras (lib pura, no cliente — nada vai ao servidor).
import type { ResultadoCompra } from '../types'

export interface FiltrosOfertas {
  lojas: string[]
  marcas: string[]
  modelos: string[]
  freteGratis: boolean
  precoAte: number | null
}

export const FILTROS_VAZIOS: FiltrosOfertas = { lojas: [], marcas: [], modelos: [], freteGratis: false, precoAte: null }

export const nomeDaLoja = (r: ResultadoCompra): string => r.loja?.trim() || ''

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Valores distintos (sem diferenciar maiúsculas/acentos) com a quantidade de ofertas, mais frequentes primeiro. */
export function opcoesDe(ofertas: ResultadoCompra[], campo: (r: ResultadoCompra) => string | null): { valor: string; qtd: number }[] {
  const mapa = new Map<string, { valor: string; qtd: number }>()
  for (const r of ofertas) {
    const v = campo(r)?.trim()
    if (!v) continue
    const k = norm(v)
    const atual = mapa.get(k)
    if (atual) atual.qtd++
    else mapa.set(k, { valor: v, qtd: 1 })
  }
  return [...mapa.values()].sort((a, b) => b.qtd - a.qtd || a.valor.localeCompare(b.valor, 'pt-BR'))
}

const casa = (escolhidos: string[], valor: string | null) =>
  escolhidos.length === 0 || (!!valor && escolhidos.some(e => norm(e) === norm(valor)))

export function filtrarOfertas(ofertas: ResultadoCompra[], f: FiltrosOfertas): ResultadoCompra[] {
  return ofertas.filter(r =>
    casa(f.lojas, nomeDaLoja(r) || null)
    && casa(f.marcas, r.marca)
    && casa(f.modelos, r.modelo)
    && (!f.freteGratis || r.frete === 0)
    && (f.precoAte == null || (r.preco != null && r.preco <= f.precoAte)))
}

export const temFiltro = (f: FiltrosOfertas) =>
  f.lojas.length > 0 || f.marcas.length > 0 || f.modelos.length > 0 || f.freteGratis || f.precoAte != null
