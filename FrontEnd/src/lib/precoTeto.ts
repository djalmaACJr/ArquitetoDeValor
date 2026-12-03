// Preço Teto (Bazin): dividendo anual médio por ação ÷ 6% (yield mínimo).
// Única fonte da conta, usada pela lista e pela página do ativo.
const YIELD_MINIMO = 0.06

export function precoTetoBazin(dpaMedio: number | string | null | undefined): number | null {
  const dpa = Number(dpaMedio ?? 0)
  return dpa > 0 ? dpa / YIELD_MINIMO : null
}
