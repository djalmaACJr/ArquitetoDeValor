import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, List, CreditCard, Tag, Target,
  ArrowLeftRight, FileText, Moon, Sun, LogOut,
  ChevronLeft, ChevronRight, ChevronDown, Settings, GitCompare, Repeat2, TrendingUp, X,
  Receipt, Calculator, CalendarClock, Newspaper, Scale, ArrowUp, ArrowDown, ArrowUpDown,
  Wallet, Sparkles, Trophy, Coins, ListFilter, Users, FileSearch, Landmark, Wrench,
  StickyNote,
} from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'
import { useAuth } from '../../hooks/useAuth'
import { useUsuarioPerfil } from '../../hooks/useUsuarioPerfil'
import AppVersion from '../ui/AppVersion'
import ContagemLogout from '../ui/ContagemLogout'
import SeletorEspaco from '../ui/SeletorEspaco'
import { useOrdemMenu } from '../../hooks/useOrdemMenu'
import { useModulosLiberados } from '../../hooks/useModulosLiberados'
import { useSidebarEstilo } from '../../hooks/useSidebarEstilo'
import { useEmEspacoDeAgregado } from '../../hooks/useEspacoAtivo'
import NotasRapidasFlutuante from '../ui/NotasRapidasFlutuante'
import type { ModuloAgregado } from '../../hooks/useAgregados'

const Logo = () => (
  <svg width="36" height="36" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
    <path d="M32,10 L14,50" fill="none" stroke="#4da6ff" strokeWidth="4" strokeLinecap="round"/>
    <path d="M32,10 L50,50" fill="none" stroke="#4da6ff" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="32" cy="10" r="3.5" fill="#4da6ff"/>
    <polyline points="14,50 26,38 38,42 50,26"
      fill="none" stroke="#00c896" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="50" cy="26" r="4.5" fill="#f0b429"/>
  </svg>
)

// ── Componente reutilizável de ícone de conta ─────────────
// Exportado para uso em DashboardPage e ContasPage
export function IconeConta({
  icone, cor, size = 'md',
}: {
  icone?: string | null
  cor?:   string | null
  size?:  'sm' | 'md' | 'lg'
}) {
  const dims  = { sm: 'w-5 h-5', md: 'w-8 h-8', lg: 'w-10 h-10' }[size]
  const texto = { sm: 'text-xs',  md: 'text-sm',  lg: 'text-lg'  }[size]
  const bg    = cor ? `${cor}20` : 'rgba(77,166,255,0.12)'
  const isUrl = !!(icone?.startsWith('http') || icone?.startsWith('/') || icone?.startsWith('data:'))

  return (
    <div
      className={`${dims} rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden`}
      style={{ background: bg }}
    >
      {isUrl ? (
        <img
          src={icone!}
          alt=""
          className="w-full h-full object-contain p-[3px]"
          onError={e => {
            const img = e.target as HTMLImageElement
            img.style.display = 'none'
            img.parentElement!.textContent = '🏦'
          }}
        />
      ) : (
        <span className={texto}>{icone || '🏦'}</span>
      )}
    </div>
  )
}

interface NavChild {
  to:    string
  icon:  React.ReactNode
  label: string
}
interface NavItem {
  to:       string
  icon:     React.ReactNode
  label:    string
  soon?:    boolean
  /** Força `end` no NavLink — precisa quando `to` é prefixo de outras rotas
   * do mesmo grupo (ex.: `/investimentos` é prefixo de `/investimentos/ativos`). */
  end?:     boolean
  children?: NavChild[]
}

// `modulo`: módulo de agregado exigido pelo item — oculto em "Conta de Fulano"
// quando o dono não liberou (ver useModulosLiberados).
//
// Separados por módulo do app (ModuloApp) — cada um vira uma "página" da
// trilha de ícones (ModuloRail, estilo VS Code; ModuloRailColapsado quando a
// sidebar está recolhida). 'ferramentas' (Gerenciar dados/Importação de
// fatura/Calculadoras) é tratado como um 3º módulo, não mais um grupo
// dentro de Orçamento — os itens servem os dois outros módulos por igual
// (Calculadoras, por ex., não é exclusiva de nenhum), então ganham espaço
// próprio em vez de ficar "hospedados" dentro de um dos dois.
type ModuloApp = 'financeiro' | 'investimentos' | 'ferramentas' | 'murais'

const navPrincipalFinanceiro: (NavItem & { modulo: ModuloAgregado })[] = [
  { to: '/',            icon: <LayoutDashboard size={15}/>, label: 'Orçamento', modulo: 'EXTRATO'   },
  { to: '/lancamentos', icon: <List size={15}/>,            label: 'Extratos',         modulo: 'EXTRATO'   },
  { to: '/objetivos',   icon: <Target size={15}/>,          label: 'Objetivos',        modulo: 'OBJETIVOS' },
]
// Espelha os itens que viviam na InvestimentosNav (nav sticky horizontal,
// compartilhada entre as páginas do módulo) — movidos pra cá a pedido do
// usuário. InvestimentosNav continua existindo só pela dica do mascote
// (ver components/ui/InvestimentosNav.tsx), sem a lista de abas.
const navPrincipalInvestimentos: (NavItem & { modulo: ModuloAgregado })[] = [
  { to: '/investimentos',               icon: <LayoutDashboard size={15}/>, label: 'Portfólio',           modulo: 'INVESTIMENTOS', end: true },
  { to: '/investimentos/ativos',        icon: <Wallet size={15}/>,          label: 'Meus ativos',      modulo: 'INVESTIMENTOS' },
  { to: '/investimentos/destaques',     icon: <Trophy size={15}/>,          label: 'Destaques',        modulo: 'INVESTIMENTOS' },
  { to: '/investimentos/dividendos',    icon: <Coins size={15}/>,           label: 'Proventos',        modulo: 'INVESTIMENTOS' },
  { to: '/investimentos/extrato',       icon: <ListFilter size={15}/>,      label: 'Extrato',          modulo: 'INVESTIMENTOS' },
  { to: '/investimentos/conselho',      icon: <Users size={15}/>,           label: 'Conselho',         modulo: 'INVESTIMENTOS' },
  { to: '/investimentos/relatorios',    icon: <FileSearch size={15}/>,      label: 'Relatórios',       modulo: 'INVESTIMENTOS' },
  { to: '/investimentos/imposto-renda', icon: <Landmark size={15}/>,        label: 'Imposto de Renda', modulo: 'INVESTIMENTOS' },
  { to: '/noticias',                    icon: <Newspaper size={15}/>,       label: 'Notícias',         modulo: 'INVESTIMENTOS' },
  { to: '/investimentos/configuracoes', icon: <Settings size={15}/>,        label: 'Configurações',    modulo: 'INVESTIMENTOS' },
]

// Módulos exibidos na trilha de ícones. `modulo` aqui é o requisito de
// agregado pra aparecer — Orçamento e Ferramentas não têm (Cadastros sempre
// aparece hoje, mesmo sem EXTRATO liberado; a filtragem fina é por item,
// dentro de cada grupo). O espaço vazio ao final da trilha (ModuloRail) é
// de propósito: é onde um novo módulo entra no dia em que existir um 4º.
const modulosApp: { id: ModuloApp; label: string; icon: React.ReactNode; modulo?: ModuloAgregado }[] = [
  { id: 'financeiro',    label: 'Orçamento',   icon: <Wallet size={18}/>      },
  { id: 'investimentos', label: 'Portfólio',   icon: <TrendingUp size={18}/>, modulo: 'INVESTIMENTOS' },
  { id: 'ferramentas',   label: 'Ferramentas', icon: <Wrench size={18}/>      },
  { id: 'murais',        label: 'Murais',      icon: <StickyNote size={18}/>  },
]

