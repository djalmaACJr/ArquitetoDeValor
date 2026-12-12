import { useSyncExternalStore } from 'react'
import {
  subscribeSidebarEstilo, getSidebarEstiloSnapshot, setSidebarEstilo,
  ESTILOS_SIDEBAR,
} from '../lib/sidebarEstilo'
import type { EstiloSidebar } from '../lib/sidebarEstilo'

export function useSidebarEstilo() {
  const estilo = useSyncExternalStore(subscribeSidebarEstilo, getSidebarEstiloSnapshot)
  return { estilo, setEstilo: setSidebarEstilo }
}

export { ESTILOS_SIDEBAR }
export type { EstiloSidebar }
