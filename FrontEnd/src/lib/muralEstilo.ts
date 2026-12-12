import type { CSSProperties } from 'react'

// Fundo do quadro (apenas CSS, sem imagem): pontos sutis sobre um gradiente
// de profundidade — onde as colunas (fitadas) e os post-its (pinados) vivem.
// Usa as variáveis CSS do tema ativo (`--bg-page`/`--bg-elevated`/
// `--border-subtle`/`--border-faint`/`--tint-1`/`--tint-2`, definidas em
// `styles/globals.css`) em vez de hex fixo — isso faz o quadro refletir o
// mentor/tema escolhido em Perfil (cada família tem seu próprio tom: marrom
// no Conselheiro, rosa na Arquiteta, roxo no Mago Gato, verde na Raposa)
// automaticamente, sem lógica própria de mascote aqui. Compartilhado entre o
// board manual (MuralDetalhePage) e o automático (MuralAgendaPage) — fica
// num módulo próprio (em vez de exportado de uma página) porque páginas só
// podem exportar componentes sem quebrar o fast refresh do Vite.
export const FUNDO_MURAL: CSSProperties = {
  background: 'var(--bg-page)',
  backgroundImage: `
    radial-gradient(circle at 10% 20%, var(--tint-2) 0 1.4px, transparent 1.4px),
    radial-gradient(circle at 55% 65%, var(--tint-1) 0 1.4px, transparent 1.4px),
    radial-gradient(circle at 80% 15%, var(--border-subtle) 0 1.6px, transparent 1.6px),
    radial-gradient(circle at 30% 85%, var(--border-faint) 0 1.4px, transparent 1.4px),
    linear-gradient(135deg, var(--bg-elevated), var(--bg-page))
  `,
  backgroundSize: '22px 22px, 28px 28px, 26px 26px, 24px 24px, 100% 100%',
  boxShadow: 'inset 0 0 60px rgba(0,0,0,0.25)',
}
