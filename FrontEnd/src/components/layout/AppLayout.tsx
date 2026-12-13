import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation, Navigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Menu } from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import Sidebar from './Sidebar'
import NovidadesProventos from '../ui/NovidadesProventos'
import AvisoAnaliseRelatorio from '../ui/AvisoAnaliseRelatorio'
import AvisoAssembleiaFii from '../ui/AvisoAssembleiaFii'
import AvisoFiiMigracao from '../ui/AvisoFiiMigracao'
import AvisoPrazoAcao from '../ui/AvisoPrazoAcao'
import AvisoDataComProxima from '../ui/AvisoDataComProxima'
import AvisoAnuncioProvento from '../ui/AvisoAnuncioProvento'
import AvisoRevogacaoAgregado from '../ui/AvisoRevogacaoAgregado'
import AvisoAgregadoAceitou from '../ui/AvisoAgregadoAceitou'
import AvisoAgregadoSaiu from '../ui/AvisoAgregadoSaiu'
import AvisoConviteRecebido from '../ui/AvisoConviteRecebido'
import AvisosCronAdmin from '../ui/AvisosCronAdmin'
import AvisoFecharAba from '../ui/AvisoFecharAba'
import Arrastavel from '../ui/Arrastavel'
import GuardaModuloAgregado from '../ui/GuardaModuloAgregado'
import NotasRapidasFlutuante from '../ui/NotasRapidasFlutuante'
import AgendadorNotificacoes from '../ui/AgendadorNotificacoes'
import BotaoVoz from '../ui/BotaoVoz'
import { useContextoUserId, useEmEspacoDeAgregado } from '../../hooks/useEspacoAtivo'
import { prefetchLancamentosVizinhos } from '../../hooks/useLancamentos'
import { useMascotePreferido } from '../../hooks/useMascotePreferido'
import { useAutoLogout } from '../../hooks/useAutoLogout'
import { useSincronizarObjetivosDiario } from '../../hooks/useObjetivos'
import { useAuth } from '../../hooks/useAuth'
import { mesAtual } from '../../lib/utils'
import { sincronizarNotificacoes } from '../../lib/notificacoes'
import { setEscondeMascotePorScroll } from '../../lib/scrollMascote'

