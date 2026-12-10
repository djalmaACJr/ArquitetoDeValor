// Botão flutuante que pode ser arrastado; a posição fica salva neste aparelho.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'

interface Posicao { x: number; y: number }
const MARGEM = 8
const TOPO = 48 // barra de status do Android
const ARRASTE_MINIMO = 8 // abaixo disso é toque, não arraste

function ler(chave: string): Posicao | null {
  try {
    const p = JSON.parse(localStorage.getItem(chave) ?? 'null')
    return Number.isFinite(p?.x) && Number.isFinite(p?.y) ? { x: p.x, y: p.y } : null
  } catch { return null }
}

const entre = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max))
const dentroDaTela = (p: Posicao, tamanho: number): Posicao => ({
  x: entre(p.x, MARGEM, window.innerWidth - tamanho - MARGEM),
  y: entre(p.y, TOPO, window.innerHeight - tamanho - MARGEM),
})

export function useBotaoArrastavel(chave: string, tamanho: number) {
  const [posicao, setPosicao] = useState(() => ler(chave))
  const [, setTela] = useState(0)
  const gesto = useRef<{ px: number; py: number; x: number; y: number; arrastou: boolean } | null>(null)
  const arrastado = useRef(false)

  // Girar o aparelho ou abrir o teclado muda o espaço disponível.
  useEffect(() => {
    const ajustar = () => setTela((n) => n + 1)
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  }, [])

  const visivel = posicao && dentroDaTela(posicao, tamanho)
  const estilo: CSSProperties = visivel
    ? { left: visivel.x, top: visivel.y, touchAction: 'none' }
    : { right: 16, bottom: 96, touchAction: 'none' }

  const eventos = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect()
      arrastado.current = false
      gesto.current = { px: e.clientX, py: e.clientY, x: r.left, y: r.top, arrastou: false }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const g = gesto.current
      if (!g) return
      const dx = e.clientX - g.px, dy = e.clientY - g.py
      if (!g.arrastou && Math.hypot(dx, dy) < ARRASTE_MINIMO) return
      g.arrastou = true
      setPosicao(dentroDaTela({ x: g.x + dx, y: g.y + dy }, tamanho))
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const g = gesto.current
      gesto.current = null
      if (!g?.arrastou) return
      arrastado.current = true
      const fim = dentroDaTela({ x: g.x + e.clientX - g.px, y: g.y + e.clientY - g.py }, tamanho)
      setPosicao(fim)
      localStorage.setItem(chave, JSON.stringify(fim))
    },
    onPointerCancel: () => { gesto.current = null },
  }

  /** true se o clique que veio agora foi o fim de um arraste. */
  const foiArraste = () => { const r = arrastado.current; arrastado.current = false; return r }

  return { estilo, eventos, foiArraste }
}