// Deduz o módulo pela URL (prefixos de cada um) — só pra manter a trilha
// sincronizada com a rota atual. Rotas neutras (Perfil, Compartilhamento,
// Admin...) não pertencem a nenhum dos três e não devem trocar o módulo ativo.
function deduzirModulo(pathname: string): ModuloApp | null {
  if (pathname === '/investimentos' || pathname.startsWith('/investimentos/') ||
      pathname === '/noticias'      || pathname.startsWith('/noticias/')) {
    return 'investimentos'
  }
  const prefixosFerramentas = ['/importexport', '/importar-fatura', '/calculadoras']
  if (prefixosFerramentas.some(p => pathname === p || pathname.startsWith(p + '/'))) {
    return 'ferramentas'
  }
  if (pathname === '/murais' || pathname.startsWith('/murais/')) {
    return 'murais'
  }
  const prefixosFinanceiro = [
    '/lancamentos', '/objetivos', '/contas', '/categorias', '/relatorios',
    '/comparativo', '/progressao', '/assinaturas', '/projecao',
    '/previsao', '/previsto-realizado',
  ]
  if (pathname === '/' || prefixosFinanceiro.some(p => pathname === p || pathname.startsWith(p + '/'))) {
    return 'financeiro'
  }
  return null
}
const navCadastros: NavItem[] = [
  { to: '/contas',     icon: <CreditCard size={15}/>, label: 'Contas' },
  { to: '/categorias', icon: <Tag size={15}/>,        label: 'Categorias' },
]
// Módulo 100% pessoal — sem `modulo` (nunca some em "Conta de Fulano", igual
// Cadastros), sem suporte a usuários agregados em lugar nenhum da feature.
const navMurais: NavItem[] = [
  { to: '/murais', icon: <StickyNote size={15}/>, label: 'Murais' },
]
const navRelatorios: NavItem[] = [ // todo o grupo exige EXTRATO
  {
    to: '/relatorios',
    icon: <FileText size={15}/>,
    label: 'Relatórios',
    children: [
      { to: '/relatorios',   icon: <FileText size={13}/>,   label: 'Resumo geral' },
      { to: '/comparativo',  icon: <GitCompare size={13}/>, label: 'Comparativo Períodos' },
      { to: '/progressao',   icon: <TrendingUp size={13}/>, label: 'Progressão Anual' },
      { to: '/assinaturas',  icon: <Repeat2 size={13}/>,    label: 'Gastos Recorrentes' },
      { to: '/projecao',     icon: <TrendingUp size={13}/>, label: 'Projeção de Economia' },
      { to: '/previsao',     icon: <CalendarClock size={13}/>, label: 'Previsão de caixa' },
      { to: '/previsto-realizado', icon: <Scale size={13}/>, label: 'Previsto x Realizado' },
    ],
  },
]
const navFerramentas: NavItem[] = [
  {
    to: '/importexport',
    icon: <ArrowLeftRight size={15}/>,
    label: 'Ferramentas',
    children: [
      { to: '/importexport',     icon: <ArrowLeftRight size={13}/>, label: 'Gerenciar dados' },
      { to: '/importar-fatura',  icon: <Receipt size={13}/>,        label: 'Importação de Fatura' },
      { to: '/calculadoras',     icon: <Calculator size={13}/>,     label: 'Calculadoras' },
    ],
  },
]

// Delay antes de expandir no hover (só abrir — fechar continua instantâneo).
// Sem isso o submenu abre no primeiro pixel de mouseenter, e um simples
// "passar por cima" a caminho de outro item da sidebar já empurra os itens
// vizinhos pra baixo — ruim de navegar. Cancelado se o mouse sair antes do
// tempo (então só passar de raspão não abre nada).
const HOVER_DELAY_MS = 300

