import { useMemo } from 'react'
import { Capacitor } from '@capacitor/core'
import MascoteDica from './MascoteDica'
import { useMascotePreferido } from '../../hooks/useMascotePreferido'
import { escolherDica } from '../../lib/conteudoMascotes'

// Dica do mascote compartilhada entre as páginas de nível superior do módulo
// de Investimentos (Painel, Meus ativos, Destaques, Proventos, Extrato,
// Conselho, Relatórios, Imposto de Renda, Configurações).
//
// Até a v12.0 este componente também renderizava a nav de abas horizontal —
// movida pra Sidebar (trilha de ícones + painel do módulo Investimentos),
// pra não duplicar a navegação em dois lugares. Mantido com o mesmo nome e
// mesmo uso (`<InvestimentosNav/>`) nas 10 páginas que o importam, só pra
// não precisar tocar em cada uma — hoje ele é só a dica.
export default function InvestimentosNav() {
  const { mascote } = useMascotePreferido()
  // Mesmo padrão de "usar o mentor" do Dashboard/Relatórios: avatar + balão
  // de dica (MascoteDica) que abre o chat ao clicar — não uma aba de texto
  // nem um ícone mudo. Sorteada 1x por montagem (troca ao navegar entre as
  // páginas do módulo, como nas demais telas do app).
  //
  // Dica "de bolso" (1 frase) no app Android e no navegador em
  // celular/tablet — o balão compacto não tem espaço pra uma dica longa
  // nesses tamanhos de tela. O navegador desktop usa qualquer dica (mesmo
  // breakpoint md do Tailwind, ver RelatoriosPage.tsx).
  const dica = useMemo(() => {
    const apenasCurtas = Capacitor.isNativePlatform() || window.matchMedia('(max-width: 767px)').matches
    return escolherDica(mascote, 'investimento', { apenasCurtas })
  }, [mascote])

  return (
    <div className="sticky top-0 z-20 pt-1 pb-3 mb-4 border-b border-white/10"
      style={{ background: 'var(--bg-page, #0d1220)' }} data-tutorial="investimentos-nav">
      <MascoteDica nome={mascote} pose={dica.pose} texto={dica.texto} size={44} />
    </div>
  )
}
