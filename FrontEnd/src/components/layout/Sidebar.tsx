import { useEffect, useRef, useState } from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import {
  LayoutDashboard, List, CreditCard, Tag, Target,
  ArrowLeftRight, FileText, Moon, Sun, LogOut,
  ChevronLeft, ChevronRight, ChevronDown, Settings, GitCompare, Repeat2, TrendingUp, X,
  Receipt, Calculator, CalendarClock, Newspaper, Scale, ArrowUp, ArrowDown, ArrowUpDown,
} from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'
import { useAuth } from '../../hooks/useAuth'
import { useUsuarioPerfil } from '../../hooks/useUsuarioPerfil'
import AppVersion from '../ui/AppVersion'
import ContagemLogout from '../ui/ContagemLogout'
import SeletorEspaco from '../ui/SeletorEspaco'
import { useOrdemMenu } from '../../hooks/useOrdemMenu'
import { useModulosLiberados } from '../../hooks/useModulosLiberados'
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
  children?: NavChild[]
}

// `modulo`: módulo de agregado exigido pelo item — oculto em "Conta de Fulano"
// quando o dono não liberou (ver useModulosLiberados).
const navPrincipal: (NavItem & { modulo: ModuloAgregado })[] = [
  { to: '/',            icon: <LayoutDashboard size={15}/>, label: 'Painel principal', modulo: 'EXTRATO'       },
  { to: '/lancamentos', icon: <List size={15}/>,            label: 'Extratos',         modulo: 'EXTRATO'       },
  { to: '/objetivos',   icon: <Target size={15}/>,          label: 'Objetivos',        modulo: 'OBJETIVOS'     },
  { to: '/investimentos', icon: <TrendingUp size={15}/>,    label: 'Investimentos',    modulo: 'INVESTIMENTOS' },
  { to: '/noticias',    icon: <Newspaper size={15}/>,       label: 'Notícias',         modulo: 'INVESTIMENTOS' },
]
const navCadastros: NavItem[] = [
  { to: '/contas',     icon: <CreditCard size={15}/>, label: 'Contas' },
  { to: '/categorias', icon: <Tag size={15}/>,        label: 'Categorias' },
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
      {!collapsed && (
        <p className="text-[14px] uppercase tracking-widest text-blue-400/50 px-2 mb-1">{label}</p>
      )}
      {items.map(item =>
        item.children && item.children.length > 0 ? (
          <NavExpandable key={item.to} item={item as NavItem & { children: NavChild[] }} collapsed={collapsed} onMover={onMover} />
        ) : (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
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
  const [collapsed, setCollapsed] = useState(false)
  const liberados = useModulosLiberados()
  const relatorios = useOrdemMenu('arqvalor:menu-relatorios', navRelatorios[0].children ?? [])
  const navPrincipalVisivel = navPrincipal.filter(i => !liberados || !i.modulo || liberados.has(i.modulo))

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
          ? `relative sticky top-0 z-[60] h-[100svh] min-h-0 flex-shrink-0 transition-all duration-300 ${colapsado ? 'w-[60px]' : 'w-[216px]'}`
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
            // expandido + clicar em Perfil.
            ? 'flex flex-col px-3 py-5 bg-av-dark h-full w-full overflow-y-auto rounded-r-2xl'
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

      <NavGroup label="Principal"   items={navPrincipalVisivel}   collapsed={colapsado} />
      <div className="h-px bg-blue-400/15 my-2" />
      <NavGroup label="Cadastros"   items={navCadastros}   collapsed={colapsado} />
      <div className="h-px bg-blue-400/15 my-2" />
      {(!liberados || liberados.has('EXTRATO')) && (
        <>
          <NavGroup label="Relatórios"  collapsed={colapsado} onMover={relatorios.mover}
            items={[{ ...navRelatorios[0], children: relatorios.ordenados }]} />
          <div className="h-px bg-blue-400/15 my-2" />
        </>
      )}
      <NavGroup label="Ferramentas" items={navFerramentas} collapsed={colapsado} />

      <div className="flex-1" />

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
