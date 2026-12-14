// Painel de notas rápidas: um só para o app (montado no AppLayout), aberto de
// qualquer lugar. Guarda a posição do botão no momento do clique, então o
// painel não depende de o botão continuar na tela (menu que fecha).
import { useSyncExternalStore } from 'react'

export type ModoNotas = 'ambos' | 'nova' | 'lista'

/** O que o posicionamento do painel precisa saber sobre o botão que o abriu. */
export type AncoraPainel = Pick<HTMLElement, 'getBoundingClientRect' | 'contains'>

export interface PedidoNotas { modo: ModoNotas; ancora: { current: AncoraPainel | null }; notaId?: string }

let pedido: PedidoNotas | null = null
const ouvintes = new Set<() => void>()

function publicar(novo: PedidoNotas | null) {
  pedido = novo
  ouvintes.forEach(o => o())
}

/** `notaId`: mostra só essa nota (vinda da busca). */
export function abrirNotas(modo: ModoNotas, botao: HTMLElement, notaId?: string) {
  const rect = botao.getBoundingClientRect()
  publicar({ modo, notaId, ancora: { current: { getBoundingClientRect: () => rect, contains: () => false } } })
}

export function fecharNotas() { publicar(null) }

export function usePedidoNotas(): PedidoNotas | null {
  return useSyncExternalStore(
    o => { ouvintes.add(o); return () => { ouvintes.delete(o) } },
    () => pedido,
  )
}
