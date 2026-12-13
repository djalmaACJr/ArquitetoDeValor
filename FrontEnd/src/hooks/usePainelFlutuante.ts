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
import type { AncoraPainel } from '../lib/notasPainel'

export interface PainelFlutuante {
  botaoRef: RefObject<HTMLButtonElement | null>
  painelRef: RefObject<HTMLDivElement | null>
  /** true quando o último mousedown aconteceu dentro do botão ou do painel. */
  temControleRef: RefObject<boolean>
  /** Posição do painel já num style, oculto até a 1ª medição. */
  estiloPainel: CSSProperties
}

export function usePainelFlutuante(
  aberto: boolean,
  /** Elemento a usar como referência de posição no lugar do próprio
      `botaoRef` — para um painel aberto por um controle externo (ex.: item
      de um menu) que não é, ele mesmo, o botão flutuante do widget. */
  ancoraExterna?: RefObject<AncoraPainel | null>,
  /** Se informado, o painel fecha com clique fora ou Escape. */
  onFechar?: () => void,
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

  useEffect(() => {
    if (!aberto || !onFechar) return
    const fechar = onFechar
    function aoClicarFora(e: MouseEvent) {
      const alvo = e.target as Node
      if (painelRef.current?.contains(alvo) || botaoRef.current?.contains(alvo) || ancoraExterna?.current?.contains(alvo)) return
      // A calculadora embutida desenha o teclado num portal próprio, fora do painel.
      if (alvo instanceof Element && alvo.closest('[data-calc-widget]')) return
      // Salva o que estiver sendo editado no painel: desmontar não dispara onBlur.
      const foco = document.activeElement
      if (foco instanceof HTMLElement && painelRef.current?.contains(foco)) foco.blur()
      fechar()
    }
    // Escape já tratado (cancelar edição, fechar a calculadora) não fecha o painel.
    function aoTeclar(e: KeyboardEvent) { if (e.key === 'Escape' && !e.defaultPrevented) fechar() }
    window.addEventListener('mousedown', aoClicarFora, true)
    window.addEventListener('keydown', aoTeclar)
    return () => {
      window.removeEventListener('mousedown', aoClicarFora, true)
      window.removeEventListener('keydown', aoTeclar)
    }
  }, [aberto, ancoraExterna, onFechar])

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
    const posicionar = () => {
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
    }
    posicionar()
    // O painel cresce depois de aberto (ex.: notas chegando da API). Só até a
    // primeira interação: daí em diante, mexer nele de lugar atrapalharia.
    const observador = new ResizeObserver(posicionar)
    observador.observe(painel)
    const parar = () => observador.disconnect()
    window.addEventListener('pointerdown', parar, true)
    window.addEventListener('keydown', parar, true)
    return () => {
      parar()
      window.removeEventListener('pointerdown', parar, true)
      window.removeEventListener('keydown', parar, true)
    }
  }, [aberto, ancoraExterna])

  const estiloPainel: CSSProperties = posPainel
    ? { position: 'fixed', left: posPainel.left, top: posPainel.top }
    : { position: 'fixed', left: 0, top: 0, visibility: 'hidden' }

  return { botaoRef, painelRef, temControleRef, estiloPainel }
}
