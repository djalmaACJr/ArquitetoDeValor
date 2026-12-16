// src/lib/tamanhoFonte.ts
//
// Acessibilidade: tamanho da fonte. Preferência local ao aparelho, SEPARADA por
// tipo de uso — PC, celular (navegador de toque) e app Android — porque o mesmo
// tamanho não serve nos três (tela, distância e toque diferem). Mesmo padrão de
// `sidebarEstilo.ts`: store fora do React + `useSyncExternalStore`
// (hooks/useTamanhoFonte), sem backend nem clientCache.
//
// Aplicação: define `--fonte-escala` no <html>. O plugin do PostCSS
// (postcss.config.js) reescreve todo `font-size` em px/rem do CSS para
// `calc(<valor> * var(--fonte-escala, 1))`; só o TEXTO escala. (Não se usa `zoom`
// no <html>: ele quebra vh/vw, painéis `fixed` posicionados por JS e dropdowns
// em portal.) `font-size` inline em React deve usar `fonte(px)` abaixo.
import { Capacitor } from '@capacitor/core'

export type ContextoFonte = 'pc' | 'celular' | 'app'

export const ROTULO_CONTEXTO: Record<ContextoFonte, string> = {
  pc: 'Computador',
  celular: 'Celular (navegador)',
  app: 'Aplicativo Android',
}

/** Percentuais disponíveis (100 = tamanho original). */
export const NIVEIS_FONTE = [85, 100, 115, 130, 150] as const
export const NIVEL_PADRAO = 100

const CHAVES: Record<ContextoFonte, string> = {
  pc: 'arqvalor:fonte-pc',
  celular: 'arqvalor:fonte-celular',
  app: 'arqvalor:fonte-app',
}

/** `font-size` inline que acompanha a escala: `style={{ fontSize: fonte(14) }}`. */
export function fonte(px: number): string {
  return `calc(${px}px * var(--fonte-escala, 1))`
}

export function detectarContextoFonte(): ContextoFonte {
  if (Capacitor.isNativePlatform()) return 'app'
  if (typeof window !== 'undefined' && window.matchMedia?.('(hover: none) and (pointer: coarse)').matches) {
    return 'celular'
  }
  return 'pc'
}

function nivelValido(v: number): boolean {
  return (NIVEIS_FONTE as readonly number[]).includes(v)
}

function lerStorage(ctx: ContextoFonte): number {
  if (typeof window === 'undefined') return NIVEL_PADRAO
  try {
    const n = Number(window.localStorage.getItem(CHAVES[ctx]))
    return nivelValido(n) ? n : NIVEL_PADRAO
  } catch {
    return NIVEL_PADRAO
  }
}

const contexto = detectarContextoFonte()
let nivel = lerStorage(contexto)

function aplicar() {
  if (typeof document === 'undefined') return
  const el = document.documentElement
  // 100% remove a variável de vez (o CSS cai no fallback 1).
  if (nivel === NIVEL_PADRAO) el.style.removeProperty('--fonte-escala')
  else el.style.setProperty('--fonte-escala', String(nivel / 100))
}
aplicar()

const listeners = new Set<() => void>()

export function subscribeTamanhoFonte(cb: () => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

export function getTamanhoFonteSnapshot(): number {
  return nivel
}

export function getContextoFonte(): ContextoFonte {
  return contexto
}

export function setTamanhoFonte(novo: number): void {
  if (!nivelValido(novo) || novo === nivel) return
  nivel = novo
  try { window.localStorage.setItem(CHAVES[contexto], String(novo)) } catch { /* só em memória */ }
  aplicar()
  for (const l of listeners) l()
}
