// Ordem dos itens de um submenu, salva no perfil (vale em todos os aparelhos).
import { usePreferenciasOrdemQuadros } from './usePreferenciasOrdemQuadros'

export function useOrdemMenu<T extends { to: string }>(chave: string, itens: T[]) {
  const { blob, salvar } = usePreferenciasOrdemQuadros()
  const salva = blob[chave] ?? []
  // Item novo (ainda sem posição salva) entra no fim, na ordem padrão.
  const posicao = (to: string) => { const i = salva.indexOf(to); return i < 0 ? salva.length : i }
  const ordenados = [...itens].sort((a, b) => posicao(a.to) - posicao(b.to))

  const mover = (to: string, delta: -1 | 1) => {
    const ordem = ordenados.map((i) => i.to)
    const de = ordem.indexOf(to), para = de + delta
    if (de < 0 || para < 0 || para >= ordem.length) return
    ;[ordem[de], ordem[para]] = [ordem[para], ordem[de]]
    salvar(chave, ordem)
  }

  return { ordenados, mover }
}
