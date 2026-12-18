// src/pages/LandingPage.tsx
//
// Página pública de propaganda, exibida na raiz "/" para visitantes NÃO
// autenticados (ver PrivateRoute em App.tsx — é a única exceção onde "/"
// não exige login; qualquer outro link interno continua redirecionando pro
// /login normalmente). Usuário autenticado nunca vê esta página: "/" some
// direto para o Dashboard nesse caso.
//
// Os "prints" de tela (componentes Mockup*)
// são mockups ilustrativos desenhados em CSS/SVG, não screenshots reais do
// app nem dados de usuário de verdade — decisão consciente para não expor
// dados de uma conta real numa página pública. As artes dos mascotes (Arquiteta,
// Raposa, Sábio, Gato — ver "Mascotes + IA" no CLAUDE.md) vêm dos sprites já
// usados dentro do app (public/mascotes/), dando um tom mais leve à página.

import { useEffect, type ReactNode, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import {
  Wallet, Repeat, ArrowLeftRight, FolderTree, BarChart3, FileUp,
  Target, TrendingUp, LineChart, Coins, Landmark, Sparkles, ArrowRight,
  Layers, FileText, Users, ShieldCheck, UserRound, Calculator,
  StickyNote, Table, Search, CalendarClock, Link2, Scale, Bell, Mic, Smartphone, Newspaper, Receipt,
  CalendarDays, RefreshCw, Sun, PartyPopper, Repeat2, GitCompare, PiggyBank, Mail, Palette,
} from 'lucide-react'
import { APP_VERSION } from '../config/version'

const LogoSVG = () => (
  <svg width="40" height="40" viewBox="0 0 64 64">
    <path d="M32,10 L14,50" fill="none" stroke="#4da6ff" strokeWidth="4" strokeLinecap="round"/>
    <path d="M32,10 L50,50" fill="none" stroke="#4da6ff" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="32" cy="10" r="3.5" fill="#4da6ff"/>
    <polyline points="14,50 26,38 38,42 50,26"
      fill="none" stroke="#00c896" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="50" cy="26" r="4.5" fill="#f0b429"/>
  </svg>
)

interface Feature {
  icon: typeof Wallet
  titulo: string
  descricao: string
}

// Blob de cor desfocado — o "glow" atrás de mascotes e da hero, reaproveitado
// em várias seções com cor/posição diferentes.
function Blob({ cor, className }: { cor: string; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`absolute rounded-full blur-3xl pointer-events-none ${className ?? ''}`}
      style={{ background: cor }}
    />
  )
}

// Mascote flutuante com glow atrás. `delay`/`duracao` dessincronizam a
// flutuação entre instâncias na mesma tela.
function Mascote({ src, cor, delay = 0, duracao = 6, className = '' }: {
  src: string
  cor: string
  delay?: number
  duracao?: number
  className?: string
}) {
  const style: CSSProperties = {
    animation: `flutuar ${duracao}s ease-in-out ${delay}s infinite`,
  }
  return (
    <div className={`relative ${className}`}>
      <Blob cor={cor} className="inset-0 opacity-25" />
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className="relative w-full h-auto drop-shadow-2xl"
        style={style}
        data-flutua
      />
    </div>
  )
}

// Títulos em Alegreya (serifa humanista já carregada pelo app); o corpo segue
// em Space Grotesk, a fonte padrão do sistema.
const DISPLAY = "font-['Alegreya',serif]"

const bgGrid = 'repeating-linear-gradient(0deg,transparent,transparent 19px,#4da6ff 19px,#4da6ff 20px),repeating-linear-gradient(90deg,transparent,transparent 19px,#4da6ff 19px,#4da6ff 20px)'

// Recurso numa lista com filete no topo — sem caixa, sem elevação. O ícone
// herda a cor do módulo; o filete é o "traço" da prancha.
function ItemRecurso({ icon: Icon, titulo, descricao, cor }: Feature & { cor: string }) {
  return (
    <div className="border-t border-white/10 pt-4 pb-2">
      <h3 className="flex items-center gap-2 text-white font-semibold text-[16px] mb-1">
        <Icon size={16} style={{ color: cor }} className="flex-shrink-0" aria-hidden="true" />
        {titulo}
      </h3>
      <p className="text-white/60 text-[15px] leading-relaxed max-w-[44ch]">{descricao}</p>
    </div>
  )
}

