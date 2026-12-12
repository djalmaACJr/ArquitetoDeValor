// src/lib/sidebarEstilo.ts
//
// Estilo de navegação da Sidebar — preferência puramente visual e local ao
// aparelho (mesmo critério de `arqvalor:sidebar-collapsed`/`-modulo-ativo`
// em Sidebar.tsx: não entra em `clientCache.ts` nem é sincronizada com o
// backend, já que não é dado do usuário). Store fora do React (mesmo padrão
// de `espacoAtivo.ts`) porque tanto a Sidebar quanto a seção de preferências
// em PerfilPage precisam ler/mudar o mesmo valor ao vivo, sem reload — daí
// o publish/subscribe pra `useSyncExternalStore` (ver `useSidebarEstilo`).
export type EstiloSidebar = 'trilha' | 'abas' | 'secoes' | 'antigo'

export const ESTILOS_SIDEBAR: { id: EstiloSidebar; titulo: string; descricao: string }[] = [
  {
    id: 'trilha',
    titulo: 'Trilha de ícones',
    descricao: 'Faixa estreita de ícones na borda esquerda alterna entre Orçamento e Portfólio (padrão).',
  },
  {
    id: 'abas',
    titulo: 'Abas no topo',
    descricao: 'Abas Orçamento/Portfólio no topo do menu alternam a lista de itens abaixo.',
  },
  {
    id: 'secoes',
    titulo: 'Seções com cabeçalho',
    descricao: 'Lista única e rolável, dividida em blocos recolhíveis por módulo — tudo visível sem clicar.',
  },
  {
    id: 'antigo',
    titulo: 'Lista única',
    descricao: 'Todos os itens numa lista só, sem separação por módulo — como era antes da versão 12.0.',
  },
]

const CHAVE = 'arqvalor:sidebar-estilo-nav'
const PADRAO: EstiloSidebar = 'trilha'

function ehEstiloValido(v: string | null): v is EstiloSidebar {
  return ESTILOS_SIDEBAR.some(e => e.id === v)
}

function lerStorage(): EstiloSidebar {
  if (typeof window === 'undefined') return PADRAO
  const v = window.localStorage.getItem(CHAVE)
  return ehEstiloValido(v) ? v : PADRAO
}

let estado: EstiloSidebar = lerStorage()
const listeners = new Set<() => void>()
function notificar() { for (const l of listeners) l() }

export function subscribeSidebarEstilo(cb: () => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

// getSnapshot precisa devolver referência estável enquanto nada muda (regra
// do useSyncExternalStore) — `estado` é um primitivo, então basta devolvê-lo.
export function getSidebarEstiloSnapshot(): EstiloSidebar {
  return estado
}

export function setSidebarEstilo(estilo: EstiloSidebar): void {
  if (estado === estilo) return
  estado = estilo
  try { window.localStorage.setItem(CHAVE, estilo) } catch { /* storage indisponível — segue só em memória */ }
  notificar()
}
