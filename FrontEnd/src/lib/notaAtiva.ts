// "Nota ativa": a textarea que recebe o resultado da calculadora flutuante
// (post-it de um mural ou nota rápida).
import type { Dispatch, RefObject, SetStateAction } from 'react'

export interface NotaAtivaHandle { inserir: (texto: string) => void }

/** Insere no cursor (ou sobre a seleção) e devolve o foco logo depois do trecho. */
export function inserirNoCursor(
  ref: RefObject<HTMLTextAreaElement | null>,
  setTexto: Dispatch<SetStateAction<string>>,
  texto: string,
) {
  const el = ref.current
  if (!el) { setTexto(t => t + texto); return }
  const inicio = el.selectionStart ?? el.value.length
  const fim = el.selectionEnd ?? inicio
  setTexto(t => t.slice(0, inicio) + texto + t.slice(fim))
  requestAnimationFrame(() => {
    el.focus()
    const pos = inicio + texto.length
    el.setSelectionRange(pos, pos)
  })
}

export function textoSelecionado(el: HTMLTextAreaElement | null): string {
  return el ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0) : ''
}
