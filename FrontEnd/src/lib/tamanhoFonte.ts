// src/lib/tamanhoFonte.ts
//
// Acessibilidade: tamanho da fonte (zoom da interface). Preferência local ao
// aparelho, SEPARADA por tipo de uso — PC, celular (navegador de toque) e
// app Android — porque o mesmo tamanho não serve nos três (tela, distância e
// toque diferem). Mesmo padrão de `sidebarEstilo.ts`: store fora do React +
// `useSyncExternalStore` (hooks/useTamanhoFonte), sem backend nem clientCache.
//
// Aplicação: o app usa tamanhos em px (`text-[15px]`…), então mexer no
// font-size da raiz não escalaria nada; usa-se `zoom` no <html>, que amplia
// texto, ícones e espaçamentos juntos (layout continua proporcional).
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
  // 100% remove o zoom de vez, para não afetar nada de quem não usa o recurso.
  document.documentElement.style.zoom = nivel === NIVEL_PADRAO ? '' : String(nivel / 100)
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