function NavExpandable({ item, collapsed, onMover }: {
  item: NavItem & { children: NavChild[] }; collapsed: boolean
  /** Presente = o usuário pode mudar a ordem dos filhos. */
  onMover?: (to: string, delta: -1 | 1) => void
}) {
  const { pathname } = useLocation()
  const [ordenando, setOrdenando] = useState(false)
  const anyActive = item.children.some(c => pathname === c.to || pathname.startsWith(c.to + '/'))
  const [open, setOpen] = useState(anyActive)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancelarTimer = () => {
    if (timerRef.current != null) { clearTimeout(timerRef.current); timerRef.current = null }
  }
  useEffect(() => cancelarTimer, [])

  const handleEnter = () => {
    cancelarTimer()
    timerRef.current = setTimeout(() => setOpen(true), HOVER_DELAY_MS)
  }
  const handleLeave = () => {
    cancelarTimer()
    if (!ordenando) setOpen(anyActive)
  }

  if (collapsed) {
    // Sidebar recolhido: o pai segue como ícone único, mas ao passar o mouse
    // (ou foco via teclado) revela um flyout à direita com os filhos. Garante
    // que todos os relatórios fiquem acessíveis sem aumentar a barra.
    return (
      <div className="relative group">
        <NavLink
          to={item.to}
          title={item.label}
          className={`flex items-center justify-center px-2 py-[7px] rounded-lg text-[17px] mb-[1px] transition-colors ${
            anyActive ? 'bg-av-green/15 text-av-green font-medium' : 'text-white/60 hover:bg-blue-400/8 hover:text-white/90'
          }`}
        >
          {item.icon}
        </NavLink>
        {/* Flyout. O wrapper tem `pl-2` (transparente) servindo de "bridge"
            entre o ícone e o painel — sem essa ponte, o cursor saía do ícone
            antes de entrar no flyout e o hover quebrava. O painel visual é a
            div interna. */}
        <div
          className="absolute left-full top-0 pl-2 z-50 opacity-0 invisible pointer-events-none group-hover:opacity-100 group-hover:visible group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:visible group-focus-within:pointer-events-auto transition-opacity duration-100"
          role="menu"
        >
          <div className="min-w-[200px] py-1 rounded-lg bg-av-dark border border-blue-400/30 shadow-xl">
            <p className="px-3 pt-1.5 pb-1 text-[13px] uppercase tracking-widest text-blue-400/60">
              {item.label}
            </p>
            {item.children.map(child => (
              <NavLink
                key={child.to}
                to={child.to}
                end={child.to === item.to}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-1.5 text-[16px] transition-colors ${
                    isActive
                      ? 'bg-av-green/15 text-av-green font-medium'
                      : 'text-white/70 hover:bg-blue-400/10 hover:text-white'
                  }`
                }
              >
                {child.icon}
                <span className="flex-1">{child.label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    // Mouse sobre o item PAI ou seus filhos expande o submenu após um pequeno
    // delay (HOVER_DELAY_MS acima — evita abrir só de passar de raspão). Ao
    // sair, recolhe IMEDIATO — exceto quando a página atual está em uma rota
    // filha (anyActive=true), pra não esconder
    // o destino corrente.
    <div
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      {/* Linha do pai: NavLink (vai para o destino default — Resumo geral) com
          um chevron-button separado à direita pra abrir/fechar o submenu.
          Manter como link garante que ferramentas que buscam por `role="link"`
          (testes E2E, navegação por teclado) continuem encontrando "Relatórios". */}
      <div className="flex items-center gap-1">
        <NavLink
          to={item.to}
          className={({ isActive }) =>
            `flex-1 flex items-center gap-2 px-2 py-[7px] rounded-lg text-[17px] mb-[1px] transition-colors ${
              isActive || anyActive
                ? 'bg-av-green/10 text-av-green'
                : 'text-white/60 hover:bg-blue-400/8 hover:text-white/90'
            }`
          }
        >
          {item.icon}
          <span className="flex-1 text-left">{item.label}</span>
        </NavLink>
        <button
          onClick={() => { cancelarTimer(); setOpen(v => !v) }}
          title={open ? 'Recolher' : 'Expandir'}
          className="p-1 rounded text-white/40 hover:text-white/80 hover:bg-blue-400/8 transition-colors"
          aria-expanded={open}
          aria-label={open ? 'Recolher submenu' : 'Expandir submenu'}
        >
          {open ? <ChevronDown size={11}/> : <ChevronRight size={11}/>}
        </button>
      </div>
      {open && (
        <div className="ml-3 border-l border-blue-400/15 pl-2 mb-1">
          {ordenando && onMover && item.children.map((child, i) => (
            <div key={child.to} className="flex items-center gap-1 px-2 py-[3px] text-[15px] text-white/70">
              <span className="flex-1 min-w-0 leading-tight">{child.label}</span>
              <button type="button" aria-label={`Subir ${child.label}`} disabled={i === 0} onClick={() => onMover(child.to, -1)}
                className="p-1.5 rounded border border-white/10 hover:bg-white/5 disabled:opacity-30">
                <ArrowUp size={12}/>
              </button>
              <button type="button" aria-label={`Descer ${child.label}`} disabled={i === item.children.length - 1} onClick={() => onMover(child.to, 1)}
                className="p-1.5 rounded border border-white/10 hover:bg-white/5 disabled:opacity-30">
                <ArrowDown size={12}/>
              </button>
            </div>
          ))}
          {!ordenando && item.children.map(child => (
            <NavLink
              key={child.to}
              to={child.to}
              end={child.to === item.to}
              className={({ isActive }) =>
                `flex items-center gap-2 px-2 py-[6px] rounded-lg text-[16px] mb-[1px] transition-colors ${
                  isActive
                    ? 'bg-av-green/15 text-av-green font-medium'
                    : 'text-white/50 hover:bg-blue-400/8 hover:text-white/80'
                }`
              }
            >
              {child.icon}
              <span className="flex-1">{child.label}</span>
            </NavLink>
          ))}
          {onMover && (
            <button type="button" onClick={() => setOrdenando(v => !v)}
              className="flex items-center gap-2 px-2 py-[5px] text-[13px] text-blue-400/70 hover:text-blue-300">
              <ArrowUpDown size={12}/> {ordenando ? 'Concluir' : 'Mudar ordem'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function NavGroup({ label, items, collapsed, onMover }: {
  label: string; items: NavItem[]; collapsed: boolean; onMover?: (to: string, delta: -1 | 1) => void
}) {
  return (
    <div className="mb-2">
      {/* `label` vazio = estilo 'secoes', onde o cabeçalho do bloco do
          módulo (ver SecaoModulo) já diz o que é a lista — sem isso
          sobraria uma linha em branco aqui. */}
      {!collapsed && label && (
        <p className="text-[14px] uppercase tracking-widest text-blue-400/50 px-2 mb-1">{label}</p>
      )}
      {items.map(item =>
        item.children && item.children.length > 0 ? (
          <NavExpandable key={item.to} item={item as NavItem & { children: NavChild[] }} collapsed={collapsed} onMover={onMover} />
        ) : (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end ?? item.to === '/'}
            title={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-2 px-2 py-[7px] rounded-lg text-[17px] mb-[1px] transition-colors ${
                collapsed ? 'justify-center' : ''
              } ${
                isActive
                  ? 'bg-av-green/15 text-av-green font-medium'
                  : 'text-white/60 hover:bg-blue-400/8 hover:text-white/90'
              }`
            }
          >
            {item.icon}
            {!collapsed && (
              <>
                <span className="flex-1">{item.label}</span>
                {item.soon && (
                  <span className="text-[13px] px-[6px] py-[2px] rounded-full bg-av-amber/15 text-av-amber">
                    em breve
                  </span>
                )}
              </>
            )}
          </NavLink>
        )
      )}
    </div>
  )
}

