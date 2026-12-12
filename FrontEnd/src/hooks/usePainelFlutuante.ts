// src/hooks/usePainelFlutuante.ts
// Lógica compartilhada por widgets flutuantes com um botão arrastável +
// painel que abre ao lado dele (CalculadoraFlutuante, NotasRapidasFlutuante):
// posiciona o painel do lado do botão que tiver espaço (sem nascer por cima
// do próprio botão nem estourar a viewport) e rastreia se o ÚLTIMO clique
// aconteceu dentro do widget — necessário porque esses widgets nunca tiram o
// foco de uma textarea/input em edição em outra parte da página (de
// propósito, pra não fechar/salvar essa edição), o que tornaria
// `document.activeElement` sozinho incapaz de dizer se o teclado físico
// deveria ir para o widget ou para o campo que continua focado.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

export interface PainelFlutuante {
  botaoRef: RefObject<HTMLButtonElement | null>
  painelRef: RefObject<HTMLDivElement | null>
  posPainel: { left: number; top: number } | null
  /** true quando o último mousedown aconteceu dentro do botão ou do painel. */
  temControleRef: RefObject<boolean>
  /** `posPainel` já resolvido num style, com fallback oculto antes da 1ª medição. */
  estiloPainel: CSSProperties
}

export function usePainelFlutuante(
  aberto: boolean,
  /** Elemento a usar como referência de posição no lugar do próprio
      `botaoRef` — para um painel aberto por um controle externo (ex.: item
      de um menu) que não é, ele mesmo, o botão flutuante do widget. */
  ancoraExterna?: RefObject<HTMLElement | null>,
): PainelFlutuante {
  const botaoRef  = useRef<HTMLButtonElement>(null)
  const painelRef = useRef<HTMLDivElement>(null)
  const [posPainel, setPosPainel] = useState<{ left: number; top: number } | null>(null)
  const temControleRef = useRef(false)

  useEffect(() => {
    function aoClicar(e: MouseEvent) {
      const alvo = e.target as Node
      temControleRef.current = !!(
        painelRef.current?.contains(alvo) || botaoRef.current?.contains(alvo) || ancoraExterna?.current?.contains(alvo)
      )
    }
    window.addEventListener('mousedown', aoClicar, true)
    return () => window.removeEventListener('mousedown', aoClicar, true)
  }, [ancoraExterna])

  // `useLayoutEffect` corrige a posição antes do navegador pintar o quadro,
  // então não dá pra ver o painel "nascer" no lugar errado e só depois mudar.
  // Ao fechar, não zera `posPainel` (evitaria setState incondicional no topo
  // do efeito) — sem problema: o painel só é renderizado com `aberto` true, e
  // a reabertura recalcula a posição aqui mesmo, antes do navegador pintar.
  useLayoutEffect(() => {
    if (!aberto) { temControleRef.current = false; return }
    const btn = ancoraExterna?.current ?? botaoRef.current
    const painel = painelRef.current
    if (!btn || !painel) return
    const b = btn.getBoundingClientRect()
    const p = painel.getBoundingClientRect()
    const margem = 8
    const top = window.innerHeight - b.bottom >= p.height + margem
      ? b.bottom + 8
      : b.top - p.height - 8
    const left = window.innerWidth - b.right >= p.width
      ? b.left
      : b.right - p.width
    setPosPainel({
      left: Math.min(Math.max(left, margem), window.innerWidth - p.width - margem),
      top: Math.min(Math.max(top, margem), window.innerHeight - p.height - margem),
    })
  }, [aberto, ancoraExterna])

  const estiloPainel: CSSProperties = posPainel
    ? { position: 'fixed', left: posPainel.left, top: posPainel.top }
    : { position: 'fixed', left: 0, top: 0, visibility: 'hidden' }

  return { botaoRef, painelRef, posPainel, temControleRef, estiloPainel }
}