// Cota: linha de dimensão de desenho técnico, com um texto que explica o que
// está sendo "medido". É o único toque de planta da página (o nome é Arquiteto).
function Cota({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-av-blue text-[13px] mb-2.5" aria-hidden="true">
      <span className="h-3 w-px bg-current" />
      <span className="h-px flex-1 bg-current opacity-40" />
      <span className="whitespace-nowrap">{children}</span>
      <span className="h-px flex-1 bg-current opacity-40" />
      <span className="h-3 w-px bg-current" />
    </div>
  )
}

// Moldura estilo "janela do app" que envolve cada mockup ilustrativo.
function MockupFrame({ children }: { children: ReactNode }) {
  return (
    <div className="w-full rounded-2xl border border-white/10 bg-[#0d1220] shadow-2xl overflow-hidden">
      <div className="flex items-center gap-1.5 px-4 py-3 border-b border-white/10 bg-white/[0.03]">
        <span className="w-2.5 h-2.5 rounded-full bg-red-400/50" />
        <span className="w-2.5 h-2.5 rounded-full bg-av-amber/50" />
        <span className="w-2.5 h-2.5 rounded-full bg-av-green/50" />
      </div>
      <div className="p-5">{children}</div>
    </div>
  )
}

function MockupDashboard() {
  const barras = [40, 62, 50, 78, 58, 90]
  const lancamentos = [
    { cor: '#4da6ff', nome: 'Salário',       valor: '+ R$ 6.200,00' },
    { cor: '#f0b429', nome: 'Supermercado',  valor: '– R$ 480,00'   },
    { cor: '#00c896', nome: 'Transferência', valor: '– R$ 1.000,00' },
  ]
  return (
    <MockupFrame>
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-white/40 text-[12px]">Saldo total</p>
          <p className="text-white text-2xl font-bold">R$ 18.420,00</p>
        </div>
        <span className="text-av-green text-[13px] font-semibold bg-av-green/10 border border-av-green/30 rounded-full px-2.5 py-1">
          +12,4%
        </span>
      </div>
      <div className="flex items-end gap-2 h-24 mb-5">
        {barras.map((h, i) => (
          <div key={i} className="flex-1 rounded-t-md"
            style={{ height: `${h}%`, background: i === barras.length - 1 ? '#00c896' : 'rgba(255,255,255,0.12)' }} />
        ))}
      </div>
      <div className="space-y-2.5">
        {lancamentos.map(l => (
          <div key={l.nome} className="flex items-center justify-between text-[13px]">
            <span className="flex items-center gap-2 text-white/70">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: l.cor }} />
              {l.nome}
            </span>
            <span className="text-white/50">{l.valor}</span>
          </div>
        ))}
      </div>
    </MockupFrame>
  )
}