export default function AppLayout() {
  const qc = useQueryClient()
  const { session } = useAuth()
  const uid = session?.user?.id ?? null
  // Dono do espaço ativo (ou o próprio): a requisição leva o cabeçalho dele,
  // então o cache precisa usar a mesma chave.
  const uidEspaco = useContextoUserId()
  useEffect(() => { if (uid) void sincronizarNotificacoes(uid).catch(() => {}) }, [uid])
  const mainRef = useRef<HTMLElement>(null)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const location = useLocation()
  // Notificações e voz: só no app e só no próprio espaço.
  const recursosDoApp = !useEmEspacoDeAgregado() && Capacitor.isNativePlatform()
  const pathname = location.pathname
  const { primeiroAcesso } = useMascotePreferido()
  // Posição de scroll do <main> por entrada de histórico (location.key).
  const scrollPos = useRef<Map<string, number>>(new Map())
  // Chave da entrada de histórico ATUAL — atualizada de forma síncrona no
  // layout effect, ANTES de qualquer scroll programático, para o listener
  // sempre gravar na entrada certa (evita corromper a posição da página anterior).
  const chaveAtual = useRef(location.key)

  // Auto-logout: 5min no app nativo (segurança) / 15min no desktop (conveniência).
  const timeoutAutoLogout = Capacitor.isNativePlatform() ? 5 : 15
  useAutoLogout(timeoutAutoLogout)

  // Mantém o progresso de Objetivos (Renda Recorrente/Crescimento/Sonho) em
  // dia mesmo sem o usuário clicar em "Sincronizar" — no máximo 1x/dia aqui;
  // useObjetivoDetalhe sincroniza de novo sempre que a tela de detalhe abre.
  useSincronizarObjetivosDiario()

  // Fecha o menu mobile ao navegar (UX)
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMobileNavOpen(false) }, [pathname])

  // Pré-aquece o cache dos meses vizinhos ao mês atual logo após o login,
  // antes mesmo do usuário navegar para a tela de Lançamentos.
  useEffect(() => {
    if (!uidEspaco) return
    prefetchLancamentosVizinhos(qc, uidEspaco, mesAtual())
  }, [qc, uidEspaco])

  // ── Restauração de scroll do <main> ao voltar ───────────────────────
  // O <main> persiste entre rotas; ao abrir o detalhe e voltar, a página
  // filha remonta e a rolagem se perderia. Guardamos a posição de cada
  // entrada de histórico e a restauramos ao revisitá-la (voltar/avançar);
  // entrada inédita (navegação nova) começa no topo.
  //
  // Listener ÚNICO (montado uma vez) que grava sempre na chave ATUAL via ref
  // — assim um scroll programático (restauração) nunca grava na página errada.
  useEffect(() => {
    const main = mainRef.current
    if (!main) return
    const onScroll = () => {
      scrollPos.current.set(chaveAtual.current, main.scrollTop)
      // No Android, some com o mascote (dica/tutorial) assim que a página
      // rola um pouco — ele ocupa espaço demais numa tela pequena. Volta a
      // aparecer só perto do topo.
      if (Capacitor.isNativePlatform()) {
        setEscondeMascotePorScroll(main.scrollTop > 24)
      }
    }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => main.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    chaveAtual.current = location.key          // síncrono, antes de mexer no scroll
    const main = mainRef.current
    if (!main) return
    // Posição conhecida da entrada (revisita) → restaura; inédita → topo (0).
    const alvo = scrollPos.current.get(location.key) ?? 0
    if (alvo === 0) { main.scrollTop = 0; return }

    // O conteúdo costuma pintar depois (react-query/charts): páginas pesadas
    // (ex.: Investimentos) mostram um spinner curto enquanto refazem fetch e
    // só então crescem. Um número fixo de frames não basta — se o fetch passa
    // de ~1s a restauração desistia com a página ainda curta e o scroll era
    // clipado para 0. Em vez disso, reaplicamos a posição assim que a altura
    // comportar o alvo, observando o crescimento do conteúdo.
    let cancelado = false
    const tentar = () => {
      if (cancelado) return false
      if (main.scrollHeight - main.clientHeight >= alvo) {
        main.scrollTop = alvo
        return true
      }
      return false
    }
    if (tentar()) return

    const ro = new ResizeObserver(() => { if (tentar()) finalizar() })
    ro.observe(main.firstElementChild ?? main)
    // Janela de segurança: para de tentar após alguns segundos (conteúdo pode
    // ter encolhido legitimamente — ex.: menos ativos do que antes).
    const timer = window.setTimeout(() => { tentar(); finalizar() }, 3000)
    function finalizar() { cancelado = true; ro.disconnect(); window.clearTimeout(timer) }
    return finalizar
  }, [location.key])

  // ── Delegação de scroll para ↑ / ↓ / PageUp / PageDown / Home / End ───
  //
  // O scroll real está em <main> (porque a sidebar é fixa via h-screen no
  // container). O <body> não rola, então as teclas verticais "não fazem
  // nada" quando o foco está fora de algum scrollable.
  //
  // Esta delegação intercepta as teclas no nível do document e rola o
  // <main> programaticamente — mas só se a tecla NÃO foi tratada por
  // algum elemento focado já scrollable (input, textarea, dropdown
  // aberto, etc.).
  useEffect(() => {
    function eDescendenteScrollavel(el: Element | null, ate: Element | null): boolean {
      let n: Element | null = el
      while (n && n !== ate) {
        const overflowY = getComputedStyle(n).overflowY
        if ((overflowY === 'auto' || overflowY === 'scroll') && n.scrollHeight > n.clientHeight) {
          return true
        }
        n = n.parentElement
      }
      return false
    }
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName
      if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const main = mainRef.current
      if (!main) return
      // Se o foco está dentro de algum container scrollável (que não é o
      // próprio <main>), o browser já cuida — não interfere.
      if (eDescendenteScrollavel(e.target as Element, main)) return

      const passoLinha = 60
      switch (e.key) {
        case 'ArrowUp':   main.scrollBy({ top: -passoLinha,         behavior: 'smooth' }); e.preventDefault(); break
        case 'ArrowDown': main.scrollBy({ top:  passoLinha,         behavior: 'smooth' }); e.preventDefault(); break
        case 'PageUp':    main.scrollBy({ top: -main.clientHeight * 0.9, behavior: 'smooth' }); e.preventDefault(); break
        case 'PageDown':  main.scrollBy({ top:  main.clientHeight * 0.9, behavior: 'smooth' }); e.preventDefault(); break
        case 'Home':      if (!e.ctrlKey) return; main.scrollTo({ top: 0, behavior: 'smooth' }); e.preventDefault(); break
        case 'End':       if (!e.ctrlKey) return; main.scrollTo({ top: main.scrollHeight, behavior: 'smooth' }); e.preventDefault(); break
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Atalho global de tutorial: F1 abre o tour da página atual.
  // Funciona em qualquer lugar do app (mesmo dentro de inputs).
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent('av-abrir-tutorial'))
      }
    }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [])

  // Primeiro acesso: redireciona pra tela de apresentação dos mascotes.
  // `primeiroAcesso === undefined` significa "ainda carregando do banco" —
  // espera (não redireciona, evita flicker).
  if (primeiroAcesso === true) {
    return <Navigate to="/apresentacao" replace/>
  }

  return (
    <div className="app-shell flex flex-col md:flex-row h-[100svh] min-h-[100svh]" style={{ background: 'var(--bg-page)' }}>
      {/* Topbar — só no mobile */}
      <header className="md:hidden flex items-center gap-3 px-3 h-14 bg-av-dark border-b border-blue-400/15 flex-shrink-0 z-30">
        <button
          onClick={() => setMobileNavOpen(true)}
          aria-label="Abrir menu"
          className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
        >
          <Menu size={20}/>
        </button>
        <p className="text-[15px] font-semibold text-white">Arquiteto de Valor</p>
      </header>

      <Sidebar mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} />

      <main ref={mainRef} className="app-main flex-1 overflow-auto min-w-0">
        <GuardaModuloAgregado>
          <Outlet />
        </GuardaModuloAgregado>
      </main>

      {/* Avisos de login empilhados no canto inferior direito — wrapper com
          pointer-events-none pra não bloquear cliques no espaço vazio entre
          os cards; cada card reativa pointer-events-auto em si mesmo. */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col-reverse gap-3 pointer-events-none">
        {/* Prazos que exigem ação: primeiro da pilha (fica mais perto do canto) */}
        <Arrastavel><AvisoPrazoAcao /></Arrastavel>
        {/* Proventos provisionados pelo job BRL (já mostra a Data COM quando a fonte tem) */}
        <Arrastavel><NovidadesProventos /></Arrastavel>
        {/* Análises de relatórios gerenciais de FII ainda não lidas */}
        <Arrastavel><AvisoAnaliseRelatorio /></Arrastavel>
        {/* Assembleias de FIIs convocadas (ainda não lidas) */}
        <Arrastavel><AvisoAssembleiaFii /></Arrastavel>
        {/* FII da carteira em liquidação / fusão / troca de código (alerta especial) */}
        <Arrastavel><AvisoFiiMigracao /></Arrastavel>
        {/* Ativos da carteira com Data COM próxima (próximos dias) */}
        <Arrastavel><AvisoDataComProxima /></Arrastavel>
        {/* Anúncio de remuneração (CVM) de ação da carteira que não virou projeção (texto ambíguo) */}
        <Arrastavel><AvisoAnuncioProvento /></Arrastavel>
        {/* Algum dono revogou meu acesso de agregado desde a última vez que vi */}
        <Arrastavel><AvisoRevogacaoAgregado /></Arrastavel>
        {/* Dono: alguém aceitou meu convite de compartilhamento */}
        <Arrastavel><AvisoAgregadoAceitou /></Arrastavel>
        {/* Dono: um agregado saiu por conta própria */}
        <Arrastavel><AvisoAgregadoSaiu /></Arrastavel>
        {/* Convidado: convite de agregado pendente de resposta */}
        <Arrastavel><AvisoConviteRecebido /></Arrastavel>
        {/* Aviso de login (só admin): cron com falha, inclusive falhas que nem
            chegaram a invocar a Edge Function (pg_cron/pg_net). Achado real: ficava
            sozinho em `bottom-4 left-4`, exatamente embaixo da Sidebar (z-[60] vence
            o z-50 dele) — movido pra dentro da mesma pilha do canto direito. */}
        <Arrastavel><AvisosCronAdmin /></Arrastavel>
      </div>
      {/* Modal de decisão ao expirar por inatividade nesta aba (ver useAutoLogout) */}
      <AvisoFecharAba />
      <NotasRapidasFlutuante />
      {recursosDoApp && <><AgendadorNotificacoes /><BotaoVoz /></>}
    </div>
  )
}