// Trilha de ícones à esquerda do painel (estilo activity bar do VS Code) —
// cada botão troca o módulo exibido no painel ao lado, sem navegar. Só
// aparece com a sidebar expandida (ver uso em Sidebar); recolhida (60px),
// quem mostra os módulos é ModuloRailColapsado logo abaixo.
function ModuloRail({ modulos, ativo, onSelecionar }: {
  modulos: { id: ModuloApp; label: string; icon: React.ReactNode }[]
  ativo:   ModuloApp
  onSelecionar: (id: ModuloApp) => void
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 pt-1 pr-2 mr-1 border-r border-blue-400/15 flex-shrink-0">
      {modulos.map(m => (
        <button
          key={m.id}
          type="button"
          onClick={() => onSelecionar(m.id)}
          title={m.label}
          aria-label={m.label}
          aria-pressed={ativo === m.id}
          className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
            ativo === m.id
              ? 'bg-av-green/15 text-av-green'
              : 'text-white/45 hover:bg-blue-400/10 hover:text-white/80'
          }`}
        >
          {m.icon}
        </button>
      ))}
      {/* Espaço reservado — ilustra onde um novo módulo vai entrar; não navega */}
      <div
        title="Novos módulos em breve"
        aria-hidden="true"
        className="w-9 h-9 rounded-xl border border-dashed border-white/15 flex items-center justify-center text-white/20 mt-1"
      >
        <Sparkles size={15}/>
      </div>
    </div>
  )
}

interface BlocoColapsado {
  /** Omitido no 1º bloco de cada módulo (o nome do módulo já está no topo do flyout). */
  label?: string
  items: { to: string; icon: React.ReactNode; label: string; end?: boolean }[]
}

// Trilha de ícones recolhida (60px) — sem espaço pra trilha + painel lado a
// lado, então cada módulo vira 1 ícone; passar o mouse (ou focar via
// teclado) revela os itens num flyout à direita, SEM mudar a largura da
// barra em si (ela continua 60px).
//
// O flyout é `position:fixed` + **portal pro `document.body`**, com a
// posição calculada em JS a partir do ícone — de propósito, não
// `position:absolute` dentro da `<nav>`: a `<nav>` tem overflow (pra rolar
// o conteúdo expandido) e QUALQUER ancestral com overflow não-visível corta
// um `absolute` que tente "escapar" da sua caixa (é por isso que até o
// botão de colapsar, mais abaixo, teve que sair de dentro da `<nav>`); um
// `fixed` com a posição calculada escapa de todos eles, exceto se algum
// ancestral tivesse `transform`/`filter` (não tem, aqui). Abre com o mesmo
// atraso (`HOVER_DELAY_MS`) dos demais flyouts do arquivo; fecha com um
// pequeno atraso (150ms, só pra não piscar ao atravessar o espaço até o
// painel) em vez de instantâneo, já que não há mais um "bridge" `pl-2`
// cobrindo esse espaço (o ícone e o painel não são mais pai/filho no DOM).
function ModuloRailColapsado({ modulos, moduloAtual, blocosPorModulo }: {
  modulos: { id: ModuloApp; label: string; icon: React.ReactNode }[]
  moduloAtual: ModuloApp | null
  blocosPorModulo: Record<ModuloApp, BlocoColapsado[]>
}) {
  const [aberto, setAberto] = useState<ModuloApp | null>(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelarTimer = () => {
    if (timerRef.current != null) { clearTimeout(timerRef.current); timerRef.current = null }
  }
  useEffect(() => cancelarTimer, [])

  // Notas rápidas dentro do flyout do módulo Murais (sidebar recolhida pra
  // ícones, 60px) — enquanto o painel de notas estiver aberto, o flyout
  // nunca pode fechar sozinho por hover (senão o botão âncora, que vive
  // dentro do flyout, some com ele). Ao fechar as notas, fecha também o
  // flyout (evita ele ficar "preso" aberto se o mouse não estiver mais em
  // cima do ícone/painel nesse momento).
  const emEspacoDeAgregado = useEmEspacoDeAgregado()
  const [notaAberta, setNotaAberta] = useState<'nova' | 'lista' | null>(null)
  const refNovaNota    = useRef<HTMLButtonElement>(null)
  const refNotasSoltas = useRef<HTMLButtonElement>(null)
  const ancoraNota = notaAberta === 'lista' ? refNotasSoltas : refNovaNota
  function fecharNotas() { setNotaAberta(null); setAberto(null) }

  const handleEnterIcone = (id: ModuloApp, el: HTMLElement) => {
    cancelarTimer()
    const r = el.getBoundingClientRect()
    timerRef.current = setTimeout(() => {
      setPos({ top: r.top, left: r.right + 8 })
      setAberto(id)
    }, HOVER_DELAY_MS)
  }
  const handleLeaveIcone = () => {
    cancelarTimer()
    if (notaAberta) return
    timerRef.current = setTimeout(() => setAberto(null), 150)
  }
  const handleEnterPainel = () => cancelarTimer()
  const handleLeavePainel = () => {
    cancelarTimer()
    if (notaAberta) return
    setAberto(null)
  }

  const blocosAbertos = aberto ? blocosPorModulo[aberto] : null
  const moduloAberto  = aberto ? modulos.find(m => m.id === aberto) : null
  const extraMurais = aberto === 'murais' && !emEspacoDeAgregado ? (
    <>
      <div className="h-px bg-blue-400/15 mx-2 my-1" />
      <button ref={refNovaNota} type="button" onClick={() => setNotaAberta('nova')}
        className="w-full flex items-center gap-2 px-3 py-1.5 text-[16px] transition-colors text-white/70 hover:bg-blue-400/10 hover:text-white">
        <StickyNote size={15} style={{ color: '#f0cf5a' }} />
        <span className="flex-1 text-left">Nova nota</span>
      </button>
      <button ref={refNotasSoltas} type="button" onClick={() => setNotaAberta('lista')}
        className="w-full flex items-center gap-2 px-3 py-1.5 text-[16px] transition-colors text-white/70 hover:bg-blue-400/10 hover:text-white">
        <StickyNote size={15} style={{ color: '#f0cf5a' }} />
        <span className="flex-1 text-left">Notas soltas</span>
      </button>
    </>
  ) : null

  return (
    <>
      {modulos.map(m => {
        const primeiro = blocosPorModulo[m.id].find(b => b.items.length > 0)?.items[0]
        return (
          <div
            key={m.id}
            onMouseEnter={e => handleEnterIcone(m.id, e.currentTarget)}
            onMouseLeave={handleLeaveIcone}
          >
            <NavLink
              to={primeiro?.to ?? '/'}
              title={m.label}
              onFocus={e => handleEnterIcone(m.id, e.currentTarget)}
              onBlur={handleLeaveIcone}
              className={`flex items-center justify-center px-2 py-[7px] rounded-lg text-[17px] mb-[1px] transition-colors ${
                moduloAtual === m.id ? 'bg-av-green/15 text-av-green font-medium' : 'text-white/60 hover:bg-blue-400/8 hover:text-white/90'
              }`}
            >
              {m.icon}
            </NavLink>
          </div>
        )
      })}
      {/* Espaço reservado — mesmo visual do rail expandido, ilustra onde um novo módulo entra */}
      <div
        title="Novos módulos em breve"
        aria-hidden="true"
        className="flex items-center justify-center px-2 py-[7px] rounded-lg border border-dashed border-white/15 text-white/20 mt-1"
      >
        <Sparkles size={14}/>
      </div>

      {aberto && blocosAbertos && moduloAberto && (
        <FlyoutPanel
          pos={pos}
          label={moduloAberto.label}
          blocos={blocosAbertos}
          extra={extraMurais}
          onMouseEnter={handleEnterPainel}
          onMouseLeave={handleLeavePainel}
        />
      )}
      <NotasRapidasFlutuante aberto={notaAberta !== null} ancoraRef={ancoraNota} onFechar={fecharNotas} modo={notaAberta ?? 'nova'} />
    </>
  )
}

// Painel do flyout em si — componente separado só pra isolar o estado
// `visivel` (liga 1 frame depois de montar, via rAF, pra CSS ter um estado
// "antes" de onde animar a entrada): montando/desmontando junto com `aberto`
// no componente pai, o efeito abaixo só precisa tratar o caso "true" —
// sem isso, tratar o "fechar" como set-state síncrono dentro do efeito
// do pai disparava o lint `react-hooks/set-state-in-effect`.
function FlyoutPanel({ pos, label, blocos, extra, onMouseEnter, onMouseLeave }: {
  pos: { top: number; left: number }
  label: string
  blocos: BlocoColapsado[]
  /** Conteúdo extra (não-navegação) anexado ao fim do flyout — hoje só os
      atalhos de notas rápidas do módulo Murais. */
  extra?: React.ReactNode
  onMouseEnter: () => void
  onMouseLeave: () => void
}) {
  const [visivel, setVisivel] = useState(false)
  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisivel(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  return createPortal(
    <div
      role="menu"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ position: 'fixed', top: pos.top, left: pos.left }}
      className={`z-[200] min-w-[210px] max-h-[85vh] overflow-y-auto py-2 rounded-2xl bg-av-dark border border-blue-400/30 shadow-xl transition-all duration-200 ease-out ${
        visivel ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2'
      }`}
    >
      <p className="px-3 pt-1.5 pb-1 text-[13px] uppercase tracking-widest text-blue-400/60">{label}</p>
      {blocos.map((bloco, bi) => (
        <div key={bi}>
          {bi > 0 && <div className="h-px bg-blue-400/15 mx-2 my-1" />}
          {bloco.label && (
            <p className="px-3 pt-1 pb-0.5 text-[11px] uppercase tracking-wide text-white/30">{bloco.label}</p>
          )}
          {bloco.items.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end ?? item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-1.5 text-[16px] transition-colors ${
                  isActive
                    ? 'bg-av-green/15 text-av-green font-medium'
                    : 'text-white/70 hover:bg-blue-400/10 hover:text-white'
                }`
              }
            >
              {item.icon}
              <span className="flex-1">{item.label}</span>
            </NavLink>
          ))}
        </div>
      ))}
      {extra}
    </div>,
    document.body,
  )
}

// Conteúdo de navegação do módulo Financeiro — compartilhado pelos estilos
// 'trilha'/'abas' (cabeçalhos "Principal"/"Cadastros"/... visíveis) e
// 'secoes' (sem cabeçalho dentro do bloco — o título do bloco, ver
// SecaoModulo, já diz "FINANCEIRO"; `comCabecalhos=false` passa label=''
// pro NavGroup, que some com a linha por causa do guard acima).
function ConteudoFinanceiro({ comCabecalhos, navPrincipalFinanceiroVisivel, liberados, relatorios }: {
  comCabecalhos: boolean
  navPrincipalFinanceiroVisivel: NavItem[]
  liberados: Set<ModuloAgregado> | null
  relatorios: { ordenados: NavChild[]; mover: (to: string, delta: -1 | 1) => void }
}) {
  const rotulo = (texto: string) => comCabecalhos ? texto : ''
  return (
    <>
      <NavGroup label={rotulo('Principal')} items={navPrincipalFinanceiroVisivel} collapsed={false} />
      <div className="h-px bg-blue-400/15 my-2" />
      <NavGroup label={rotulo('Cadastros')} items={navCadastros} collapsed={false} />
      <div className="h-px bg-blue-400/15 my-2" />
      {(!liberados || liberados.has('EXTRATO')) && (
        <NavGroup label={rotulo('Relatórios')} collapsed={false} onMover={relatorios.mover}
          items={[{ ...navRelatorios[0], children: relatorios.ordenados }]} />
      )}
    </>
  )
}

