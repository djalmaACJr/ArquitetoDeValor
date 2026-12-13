/** Acompanha um arrasto iniciado num pointerdown, até soltar ou o navegador cancelar (toque). */
export function arrastarPonteiro(mover: (e: PointerEvent) => void, fim?: () => void) {
  function encerrar() {
    window.removeEventListener('pointermove', mover)
    window.removeEventListener('pointerup', encerrar)
    window.removeEventListener('pointercancel', encerrar)
    fim?.()
  }
  window.addEventListener('pointermove', mover)
  window.addEventListener('pointerup', encerrar)
  window.addEventListener('pointercancel', encerrar)
}