function MockupObjetivos() {
  const itens = [
    { emoji: '💰', nome: 'Patrimônio',       pct: 68 },
    { emoji: '🎯', nome: 'Renda recorrente', pct: 42 },
    { emoji: '📈', nome: 'Evolução anual',   pct: 85 },
  ]
  return (
    <MockupFrame>
      <div className="space-y-5">
        {itens.map(it => (
          <div key={it.nome}>
            <div className="flex items-center justify-between mb-1.5 text-[13px]">
              <span className="text-white/70 flex items-center gap-1.5">
                <span>{it.emoji}</span>{it.nome}
              </span>
              <span className="text-white/40">{it.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full rounded-full bg-av-amber" style={{ width: `${it.pct}%` }} />
            </div>
          </div>
        ))}
      </div>
    </MockupFrame>
  )
}

function MockupInvestimentos() {
  const ativos = [
    { tk: 'PETR4',        dy: '9,8%'  },
    { tk: 'MXRF11',       dy: '11,2%' },
    { tk: 'Tesouro IPCA+', dy: '6,4%' },
  ]
  return (
    <MockupFrame>
      <div className="flex items-center gap-5 mb-5">
        <svg width="84" height="84" viewBox="0 0 36 36" className="-rotate-90 flex-shrink-0">
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="#4da6ff" strokeWidth="4"
            strokeDasharray="37 97.4" strokeLinecap="round" />
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="#00c896" strokeWidth="4"
            strokeDasharray="34 97.4" strokeDashoffset="-37" strokeLinecap="round" />
          <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f0b429" strokeWidth="4"
            strokeDasharray="26 97.4" strokeDashoffset="-71" strokeLinecap="round" />
        </svg>
        <div className="text-[13px] space-y-1.5">
          <span className="flex items-center gap-2 text-white/70"><span className="w-2 h-2 rounded-full bg-av-blue" />Ações · 38%</span>
          <span className="flex items-center gap-2 text-white/70"><span className="w-2 h-2 rounded-full bg-av-green" />FIIs · 35%</span>
          <span className="flex items-center gap-2 text-white/70"><span className="w-2 h-2 rounded-full bg-av-amber" />Renda fixa · 27%</span>
        </div>
      </div>
      <div className="space-y-2.5 pt-1 border-t border-white/10">
        {ativos.map(a => (
          <div key={a.tk} className="flex items-center justify-between text-[13px] pt-2.5">
            <span className="text-white/70 font-medium">{a.tk}</span>
            <span className="text-av-green">DY {a.dy}</span>
          </div>
        ))}
      </div>
    </MockupFrame>
  )
}

function MockupMurais() {
  const linhas = [['Luz', '180,00'], ['Internet', '99,90'], ['Condomínio', '620,00']]
  return (
    <MockupFrame>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-sm p-3 -rotate-1 shadow-lg" style={{ background: '#fef08a', color: '#1f2937' }}>
          <table className="w-full text-[11px] border-collapse">
            <tbody>
              {linhas.map(([item, valor]) => (
                <tr key={item}>
                  <td className="border border-black/20 px-1">{item}</td>
                  <td className="border border-black/20 px-1 text-right">{valor}</td>
                </tr>
              ))}
              <tr className="font-bold bg-black/10">
                <td className="border border-black/20 px-1">Total</td>
                <td className="border border-black/20 px-1 text-right">899,90</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="space-y-3">
          <div className="rounded-sm p-3 rotate-2 shadow-lg text-[12px] leading-snug" style={{ background: '#93c5fd', color: '#1f2937' }}>
            Renovar o seguro do carro
            <span className="flex items-center gap-1 mt-1.5 text-[10px] font-semibold"><CalendarClock size={10} /> vence sexta</span>
          </div>
          <div className="rounded-sm p-3 -rotate-2 shadow-lg text-[12px] leading-snug" style={{ background: '#86efac', color: '#1f2937' }}>
            Aportar no Tesouro
            <span className="flex items-center gap-1 mt-1.5 text-[10px] font-semibold"><Link2 size={10} /> objetivo</span>
          </div>
        </div>
      </div>
    </MockupFrame>
  )
}

function MockupPrevisao() {
  return (
    <MockupFrame>
      <p className="text-white/40 text-[12px]">Saldo previsto em 6 meses</p>
      <p className="text-white text-2xl font-bold mb-3">R$ 24.180,00</p>
      <svg viewBox="0 0 200 70" className="w-full h-24" aria-hidden="true">
        <polyline points="0,48 34,52 68,38 100,42" fill="none" stroke="#4da6ff" strokeWidth="2.5" strokeLinecap="round" />
        <polyline points="100,42 134,28 168,32 200,12" fill="none" stroke="#00c896" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="5 4" />
        <circle cx="100" cy="42" r="3.5" fill="#f0b429" />
      </svg>
      <div className="flex items-center justify-between text-[13px] pt-3 border-t border-white/10">
        <span className="text-white/70">Previsto x Realizado</span>
        <span className="text-av-green">97%</span>
      </div>
    </MockupFrame>
  )
}

function MockupAgenda() {
  const dias = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
  const eventos: Array<{ col: number; top: number; h: number; cor: string; txt: string }> = [
    { col: 1, top: 8,  h: 26, cor: '#4da6ff', txt: 'Reunião' },
    { col: 3, top: 30, h: 34, cor: '#00c896', txt: 'Dentista' },
    { col: 4, top: 12, h: 22, cor: '#f0b429', txt: 'Fatura' },
  ]
  return (
    <MockupFrame>
      <div className="flex items-center justify-between mb-3">
        <p className="text-white text-[14px] font-semibold">Dezembro</p>
        <span className="flex items-center gap-1.5 text-white/60 text-[12px]">
          ☀️ 28° <span className="text-white/30">Previsão 16 dias</span>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-white/40 mb-1.5">
        {dias.map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className="relative grid grid-cols-7 gap-1.5 h-24">
        {dias.map((_, i) => <div key={i} className="rounded-md bg-white/[0.04] border border-white/5" />)}
        {eventos.map(e => (
          <div key={e.txt}
            className="absolute rounded-md px-1 text-[10px] font-semibold text-av-dark overflow-hidden"
            style={{
              left: `calc(${e.col} * (100% / 7) + 2px)`, width: 'calc(100% / 7 - 6px)',
              top: `${e.top}%`, height: `${e.h}%`, background: e.cor,
            }}>
            {e.txt}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-[13px] pt-3 mt-3 border-t border-white/10">
        <span className="text-white/70">🎉 Natal · feriado nacional</span>
        <span className="text-av-green text-[12px]">Google / Outlook</span>
      </div>
    </MockupFrame>
  )
}

function Secao({ id, titulo, resumo, cota, cor, features, mockup, mascote, reverso = false }: {
  id: string
  titulo: string
  resumo: string
  cota: string
  cor: string
  features: Feature[]
  mockup: ReactNode
  mascote: ReactNode
  reverso?: boolean
}) {
  return (
    <section aria-labelledby={id} className="w-full max-w-5xl mx-auto px-4 py-16">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-center mb-10">
        <div className={reverso ? 'lg:order-2' : ''}>
          <span className="block h-1 w-10 rounded-full mb-5" style={{ background: cor }} aria-hidden="true" />
          <h2 id={id} className={`${DISPLAY} text-white text-3xl md:text-[40px] font-bold leading-[1.1] mb-4`}>{titulo}</h2>
          <p className="text-white/60 text-[17px] leading-relaxed max-w-[42ch]">{resumo}</p>
        </div>
        <div className={`relative flex items-center gap-4 ${reverso ? 'lg:order-1' : ''}`}>
          {/* Ordem SEM prefixo de breakpoint (ao contrário do wrapper acima):
              a mascote precisa ficar do lado certo do mockup — e portanto
              apontar pra ele — assim que aparece (sm:), não só a partir do lg. */}
          <div className={`flex-1 min-w-0 ${reverso ? 'order-2' : ''}`}>
            <Cota>{cota}</Cota>
            {mockup}
          </div>
          <div className={`hidden sm:block w-24 md:w-28 flex-shrink-0 ${reverso ? 'order-1' : ''}`}>{mascote}</div>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-3">
        {features.map(f => <ItemRecurso key={f.titulo} {...f} cor={cor} />)}
      </div>
    </section>
  )
}

export default function LandingPage() {
  // Força tema escuro na landing, independente da preferência salva do
  // navegador — mesmo tratamento do LoginPage, já que ambas são telas
  // públicas fora do app autenticado (o toggle claro/escuro só existe
  // dentro do app, em Perfil).
  useEffect(() => {
    const html = document.documentElement
    const hadDark = html.classList.contains('dark')
    html.classList.add('dark')
    return () => { if (!hadDark) html.classList.remove('dark') }
  }, [])

  return (
    <div className="relative min-h-screen bg-av-dark overflow-x-hidden">
      <style>{`
        @media (prefers-reduced-motion: reduce) { [data-flutua] { animation: none !important; } }
        .lp-link:focus-visible { outline: 2px solid #4da6ff; outline-offset: 3px; }
      `}</style>

      {/* Grade de planta: só atrás do hero e esmaecendo para baixo (mais que isso vira cliché de "blueprint"). */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[640px] opacity-[0.07] pointer-events-none"
        style={{
          backgroundImage: bgGrid,
          WebkitMaskImage: 'linear-gradient(to bottom, #000 30%, transparent)',
          maskImage: 'linear-gradient(to bottom, #000 30%, transparent)',
        }}
      />

      {/* Header */}
      <header className="sticky top-0 z-20 backdrop-blur-md bg-av-dark/80 border-b border-white/5">
        <div className="relative flex items-center justify-between max-w-5xl mx-auto px-4 py-4">
          <div className="flex items-center gap-2.5">
            <LogoSVG />
            <span className={`${DISPLAY} text-white font-bold text-[17px] sm:text-[20px] whitespace-nowrap`}>Arquiteto de Valor</span>
          </div>
          <div className="flex items-center gap-1 sm:gap-3">
            <Link to="/login" className="lp-link text-white/70 hover:text-white text-[15px] font-medium transition-colors px-2 rounded">
              Entrar
            </Link>
            <Link to="/cadastro"
              className="lp-link bg-av-green text-av-dark font-semibold rounded-lg px-4 py-2 text-[15px] whitespace-nowrap hover:bg-av-green/90 transition-colors">
              Criar conta
            </Link>
          </div>
        </div>
      </header>

      {/* Hero — o painel do app, "cotado" como numa planta */}
      <section className="relative max-w-5xl mx-auto px-4 pt-16 pb-24 sm:pb-44">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-12 items-center">
          <div>
            <h1 className={`${DISPLAY} text-white text-[40px] md:text-6xl font-bold leading-[1.05] max-w-[15ch]`}>
              Seu dinheiro, medido e desenhado com cuidado.
            </h1>
            <p className="text-white/70 text-[17px] md:text-[19px] mt-6 max-w-[38ch] leading-relaxed">
              Lançamentos, metas, investimentos, agenda e notas no mesmo lugar,
              com relatórios que mostram para onde vai cada real.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mt-9">
              <Link to="/cadastro"
                className="lp-link flex items-center justify-center gap-2 bg-av-green text-av-dark font-semibold rounded-lg px-6 py-3 text-[16px] hover:bg-av-green/90 transition-colors">
                Criar conta grátis
              </Link>
              <Link to="/login"
                className="lp-link text-center border border-white/20 text-white font-semibold rounded-lg px-6 py-3 text-[16px] hover:border-white/40 transition-colors">
                Já tenho conta
              </Link>
            </div>
          </div>

          <div className="relative">
            <Cota>saldo de todas as contas, num só número</Cota>
            <MockupDashboard />
            <div className="flex items-start gap-3 mt-3 text-av-blue text-[13px]" aria-hidden="true">
              <span className="mt-1.5 w-8 h-px bg-current opacity-60 flex-shrink-0" />
              <span>cada lançamento já entra na categoria certa</span>
            </div>
            <div className="hidden sm:block absolute right-2 top-full -mt-6 w-28 md:w-32 pointer-events-none">
              <img
                src="/mascotes/arquiteta-comprimento-inicio.png"
                alt="Mascote Arquiteta acenando, de boas-vindas"
                className="w-full h-auto drop-shadow-2xl"
                style={{ animation: 'flutuar 7s ease-in-out infinite' }}
                data-flutua
              />
            </div>
          </div>
        </div>
      </section>

      {/* Diferenciais */}
      <section aria-labelledby="lp-porque" className="relative max-w-5xl mx-auto px-4 pb-8">
        <h2 id="lp-porque" className={`${DISPLAY} text-white text-3xl md:text-[40px] font-bold leading-[1.1] mb-8 max-w-[22ch]`}>
          Extrato, metas e carteira na mesma base
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-3">
          {([
            { icon: Layers, titulo: 'Tudo em um lugar', descricao: 'Um provento vira lançamento e entra no seu patrimônio, sem digitar duas vezes.' },
            { icon: FileText, titulo: 'IA que lê os relatórios', descricao: 'Resume em português simples os relatórios dos seus FIIs, ações e stocks, e diz o que significam para você.' },
            { icon: Users, titulo: 'Conta conjunta', descricao: 'Compartilhe só o que quiser: módulos, contas, e se a pessoa apenas vê ou também edita.' },
            { icon: ShieldCheck, titulo: 'Seus dados, só seus', descricao: 'Cada usuário enxerga apenas o que é seu. A IA usa a sua própria chave e o app Android tem login por digital.' },
          ] as Feature[]).map(f => <ItemRecurso key={f.titulo} {...f} cor="#00c896" />)}
        </div>
      </section>

      {/* Financeiro básico */}
      <Secao
        id="lp-financeiro"
        titulo="Financeiro"
        resumo="Tudo o que você já controla numa planilha, só que automático: o sistema lança, soma e organiza."
        cota="um painel para todas as contas"
        cor="#4da6ff"
        mockup={<MockupDashboard/>}
        mascote={
          // Mascote fica à DIREITA do mockup nesta seção (reverso=false) —
          // precisa apontar pra ESQUERDA, de volta pro mockup.
          <Mascote src="/mascotes/arquiteta-apontando-esquerda.png" cor="#4da6ff" delay={0.2} duracao={6.5} />
        }
        features={[
          { icon: Wallet, titulo: 'Contas', descricao: 'Corrente, cartão, investimento e carteira — saldo sempre atualizado em um painel só.' },
          { icon: Repeat, titulo: 'Recorrência e parcelas', descricao: 'Cadastre uma vez e o sistema lança sozinho: mensal, semanal, anual ou parcelado.' },
          { icon: ArrowLeftRight, titulo: 'Transferências', descricao: 'Mova dinheiro entre contas com um lançamento só — débito e crédito sempre em par.' },
          { icon: FolderTree, titulo: 'Categorias', descricao: 'Organize receitas e despesas em categorias e subcategorias do seu jeito.' },
          { icon: BarChart3, titulo: 'Orçamento e relatórios', descricao: 'Visão mensal do saldo, comparativos e para onde o dinheiro está indo.' },
          { icon: FileUp, titulo: 'Importação de fatura', descricao: 'Suba o PDF da fatura do cartão e o sistema reconhece e lança os itens pra você.' },
        ]}
      />

      {/* Objetivos */}
      <Secao
        id="lp-objetivos"
        titulo="Objetivos"
        resumo="Defina a meta e acompanhe o progresso, que o sistema calcula sozinho a partir dos seus lançamentos."
        cota="progresso medido, não estimado"
        cor="#f0b429"
        reverso
        mockup={<MockupObjetivos/>}
        mascote={
          // reverso=true: mascote fica à ESQUERDA do mockup — aponta pra DIREITA.
          <Mascote src="/mascotes/raposa-apontando-direita.png" cor="#f0b429" delay={0.4} duracao={5.5} />
        }
        features={[
          { icon: Target, titulo: 'Patrimônio', descricao: 'Defina um valor a juntar e acompanhe o saldo acumulado das suas contas rumo à meta.' },
          { icon: Coins, titulo: 'Renda recorrente', descricao: 'Acompanhe a evolução da sua receita média numa categoria ao longo do tempo.' },
          { icon: TrendingUp, titulo: 'Evolução anual', descricao: 'Veja o percentual de evolução de uma categoria de um ano para o outro.' },
        ]}
      />

      {/* Investimentos */}
      <Secao
        id="lp-investimentos"
        titulo="Investimentos"
        resumo="Sua carteira, seus dividendos e uma IA que lê os relatórios por você."
        cota="carteira por classe de ativo"
        cor="#00c896"
        mockup={<MockupInvestimentos/>}
        mascote={
          // Mascote à DIREITA do mockup (reverso=false) — aponta pra ESQUERDA.
          <Mascote src="/mascotes/sabio-apontando-esquerda.png" cor="#00c896" delay={0.1} duracao={6} />
        }
        features={[
          { icon: LineChart, titulo: 'Carteira completa', descricao: 'Ações, FIIs, renda fixa, tesouro direto, cripto e stocks/ETFs num só painel.' },
          { icon: Landmark, titulo: 'Dividendos e DY/YoC', descricao: 'Proventos organizados com Dividend Yield e Yield on Cost calculados automaticamente.' },
          { icon: Sparkles, titulo: 'Conselho de mentores', descricao: 'Vários mentores de IA avaliam os ativos da sua carteira, e você recebe a síntese das opiniões.' },
          { icon: FileText, titulo: 'Análise de relatórios', descricao: 'A IA lê o relatório gerencial dos FIIs, o resultado das ações (CVM) e os 10-Q/10-K das stocks (SEC) e aponta pontos fortes e de atenção.' },
          { icon: UserRound, titulo: 'Análise "Para você"', descricao: 'Cruza a análise com o seu perfil, o peso do ativo na carteira e há quanto tempo você o tem. Não é recomendação de compra ou venda.' },
          { icon: Calculator, titulo: 'Preço Teto e Valor Justo', descricao: 'Para ações, o preço teto (Bazin) e o valor justo (Graham), calculados com os seus dividendos e os dados oficiais.' },
          { icon: Newspaper, titulo: 'Notícias da carteira', descricao: 'Manchetes sobre os seus ativos e setores, que o mentor pode resumir, interpretar e conversar com você.' },
          { icon: Receipt, titulo: 'Apoio ao Imposto de Renda', descricao: 'Apuração mensal das vendas, DARF, bens e direitos e proventos do ano. É um apoio, não a apuração oficial.' },
          { icon: Mail, titulo: 'Assembleias e e-mails', descricao: 'Acompanhe assembleias dos fundos e encaminhe e-mails de corretoras e gestoras para um endereço seu, que o sistema organiza.' },
          { icon: Coins, titulo: 'Preço médio a cada operação', descricao: 'Veja a quantidade de cotas e o preço médio que ficaram depois de cada compra ou venda.' },
        ]}
      />

      {/* Agenda */}
      <Secao
        id="lp-agenda"
        titulo="Agenda"
        resumo="Compromissos, vencimentos e datas de proventos no mesmo calendário."
        cota="semana com compromissos e clima"
        cor="#00c896"
        reverso
        mockup={<MockupAgenda/>}
        mascote={
          <Mascote src="/mascotes/sabio-apontando-direita.png" cor="#00c896" delay={0.2} duracao={6.4} />
        }
        features={[
          { icon: CalendarDays, titulo: 'Dia, Semana, Mês e Ano', descricao: 'Calendário completo com horário, vários dias, cor, local e repetição. Arraste para mudar o dia, o horário ou a duração.' },
          { icon: RefreshCw, titulo: 'Google Agenda e Outlook', descricao: 'Assine a sua agenda por link ou importe um arquivo .ics, e veja as agendas externas junto com as suas (só leitura).' },
          { icon: Sun, titulo: 'Previsão do tempo', descricao: 'Previsão de 16 dias da cidade que você escolher, com o clima desenhado no fundo de cada dia.' },
          { icon: PartyPopper, titulo: 'Feriados', descricao: 'Feriados nacionais já calculados e os feriados da sua cidade ou estado, que você mesmo cadastra.' },
          { icon: Landmark, titulo: 'Datas da B3', descricao: 'Data COM e pagamento de proventos dos seus FIIs e ações aparecem no calendário, inclusive as datas previstas.' },
          { icon: Bell, titulo: 'Avisos do dia', descricao: 'Receba no navegador ou no app os compromissos e lembretes do dia, na hora que você escolher.' },
        ]}
      />

      {/* Murais e notas */}
      <Secao
        id="lp-murais"
        titulo="Murais e notas"
        resumo="Seus planos em post-its, ligados aos seus lançamentos, objetivos e ativos."
        cota="nota com tabela e total"
        cor="#f0b429"
        reverso
        mockup={<MockupMurais/>}
        mascote={
          <Mascote src="/mascotes/gato-apontando-direita.png" cor="#f0b429" delay={0.3} duracao={5.8} />
        }
        features={[
          { icon: StickyNote, titulo: 'Quadros de notas', descricao: 'Colunas de largura livre e post-its que você arrasta, colore e põe lado a lado, além de notas soltas para recados rápidos.' },
          { icon: Table, titulo: 'Tabelas com total', descricao: 'Monte tabelas dentro da nota, ajuste as colunas e some os valores como numa planilha.' },
          { icon: Calculator, titulo: 'Calculadora na nota', descricao: 'Selecione os valores de uma coluna e a calculadora já mostra a soma.' },
          { icon: Link2, titulo: 'Notas que se conectam', descricao: 'Dê prazo e ligue a nota a um lançamento, objetivo ou ativo da carteira.' },
          { icon: Search, titulo: 'Busca nas notas', descricao: 'Ache um texto em todos os murais de uma vez, ou só no quadro aberto.' },
          { icon: CalendarClock, titulo: 'Mural Agenda', descricao: 'Seus lembretes organizados sozinhos em Atrasados, Hoje, Próximos e Concluídos.' },
        ]}
      />

      {/* Planejamento e ferramentas */}
      <Secao
        id="lp-planejamento"
        titulo="Planejamento e ferramentas"
        resumo="Enxergue os próximos meses antes que eles cheguem."
        cota="saldo real e saldo previsto"
        cor="#4da6ff"
        mockup={<MockupPrevisao/>}
        mascote={
          <Mascote src="/mascotes/arquiteta-apontando-esquerda-acima.png" cor="#4da6ff" delay={0.5} duracao={6.2} />
        }
        features={[
          { icon: LineChart, titulo: 'Previsão de caixa', descricao: 'Veja quanto terá em conta de 1 a 12 meses à frente, com alerta do primeiro dia no vermelho.' },
          { icon: Scale, titulo: 'Previsto x Realizado', descricao: 'Compare o que foi projetado com o que foi pago ou recebido e exporte para Excel.' },
          { icon: Repeat2, titulo: 'Gastos recorrentes', descricao: 'O sistema encontra assinaturas e cobranças que se repetem no seu extrato, mesmo as que você nunca cadastrou como recorrentes.' },
          { icon: GitCompare, titulo: 'Comparativos e evolução', descricao: 'Compare períodos e acompanhe os mesmos meses em vários anos, em valor, % da receita ou corrigido pela inflação.' },
          { icon: PiggyBank, titulo: 'Projeção de economia', descricao: 'Veja quanto você pode guardar nos próximos meses com base no seu próprio histórico.' },
          { icon: Calculator, titulo: 'Calculadoras', descricao: 'Renda fixa, à vista ou parcelado, alugar ou comprar, financeira e um simulador HP-12C.' },
          { icon: Bell, titulo: 'Notificações', descricao: 'Avisos de contas do dia, vencimento da fatura e Data COM, no navegador ou no app.' },
          { icon: Mic, titulo: 'Lançamento por voz', descricao: 'No app Android, fale o gasto e revise antes de salvar.' },
          { icon: Palette, titulo: 'Mentores e temas', descricao: 'Escolha o seu mascote e o tema do sistema, e ajuste o tamanho da letra para ficar confortável de ler.' },
          { icon: Smartphone, titulo: 'App Android', descricao: 'O mesmo sistema no celular, com login por digital e atualização automática.' },
        ]}
      />

      {/* CTA final */}
      <section aria-labelledby="lp-cta" className="relative max-w-5xl mx-auto px-4 py-20">
        <div className="relative grid grid-cols-1 sm:grid-cols-[1fr_auto] items-center gap-8 border-t border-white/10 pt-12">
          <div>
            <h2 id="lp-cta" className={`${DISPLAY} text-white text-3xl md:text-[40px] font-bold leading-[1.1] mb-3 max-w-[20ch]`}>
              Comece a organizar suas finanças hoje
            </h2>
            <p className="text-white/60 text-[17px] mb-7">É grátis e leva menos de um minuto.</p>
            <Link to="/cadastro"
              className="lp-link inline-flex items-center justify-center gap-2 bg-av-green text-av-dark font-semibold rounded-lg px-7 py-3 text-[16px] hover:bg-av-green/90 transition-colors">
              Criar conta grátis
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
          <div className="hidden sm:block w-32">
            <Mascote src="/mascotes/gato-feliz.png" cor="#4da6ff" duracao={5} />
          </div>
        </div>
      </section>

      <footer className="relative text-center text-white/40 text-[14px] py-6 border-t border-white/5">
        Arquiteto de Valor · v{APP_VERSION}
      </footer>
    </div>
  )
}