function ConteudoInvestimentos({ comCabecalhos, navPrincipalInvestimentosVisivel }: {
  comCabecalhos: boolean
  navPrincipalInvestimentosVisivel: NavItem[]
}) {
  return (
    <div data-tutorial="investimentos-nav">
      <NavGroup label={comCabecalhos ? 'Portfólio' : ''} items={navPrincipalInvestimentosVisivel} collapsed={false} />
    </div>
  )
}

// Ferramentas (Gerenciar dados/Importação de fatura/Calculadoras) é tratada
// como um 3º módulo (ver comentário em `type ModuloApp`) — os itens, que
// antes viviam dentro de Orçamento (e chegaram a ser duplicados dentro de
// Portfólio, já que Calculadoras serve os dois), agora moram num painel
// próprio. `navFerramentasVisivel` já vem "achatada" (os 3 filhos direto,
// sem o antigo nó pai "Ferramentas" — o próprio módulo faz esse papel agora).
function ConteudoFerramentas({ comCabecalhos, navFerramentasVisivel }: {
  comCabecalhos: boolean
  navFerramentasVisivel: NavItem[]
}) {
  return (
    <NavGroup label={comCabecalhos ? 'Ferramentas' : ''} items={navFerramentasVisivel} collapsed={false} />
  )
}

// Dois atalhos pra notas soltas (fora de qualquer mural) direto no menu
// Murais da Sidebar — sempre acessíveis em qualquer página (a Sidebar
// persiste), em vez de um botão flutuante global em todas as páginas
// (abordagem anterior, abandonada). Mesmo painel controlado de
// NotasRapidasFlutuante já usado em MuraisPage.tsx, só ancorado nestes
// botões. Nunca no espaço de um agregado — módulo 100% pessoal.
function AcoesNotasMurais({ onFecharMenuMobile }: { onFecharMenuMobile?: () => void }) {
  const emEspacoDeAgregado = useEmEspacoDeAgregado()
  const [notaAberta, setNotaAberta] = useState<'nova' | 'lista' | null>(null)
  const refNovaNota    = useRef<HTMLButtonElement>(null)
  const refNotasSoltas = useRef<HTMLButtonElement>(null)
  const ancoraNota = notaAberta === 'lista' ? refNotasSoltas : refNovaNota

  if (emEspacoDeAgregado) return null

  // Estes botões não navegam (não mudam a rota), então o fechamento
  // automático do menu mobile ao trocar de página (useEffect em
  // AppLayout, por `pathname`) nunca dispara pra eles — sem chamar
  // `onFecharMenuMobile` aqui, o menu ficava aberto por cima do painel de
  // notas flutuante no celular.
  function abrir(qual: 'nova' | 'lista') {
    setNotaAberta(qual)
    onFecharMenuMobile?.()
  }

  return (
    <>
      <button ref={refNovaNota} type="button" onClick={() => abrir('nova')}
        className="w-full flex items-center gap-2 px-2 py-[7px] rounded-lg text-[17px] mb-[1px] transition-colors text-white/60 hover:bg-blue-400/8 hover:text-white/90">
        <StickyNote size={15} style={{ color: '#f0cf5a' }} />
        <span className="flex-1 text-left">Nova nota</span>
      </button>
      <button ref={refNotasSoltas} type="button" onClick={() => abrir('lista')}
        className="w-full flex items-center gap-2 px-2 py-[7px] rounded-lg text-[17px] mb-[1px] transition-colors text-white/60 hover:bg-blue-400/8 hover:text-white/90">
        <StickyNote size={15} style={{ color: '#f0cf5a' }} />
        <span className="flex-1 text-left">Notas soltas</span>
      </button>
      <NotasRapidasFlutuante aberto={notaAberta !== null} ancoraRef={ancoraNota} onFechar={() => setNotaAberta(null)} modo={notaAberta ?? 'nova'} />
    </>
  )
}

// Murais é um módulo próprio (não um grupo dentro de Orçamento) — 100%
// pessoal, sem suporte a usuários agregados em lugar nenhum da feature.
function ConteudoMurais({ comCabecalhos, onFecharMenuMobile }: { comCabecalhos: boolean; onFecharMenuMobile?: () => void }) {
  return (
    <>
      <NavGroup label={comCabecalhos ? 'Murais' : ''} items={navMurais} collapsed={false} />
      <AcoesNotasMurais onFecharMenuMobile={onFecharMenuMobile} />
    </>
  )
}

// Estilo 'antigo': reconstitui o visual de antes da versão 12.0 — uma
// lista única, sem rail nem abas de módulo, com os grupos concatenados na
// mesma ordem/tipografia de sempre. `colapsado` é repassado direto pro
// `collapsed` de cada NavGroup (mesmo mecanismo que já existia ali antes da
// separação por módulo) — por isso este componente, diferente dos outros
// estilos, não precisa de um `ModuloRailColapsado` próprio: a versão
// recolhida sai de graça, achatando os mesmos grupos em ícones.
function ConteudoAntigo({ colapsado, navPrincipalFinanceiroVisivel, navPrincipalInvestimentosVisivel, mostrarInvestimentos, liberados, relatorios, onFecharMenuMobile }: {
  colapsado: boolean
  navPrincipalFinanceiroVisivel: NavItem[]
  navPrincipalInvestimentosVisivel: NavItem[]
  mostrarInvestimentos: boolean
  liberados: Set<ModuloAgregado> | null
  relatorios: { ordenados: NavChild[]; mover: (to: string, delta: -1 | 1) => void }
  onFecharMenuMobile?: () => void
}) {
  return (
    <>
      <NavGroup label="Principal" items={navPrincipalFinanceiroVisivel} collapsed={colapsado} />
      <div className="h-px bg-blue-400/15 my-2" />
      <NavGroup label="Cadastros" items={navCadastros} collapsed={colapsado} />
      <div className="h-px bg-blue-400/15 my-2" />
      {(!liberados || liberados.has('EXTRATO')) && (
        <>
          <NavGroup label="Relatórios" collapsed={colapsado} onMover={relatorios.mover}
            items={[{ ...navRelatorios[0], children: relatorios.ordenados }]} />
          <div className="h-px bg-blue-400/15 my-2" />
        </>
      )}
      {mostrarInvestimentos && (
        <>
          <div data-tutorial="investimentos-nav">
            <NavGroup label="Portfólio" items={navPrincipalInvestimentosVisivel} collapsed={colapsado} />
          </div>
          <div className="h-px bg-blue-400/15 my-2" />
        </>
      )}
      <NavGroup label="Ferramentas" items={navFerramentas} collapsed={colapsado} />
      {/* Murais: 100% pessoais, fora do espaço de um agregado (liberados ≠ null) */}
      {!liberados && (
        <>
          <div className="h-px bg-blue-400/15 my-2" />
          <NavGroup label="Murais" items={navMurais} collapsed={colapsado} />
          {!colapsado && <AcoesNotasMurais onFecharMenuMobile={onFecharMenuMobile} />}
        </>
      )}
    </>
  )
}

// Estilo 'abas': pills Orçamento/Portfólio/Ferramentas no topo do painel (em
// vez da trilha de ícones lateral) — mesmo princípio do SeletorEspaco,
// clicar troca a lista de itens abaixo sem navegar. Com 3 módulos, os 3
// rótulos inteiros não cabem lado a lado na largura da sidebar (252px) sem
// truncar — por isso só os 2 primeiros ficam na 1ª linha, e o(s) demais
// (hoje só Ferramentas) descem pra uma 2ª linha, cada linha com seus
// próprios botões `flex-1` (mesma largura dentro da própria linha).
// `min-w-0`+`truncate` seguem como rede de segurança, caso um rótulo futuro
// ainda não caiba mesmo assim.
function AbasModulos({ modulos, ativo, onSelecionar }: {
  modulos: { id: ModuloApp; label: string; icon: React.ReactNode }[]
  ativo: ModuloApp
  onSelecionar: (id: ModuloApp) => void
}) {
  if (modulos.length <= 1) return null
  const linhas = [modulos.slice(0, 2), modulos.slice(2)].filter(l => l.length > 0)
  return (
    <div className="flex flex-col gap-1 p-1 rounded-xl bg-black/20 border border-blue-400/10 flex-shrink-0">
      {linhas.map((linha, i) => (
        <div key={i} className="flex items-center gap-1">
          {linha.map(m => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelecionar(m.id)}
              title={m.label}
              aria-pressed={ativo === m.id}
              className={`flex-1 min-w-0 flex items-center justify-center gap-1 px-1 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                ativo === m.id ? 'bg-av-green/15 text-av-green' : 'text-white/50 hover:text-white/80 hover:bg-white/5'
              }`}
            >
              {m.icon}
              <span className="truncate">{m.label}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

// Estilo 'secoes': bloco recolhível por módulo dentro de uma lista única e
// rolável — ambos os módulos sempre visíveis (sem clique pra alternar),
// cada um pode recolher/expandir independentemente.
function SecaoModulo({ icon, label, aberto, onToggle, children }: {
  icon: React.ReactNode; label: string; aberto: boolean; onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={aberto}
        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[13px] font-semibold uppercase tracking-wide text-blue-400/70 hover:text-blue-300 hover:bg-blue-400/8 transition-colors"
      >
        {icon}
        <span className="flex-1 text-left">{label}</span>
        <ChevronDown size={13} className={`transition-transform ${aberto ? '' : '-rotate-90'}`}/>
      </button>
      {aberto && <div className="mt-1 mb-1">{children}</div>}
    </div>
  )
}

// Escolhe qual Conteudo* renderizar pro módulo pedido — usado pelos 3
// estilos com separação por módulo (trilha/abas/seções), que só diferem em
// COMO escolher o módulo (ícone, aba ou seção já visível), não no que cada
// um mostra.
function ConteudoModulo({ modulo, comCabecalhos, navPrincipalFinanceiroVisivel, navPrincipalInvestimentosVisivel, navFerramentasVisivel, liberados, relatorios, onFecharMenuMobile }: {
  modulo: ModuloApp
  comCabecalhos: boolean
  navPrincipalFinanceiroVisivel: NavItem[]
  navPrincipalInvestimentosVisivel: NavItem[]
  navFerramentasVisivel: NavItem[]
  liberados: Set<ModuloAgregado> | null
  relatorios: { ordenados: NavChild[]; mover: (to: string, delta: -1 | 1) => void }
  onFecharMenuMobile?: () => void
}) {
  if (modulo === 'financeiro') {
    return <ConteudoFinanceiro comCabecalhos={comCabecalhos} navPrincipalFinanceiroVisivel={navPrincipalFinanceiroVisivel} liberados={liberados} relatorios={relatorios} />
  }
  if (modulo === 'investimentos') {
    return <ConteudoInvestimentos comCabecalhos={comCabecalhos} navPrincipalInvestimentosVisivel={navPrincipalInvestimentosVisivel} />
  }
  if (modulo === 'murais') {
    return <ConteudoMurais comCabecalhos={comCabecalhos} onFecharMenuMobile={onFecharMenuMobile} />
  }
  return <ConteudoFerramentas comCabecalhos={comCabecalhos} navFerramentasVisivel={navFerramentasVisivel} />
}

interface SidebarProps {
  /** Em telas < md a Sidebar vira um overlay deslizante controlado por este flag. */
  mobileOpen?:    boolean
  onMobileClose?: () => void
}

export default function Sidebar({ mobileOpen = false, onMobileClose }: SidebarProps = {}) {
  const { dark, toggle } = useTheme()
  const { signOut } = useAuth()
  const { nome: nomePerfil, email } = useUsuarioPerfil()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Estado recolhida/expandida persiste entre sessões, mesmo padrão de
  // `arqvalor:sidebar-modulo-ativo` abaixo.
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' && window.localStorage.getItem('arqvalor:sidebar-collapsed') === '1'
  )
  useEffect(() => {
    window.localStorage.setItem('arqvalor:sidebar-collapsed', collapsed ? '1' : '0')
  }, [collapsed])
  const liberados = useModulosLiberados()
  const { estilo } = useSidebarEstilo()
  const relatorios = useOrdemMenu('arqvalor:menu-relatorios', navRelatorios[0].children ?? [])
  const navPrincipalFinanceiroVisivel    = navPrincipalFinanceiro.filter(i => !liberados || !i.modulo || liberados.has(i.modulo))
  const navPrincipalInvestimentosVisivel = navPrincipalInvestimentos.filter(i => !liberados || !i.modulo || liberados.has(i.modulo))
  // Achatada (os 3 filhos direto) — ver comentário em ConteudoFerramentas.
  const navFerramentasVisivel: NavItem[] = navFerramentas[0].children ?? []
  // Murais são 100% pessoais: somem do menu no espaço de um agregado.
  const emAgregado = useEmEspacoDeAgregado()
  const modulosVisiveis = modulosApp.filter(m =>
    (!m.modulo || !liberados || liberados.has(m.modulo)) && !(emAgregado && m.id === 'murais'))

  // Trilha de módulos (Orçamento/Portfólio/Ferramentas): `moduloEscolhido`
  // guarda a última escolha (manual ou implícita pela rota) e persiste pra
  // sobreviver a reload. A sincronização com a rota acontece durante a
  // renderização — não em useEffect — seguindo o padrão oficial do React pra
  // "ajustar estado quando algo externo muda" (comparando com o pathname
  // anterior, guarda contra loop infinito); um useEffect com setState aqui
  // disparava o lint react-hooks/set-state-in-effect por causar re-render em
  // cascata. Rotas neutras (Perfil, Compartilhamento, Admin...) não mudam a
  // escolha.
  // Valor inicial: o módulo da rota atual (link direto / reload em
  // /importexport, /murais...) — a sincronização abaixo só roda quando a rota
  // MUDA, então sem isso a 1ª renderização mostrava o último módulo salvo
  // (ou Orçamento num navegador novo) em vez do da página aberta. Rota neutra
  // cai na última escolha persistida.
  const [moduloEscolhido, setModuloEscolhido] = useState<ModuloApp>(() => {
    const daRota = deduzirModulo(pathname)
    if (daRota) return daRota
    if (typeof window === 'undefined') return 'financeiro'
    const v = window.localStorage.getItem('arqvalor:sidebar-modulo-ativo')
    return v === 'investimentos' || v === 'ferramentas' || v === 'murais' ? v : 'financeiro'
  })
  const [pathnameAnterior, setPathnameAnterior] = useState(pathname)
  if (pathname !== pathnameAnterior) {
    setPathnameAnterior(pathname)
    const deduzido = deduzirModulo(pathname)
    if (deduzido && deduzido !== moduloEscolhido) setModuloEscolhido(deduzido)
  }
  useEffect(() => {
    window.localStorage.setItem('arqvalor:sidebar-modulo-ativo', moduloEscolhido)
  }, [moduloEscolhido])
  // Espaço de agregado sem Investimentos liberado: nunca mostra o painel
  // daquele módulo, mesmo que tenha sido a última escolha.
  const moduloAtivo: ModuloApp =
    (moduloEscolhido === 'investimentos' || moduloEscolhido === 'murais') &&
    !modulosVisiveis.some(m => m.id === moduloEscolhido)
      ? 'financeiro'
      : moduloEscolhido

  // Fallback final pra UI nunca exibir vazio enquanto o fetch resolve
  const nome = nomePerfil || 'Usuário'

  // `collapsed` só deve afetar a renderizaçao em desktop (md+). Em mobile
  // o overlay é sempre expandido — usamos `colapsado` (efetivo) abaixo.
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  )
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const fn = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [])
  const colapsado = isDesktop && collapsed
  const moduloRotaAtual = deduzirModulo(pathname)
  const mostrarInvestimentos = modulosVisiveis.some(m => m.id === 'investimentos')

  // Estilo 'secoes': cada módulo recolhe/expande independentemente — todos
  // abertos por padrão (tudo visível sem clicar, como no mockup aprovado).
  const [secoesAbertas, setSecoesAbertas] = useState<Record<ModuloApp, boolean>>({ financeiro: true, investimentos: true, ferramentas: true, murais: true })
  const toggleSecao = (id: ModuloApp) => setSecoesAbertas(s => ({ ...s, [id]: !s[id] }))

  // Conteúdo da trilha recolhida (flyout por módulo, ModuloRailColapsado) —
  // mesmos itens do painel expandido, só achatados (sem o expand/colapse de
  // Relatórios, que não cabe dentro de um flyout já aberto por hover).
  const blocosColapsados: Record<ModuloApp, BlocoColapsado[]> = {
    financeiro: [
      { items: navPrincipalFinanceiroVisivel },
      { label: 'Cadastros', items: navCadastros },
      ...((!liberados || liberados.has('EXTRATO'))
        ? [{ label: 'Relatórios', items: relatorios.ordenados }]
        : []),
    ],
    investimentos: [
      { items: navPrincipalInvestimentosVisivel },
    ],
    ferramentas: [
      { items: navFerramentasVisivel },
    ],
    murais: [
      { items: navMurais },
    ],
  }

  return (
    <>
      {/* Backdrop — renderiza só quando mobile aberto, pra não interceptar
          cliques na sidebar desktop nem ficar no DOM à toa. */}
      {!isDesktop && mobileOpen && (
        <div
          onClick={onMobileClose}
          className="fixed inset-0 z-40 bg-black/60 transition-opacity duration-300"
        />
      )}

      {/* Wrapper — só existe pra dar contexto de posicionamento (`relative`)
          ao botão de colapsar sem herdar o `overflow-y-auto`/`overflow-x`
          implícito da nav (que cortava o botão, posicionado propositalmente
          "a cavalo" da borda direita com `-right-3`). No mobile a nav é
          `fixed` (ignora ancestrais não-transformados), então o wrapper
          vazio não afeta nada.
          `min-h-0` é necessário porque este wrapper é item de um flex
          container (`.app-shell`) — sem isso, o "automatic minimum size"
          do flexbox deixa o wrapper crescer além de `h-[100svh]` sempre
          que a nav (com muitos itens/submenu aberto) precisa de mais
          altura que a viewport, empurrando o botão de colapsar (ancorado
          perto do topo do wrapper) pra fora da área visível assim que a
          nav ganha scroll interno.
          `z-[60]` AQUI, não só no botão: `position: sticky` sempre cria seu
          próprio stacking context (diferente de `relative`/`absolute`, que só
          criam um se `z-index` for explícito) — o `z-[100]` do botão lá
          dentro só valia DENTRO do stacking context deste wrapper, nunca
          competia com o de fora, porque este wrapper (sticky, sem z-index
          próprio) e o `<main>` são IRMÃOS dentro de `.app-shell`, e um
          `z-index: auto` sempre perde de qualquer `z-index` numérico do
          outro lado, não importa o que tenha lá dentro. Páginas com barra de
          filtro sticky logo no topo com `-mx-5` (que estende a barra até a
          borda da sidebar) e `z-index` numérico (Lançamentos z-20, Relatórios
          z-50) cobriam o botão inteiro por causa disso (achado real: botão
          sumindo em /lancamentos e /relatorios, apesar do z-index alto nele
          mesmo). z-60 > z-50 (o teto atual de qualquer barra "normal" de
          página), ainda bem abaixo dos modais do app (z-[150] a z-[300]). */}
      <div
        className={isDesktop
          ? `relative sticky top-0 z-[60] h-[100svh] min-h-0 flex-shrink-0 transition-all duration-300 ${colapsado ? 'w-[60px]' : 'w-[252px]'}`
          : ''}
      >
      <nav
        className={
          isDesktop
            // Desktop: h-full/w-full pra preencher o wrapper (que já carrega
            // sticky/h-[100svh]/largura). `overflow-y-auto` evita que o
            // conteúdo da nav (quando submenu expandido empurra o rodapé
            // além de h-screen) vaze para fora da viewport e gere um
            // retângulo `bg-av-dark` visível em cima da página principal —
            // bug "quadro preto" reportado ao navegar com Relatórios
            // expandido + clicar em Perfil. Só no modo EXPANDIDO: recolhida
            // (60px) o conteúdo nunca precisa de scroll (é só a trilha de
            // módulos), e overflow-y-auto aqui corta os flyouts dela — por
            // regra do CSS, `overflow-y` não-visible força `overflow-x` a
            // computar 'auto' também (mesmo motivo que já tinha exigido
            // tirar o botão de colapsar de dentro da nav, ver comentário no
            // wrapper acima) — sem isso o flyout do ModuloRailColapsado
            // (`position:absolute; left-full`) ficava cortado, invisível.
            ? `flex flex-col px-3 py-5 bg-av-dark h-full w-full rounded-r-2xl ${colapsado ? 'overflow-visible' : 'overflow-y-auto'}`
            // Mobile: overlay deslizante.
            : `flex flex-col px-3 py-4 bg-av-dark fixed top-0 left-0 h-[100svh] overflow-y-auto z-50 w-[min(82vw,300px)] transition-transform duration-300 ${
                mobileOpen ? 'translate-x-0' : '-translate-x-full'
              }`
        }
      >
        {/* Fechar — só no mobile */}
        {!isDesktop && (
          <button
            onClick={onMobileClose}
            aria-label="Fechar menu"
            className="absolute top-3 right-3 z-10 w-8 h-8 rounded-lg border border-blue-400/30 flex items-center justify-center text-white/70 hover:text-white hover:border-white/40 transition-colors"
          >
            <X size={14}/>
          </button>
        )}

      {/* Logo */}
      <div className={`flex items-center gap-3 mb-7 pb-4 border-b border-blue-400/20 ${colapsado ? 'justify-center' : ''}`}>
        <div className="w-9 h-9 rounded-[10px] bg-av-dark border border-blue-400/30 flex items-center justify-center flex-shrink-0">
          <Logo />
        </div>
        {!colapsado && (
          <div>
            <p className="text-[17px] font-bold text-white leading-tight">Arquiteto<br/>de Valor</p>
            <p className="text-[13px] text-av-green tracking-[2px]">BLUEPRINT</p>
          </div>
        )}
      </div>

      <SeletorEspaco colapsado={colapsado} />

      {estilo === 'antigo' ? (
        // Modelo anterior à versão 12.0: lista única sem rail/abas de
        // módulo — `colapsado` vira o `collapsed` de cada NavGroup, exatamente
        // como era antes da separação por módulo (achata tudo em ícones).
        // Recolhida usa `display:contents` (o wrapper "desaparece", os
        // NavGroup ficam filhos diretos do flex-col da nav, igual ao
        // arquivo original) + o mesmo spacer `flex-1` que empurra o rodapé
        // pro fim; expandida, o próprio `overflow-y-auto` já cumpre as duas
        // funções (rolar e ocupar o espaço restante).
        <>
          <div className={colapsado ? 'contents' : 'flex-1 min-h-0 overflow-y-auto pr-0.5 -mr-0.5'}>
            <ConteudoAntigo
              colapsado={colapsado}
              navPrincipalFinanceiroVisivel={navPrincipalFinanceiroVisivel}
              navPrincipalInvestimentosVisivel={navPrincipalInvestimentosVisivel}
              mostrarInvestimentos={mostrarInvestimentos}
              liberados={liberados}
              relatorios={relatorios}
              onFecharMenuMobile={onMobileClose}
            />
          </div>
          {colapsado && <div className="flex-1" />}
        </>
      ) : colapsado ? (
        // Recolhida (60px): sem espaço pra trilha/abas/seções — só a trilha
        // de módulos, e cada ícone revela os itens num flyout ao passar o
        // mouse/focar (ModuloRailColapsado), igual nos 3 estilos com
        // separação por módulo — a barra em si não muda de tamanho, só o
        // flyout aparece por cima do conteúdo.
        <>
          <ModuloRailColapsado modulos={modulosVisiveis} moduloAtual={moduloRotaAtual} blocosPorModulo={blocosColapsados} />
          <div className="flex-1" />
        </>
      ) : estilo === 'abas' ? (
        // Expandida, abas: pills Orçamento/Portfólio/Ferramentas no topo (em
        // vez da trilha lateral) alternam a lista abaixo.
        <div className="flex flex-col flex-1 min-h-0">
          <AbasModulos modulos={modulosVisiveis} ativo={moduloAtivo} onSelecionar={setModuloEscolhido} />
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 -mr-0.5 mt-3">
            <ConteudoModulo
              modulo={moduloAtivo} comCabecalhos
              navPrincipalFinanceiroVisivel={navPrincipalFinanceiroVisivel}
              navPrincipalInvestimentosVisivel={navPrincipalInvestimentosVisivel}
              navFerramentasVisivel={navFerramentasVisivel}
              liberados={liberados} relatorios={relatorios}
              onFecharMenuMobile={onMobileClose}
            />
          </div>
        </div>
      ) : estilo === 'secoes' ? (
        // Expandida, seções: lista única rolável com um bloco recolhível
        // por módulo — todos sempre visíveis, sem precisar alternar.
        <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 -mr-0.5">
          {modulosVisiveis.map(m => (
            <SecaoModulo key={m.id} icon={m.icon} label={m.label} aberto={secoesAbertas[m.id]} onToggle={() => toggleSecao(m.id)}>
              <ConteudoModulo
                modulo={m.id} comCabecalhos={false}
                navPrincipalFinanceiroVisivel={navPrincipalFinanceiroVisivel}
                navPrincipalInvestimentosVisivel={navPrincipalInvestimentosVisivel}
                navFerramentasVisivel={navFerramentasVisivel}
                liberados={liberados} relatorios={relatorios}
                onFecharMenuMobile={onMobileClose}
              />
            </SecaoModulo>
          ))}
          <div
            title="Novos módulos em breve"
            className="flex items-center gap-2 px-2 py-2 rounded-lg border border-dashed border-white/15 text-white/20 text-[13px] mt-1"
          >
            <Sparkles size={14}/> <span>Novos módulos em breve</span>
          </div>
        </div>
      ) : (
        // Expandida, trilha (padrão): trilha de módulos à esquerda + painel
        // do módulo ativo. O painel rola por conta própria (`overflow-y-auto`
        // aqui, não na nav inteira) — o rodapé (perfil/tema/sair) fica
        // sempre visível.
        <div className="flex flex-1 min-h-0 gap-1">
          <ModuloRail modulos={modulosVisiveis} ativo={moduloAtivo} onSelecionar={setModuloEscolhido} />
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 -mr-0.5">
            <ConteudoModulo
              modulo={moduloAtivo} comCabecalhos
              navPrincipalFinanceiroVisivel={navPrincipalFinanceiroVisivel}
              navPrincipalInvestimentosVisivel={navPrincipalInvestimentosVisivel}
              navFerramentasVisivel={navFerramentasVisivel}
              liberados={liberados} relatorios={relatorios}
              onFecharMenuMobile={onMobileClose}
            />
          </div>
        </div>
      )}

      {/* Rodapé - fixo no fundo, sempre visível */}
      <div className={`pt-3 border-t border-blue-400/30 bg-av-dark ${colapsado ? 'flex flex-col items-center gap-2' : ''}`}>
        {/* Aviso de logout iminente (último minuto) — só aparece quando perto de expirar */}
        <ContagemLogout colapsado={colapsado} />
        {!colapsado && (
          <div className="w-full mb-2 px-1 py-1">
            <p className="text-[16px] font-semibold text-white truncate">{nome}</p>
            <p className="text-[14px] text-blue-300/60 truncate">{email}</p>
          </div>
        )}
        <div className={`flex items-center gap-1 ${colapsado ? 'flex-col' : 'px-1'}`}>
          <button
            onClick={() => navigate('/perfil')}
            className="p-2 rounded-lg text-white/70 hover:text-blue-400 hover:bg-blue-400/10 transition-colors flex-shrink-0"
            title="Perfil"
          >
            <Settings size={15}/>
          </button>
          <button
            onClick={toggle}
            className="p-2 rounded-lg text-white/70 hover:text-av-amber hover:bg-av-amber/15 transition-colors flex-shrink-0"
            title={dark ? 'Tema claro' : 'Tema escuro'}
          >
            {dark ? <Sun size={15}/> : <Moon size={15}/>}
          </button>
          <button
            onClick={signOut}
            className="flex-1 flex items-center gap-2 px-2 py-2 rounded-lg text-white/70 hover:text-red-400 hover:bg-red-400/10 transition-colors"
            title="Sair"
          >
            <LogOut size={15}/>
            {!colapsado && <span className="text-[16px] font-medium">Sair</span>}
          </button>
        </div>
        {!colapsado && (
          <div className="mt-2 px-1">
            <AppVersion />
          </div>
        )}
      </div>
    </nav>

      {/* Colapsar — só no desktop; fora da nav pra não ser cortado pelo
          overflow-y-auto dela (ver comentário no wrapper acima).
          z-[100]: o botão fica -right-3 (poking 12px pra fora da sidebar,
          "a cavalo" da borda), invadindo o território do <main> ao lado —
          páginas com barra de filtro sticky logo no topo (Lançamentos z-20,
          Relatórios z-50, ambas com -mx-5 que estende a barra até essa
          borda) pintavam por cima do botão, que só tinha z-10 (achado real:
          botão sumindo em /lancamentos e /relatorios). z-50 é o teto atual
          de qualquer barra sticky "normal" de página — z-[100] fica acima
          de todas com folga, mas ainda bem abaixo dos modais/drawers do
          app (z-[150] a z-[300]), que devem continuar cobrindo o botão
          normalmente quando abertos. */}
      {isDesktop && (
        <button
          onClick={() => setCollapsed(v => !v)}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="absolute -right-3 top-6 z-[100] w-6 h-6 rounded-full bg-av-dark border border-blue-400/30 flex items-center justify-center text-white/60 hover:text-av-green hover:border-av-green/50 transition-colors shadow-md"
        >
          {collapsed ? <ChevronRight size={12}/> : <ChevronLeft size={12}/>}
        </button>
      )}
      </div>
    </>
  )
}
