// src/pages/LancamentosPage.tsx
import { fonte } from '../lib/tamanhoFonte'
import { useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Capacitor } from '@capacitor/core'

import { useLocation } from 'react-router-dom'
import DrawerLancamento from '../components/ui/DrawerLancamento'
import BotaoNovoLancamento from '../components/ui/BotaoNovoLancamento'
import ModalLembrete from '../components/ui/ModalLembrete'
import { Pencil, Zap, Check, Repeat2, ArrowLeftRight, Search, X, RefreshCw, FileDown, ChevronUp, ChevronDown, ArrowUp, Filter, CalendarDays } from 'lucide-react'
import { FiltrosLancamentos } from '../components/ui/FiltrosLancamentos'
import LoadingMascote from '../components/ui/LoadingMascote'
import MascoteTutorial from '../components/ui/MascoteTutorial'
import TutorialTour from '../components/ui/TutorialTour'
import { TUTORIAL_EXTRATO } from '../lib/tutoriaisPaginas'
import { useLancamentos, fetchLancamentos, mesAdjacente, type Lancamento } from '../hooks/useLancamentos'
import { useContas } from '../hooks/useContas'
import { formatBRL, formatData, mesLabel, proximoMes, hojeLocal, STATUS_LABEL, STATUS_COR, STATUS_BG } from '../lib/utils'
import { apiMutate, apiFetch } from '../lib/api'
import { usePageState } from '../context/PageStateContext'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { useSaldoBaseMes } from '../hooks/useSaldoBaseMes'
import { useEmEspacoDeAgregado, usePermissaoModulo } from '../hooks/useEspacoAtivo'
import { IconeConta } from '../components/ui/IconeConta'
import { Toast, ModalExcluir } from '../components/ui/shared'
import { MonthPicker } from '../components/ui/MonthPicker'
import { ordenarPernasDeTransferencia } from '../lib/ordemTransferencias'

// ── Helpers de data ───────────────────────────────────────────
function fmtDataLabel(iso: string) {
  const d = new Date(iso + 'T12:00:00')
  const label = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}
function fmtDataCurta(iso: string) {
  const d = new Date(iso + 'T12:00:00')
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}
// Cor de cada transferência (par) na lista — alterna entre pares seguidos pra
// duas transferências em sequência não parecerem uma só.
const CORES_PAR = ['#818cf8', '#2dd4bf', '#fbbf24', '#f472b6', '#38bdf8', '#a3e635']

// Rótulo da perna dentro do par de transferência exibido junto.
const ROTULO_PERNA = { inicio: 'Transferência · saída', fim: 'Transferência · entrada' } as const

function agruparPorData<T extends { data: string }>(items: T[]): [string, T[]][] {
  const map = new Map<string, T[]>()
  for (const l of items) {
    const arr = map.get(l.data) ?? []
    arr.push(l)
    map.set(l.data, arr)
  }
  return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))
}
// ── Badge de status ───────────────────────────────────────────
function StatusBadge({ status, onClick }: { status: string; onClick?: () => void }) {
  const c = {
    label: STATUS_LABEL[status] ?? 'Pendente',
    bg:    STATUS_BG[status]    ?? STATUS_BG.PENDENTE,
    color: STATUS_COR[status]   ?? STATUS_COR.PENDENTE,
  }
  return (
    <span
      onClick={onClick}
      className={onClick ? 'cursor-pointer' : ''}
      style={{
        background: c.bg, color: c.color,
        fontSize: fonte(14), fontWeight: 700, padding: '2px 7px',
        borderRadius: 20, letterSpacing: '0.4px', whiteSpace: 'nowrap',
      }}
    >{c.label}</span>
  )
}

// ── Botão de ação ─────────────────────────────────────────────
function AcaoBtn({ onClick, title, color = '#8b92a8', children }: {
  onClick: (e: React.MouseEvent) => void; title: string; color?: string; children: React.ReactNode
}) {
  return (
    <button
      onClick={e => { e.stopPropagation(); onClick(e) }}
      title={title}
      className="w-7 h-7 rounded-md border border-white/10 flex items-center justify-center transition-all flex-shrink-0"
      style={{ color }}
      onMouseEnter={e => {
        const el = e.currentTarget as HTMLElement
        el.style.background = 'rgba(255,255,255,0.06)'
        el.style.borderColor = 'rgba(255,255,255,0.25)'
        el.style.color = '#e8eaf0'
      }}
      onMouseLeave={e => {
        const el = e.currentTarget as HTMLElement
        el.style.background = 'transparent'
        el.style.borderColor = 'rgba(255,255,255,0.1)'
        el.style.color = color
      }}
    >
      {children}
    </button>
  )
}

// ── Calendário de dias ────────────────────────────────────────
const DIAS_ABR = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function CalendarioStrip({ mes, diasComMovimento, hoje, onSelectDia, onDiaVazio }: {
  mes: string
  diasComMovimento: Set<string>
  hoje: string
  onSelectDia?: (data: string) => void
  onDiaVazio?: (data: string) => void
}) {
  const wrapRef      = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [escala,        setEscala]        = useState(1)
  const [alturaNatural, setAlturaNatural] = useState(0)
  const [ano, m]     = mes.split('-').map(Number)
  const totalDias    = new Date(ano, m, 0).getDate()
  const isMesCorrente = mes === hoje.slice(0, 7)

  // Quando a faixa de dias não cabe na largura disponível, encolhe tudo
  // proporcionalmente (como um zoom out) em vez de forçar rolagem
  // horizontal — assim o mês inteiro fica visível de cara, do dia 1 ao
  // último. Só sobra rolagem residual se o piso de escala (0.6) ainda não
  // for suficiente em telas extremamente estreitas.
  useLayoutEffect(() => {
    const wrap  = wrapRef.current
    const inner = containerRef.current
    if (!wrap || !inner) return
    function recalcular() {
      const disponivel = wrap!.clientWidth
      const natural     = inner!.scrollWidth
      setAlturaNatural(inner!.offsetHeight)
      if (disponivel <= 0 || natural <= 0) return
      setEscala(Math.min(1, Math.max(disponivel / natural, 0.6)))
    }
    recalcular()
    const ro = new ResizeObserver(recalcular)
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [totalDias])

  return (
    <div
      ref={wrapRef}
      className="overflow-x-auto mb-4"
      style={{
        scrollbarWidth: 'none', msOverflowStyle: 'none',
        height: alturaNatural ? alturaNatural * escala : undefined,
      } as React.CSSProperties}
    >
      <div
        ref={containerRef}
        className="flex gap-1"
        style={{ transform: `scale(${escala})`, transformOrigin: 'left top', width: 'max-content' }}
      >
      {Array.from({ length: totalDias }, (_, i) => {
        const d         = i + 1
        const data      = `${mes}-${String(d).padStart(2, '0')}`
        const dow       = new Date(`${data}T12:00:00`).getDay()
        const temMov    = diasComMovimento.has(data)
        const ehHoje    = isMesCorrente && data === hoje
        const fimSemana = dow === 0 || dow === 6

        const bg = ehHoje
          ? 'rgba(0,200,150,0.1)'
          : fimSemana && temMov  ? 'rgba(248,113,113,0.1)'
          : fimSemana            ? 'rgba(248,113,113,0.04)'
          : temMov               ? 'rgba(255,255,255,0.04)'
          : 'transparent'

        const border = ehHoje
          ? '1px solid rgba(0,200,150,0.45)'
          : fimSemana && temMov ? '1px solid rgba(248,113,113,0.25)'
          : '1px solid transparent'

        const opacity = ehHoje || temMov ? 1 : fimSemana ? 0.55 : 0.28

        const corDow = ehHoje ? '#00c896' : fimSemana ? 'rgba(248,113,113,0.7)' : '#4a5168'
        const corNum = ehHoje ? '#00c896'
          : fimSemana && temMov  ? '#fca5a5'
          : fimSemana && !temMov ? '#f87171'
          : temMov               ? '#e8eaf0'
          : '#4a5168'
        const corDot = !temMov ? 'transparent' : ehHoje ? '#00c896' : fimSemana ? '#f87171' : '#4da6ff'

        return (
          <button
            key={data}
            onClick={() => {
              if (temMov) onSelectDia?.(data)
              else onDiaVazio?.(data)
            }}
            style={{
              minWidth: 42, flexShrink: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', gap: 3, padding: '6px 4px', borderRadius: 10,
              border, background: bg, cursor: 'pointer',
              opacity, transition: 'background 0.15s',
            }}
          >
            <span style={{ fontSize: fonte(13), fontWeight: 600, color: corDow, letterSpacing: '0.5px' }}>
              {DIAS_ABR[dow]}
            </span>
            <span style={{ fontSize: fonte(17), lineHeight: 1, fontWeight: ehHoje ? 700 : temMov ? 600 : 400, color: corNum }}>
              {d}
            </span>
            <span style={{ width: 4, height: 4, borderRadius: '50%', flexShrink: 0, background: corDot }} />
          </button>
        )
      })}
      </div>
    </div>
  )
}

type StatusTx = 'PAGO' | 'PENDENTE' | 'PROJECAO'

// ── Página principal ──────────────────────────────────────────
// Conta do OUTRO lado de uma transferência, exibida na coluna Conta quando há
// conta filtrada (só uma perna aparece na lista; ver contrapartePorId). Some
// se a conta do outro lado também está filtrada — aí a outra perna já está na
// lista, com a própria conta na coluna.
function ContraparteTransf({ l, outra, contasFiltradas }: {
  l: Lancamento; outra: Lancamento | undefined; contasFiltradas: string[]
}) {
  if (!outra || contasFiltradas.length === 0 || contasFiltradas.includes(outra.conta_id)) return null
  const nome = outra.conta_nome ?? '—'
  const saida = l.tipo === 'DESPESA'
  return (
    <span className="text-[13px] truncate flex items-center gap-1" style={{ color: '#818cf8' }}
      title={saida ? `Transferido para ${nome}` : `Recebido de ${nome}`}>
      <ArrowLeftRight size={11} className="flex-shrink-0" />
      {saida ? 'para' : 'de'} {nome}
    </span>
  )
}

export default function LancamentosPage() {
  const location = useLocation()
  const { lancamentos: pgState, setLancamentos: setPgState } = usePageState()
  const mes         = pgState.mes
  const filtContas  = pgState.filtContas
  const filtCats    = pgState.filtCats
  const filtStatus  = pgState.filtStatus
  const filtTipo    = pgState.filtTipo
  const comSaldo    = pgState.comSaldo
  const setFiltTipo = (v: string[]) => setPgState({ filtTipo: v })
  const setMes        = (v: string)   => setPgState({ mes: v })
  const setFiltContas  = (v: string[]) => setPgState({ filtContas: v })
  const setFiltCats    = (v: string[]) => setPgState({ filtCats: v })
  const setFiltStatus  = (v: string[]) => setPgState({ filtStatus: v })
  const setComSaldo    = (v: boolean | ((prev: boolean) => boolean)) =>
    setPgState({ comSaldo: typeof v === 'function' ? v(pgState.comSaldo) : v })
  // Saldo-base por conta = saldo no fim do mês anterior. Necessário quando
  // há exatamente UMA conta filtrada (saldo acumulado do extrato dessa
  // conta) e também sempre que "saldo anterior" está ativo sem filtro de
  // categoria — nesse segundo caso serve de fallback para mostrar o saldo
  // até o mês quando ele não tem nenhum lançamento (ver `saldoMesVazio`).
  const saldoBaseConta = useSaldoBaseMes(mes, filtContas.length === 1 || (comSaldo && filtCats.length === 0))

  const { lancamentos, contrapartePorId, loading, fetching, error, carregar, removerLocal, prefetchAdj, editar, excluir, antecipar, alterarStatus } =
    useLancamentos({ mes, conta_ids: filtContas, categoria_ids: filtCats, status_ids: filtStatus, com_saldo: comSaldo })

  const { contas }     = useContas()

  // Espaço de agregado: por padrão (próprios dados) sempre pode escrever.
  // Num espaço compartilhado, só se o dono liberou "pode editar" pro módulo
  // Extrato — senão a tela vira só-leitura (sem criar/editar/excluir/pagar).
  const emEspacoAgregado = useEmEspacoDeAgregado()
  const permissaoExtrato = usePermissaoModulo('EXTRATO')
  const podeEscrever = !emEspacoAgregado || permissaoExtrato?.pode_escrever === true

  const [drawerAberto,       setDrawerAberto]       = useState(false)
  const [lancamentoEditando, setLancamentoEditando] = useState<Lancamento | null>(null)
  const [novoLancamento,     setNovoLancamento]     = useState(false)
  const [tipoNovo,           setTipoNovo]           = useState<'DESPESA' | 'RECEITA' | 'TRANSFERENCIA'>('DESPESA')
  const [feedback,           setFeedback]           = useState<string | null>(null)
  const [confirmandoExcLote, setConfirmandoExcLote] = useState(false)
  const [modalLembreteAberto, setModalLembreteAberto] = useState(false)
  // Aviso flutuante de "dia sem lançamento" no calendário — precisa ser fixed
  // (não o <Toast> inline padrão) porque o clique dispara um scroll até o dia
  // mais próximo, e um aviso em fluxo normal ficaria escondido atrás do
  // cabeçalho sticky assim que a rolagem termina.
  const [avisoCalendario, setAvisoCalendario] = useState<string | null>(null)
  const avisoCalendarioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Navegação por teclado ← → entre meses
  const navMes = useCallback((delta: number) => {
    setPgState({ mes: proximoMes(mes, delta) })
  }, [mes, setPgState])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName
      if (['INPUT','TEXTAREA','SELECT','BUTTON'].includes(tag)) return
      if (drawerAberto) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // ←/→ navegam meses. ↑/↓ ficam livres pra scroll natural da página.
      if (e.key === 'ArrowLeft')  { e.preventDefault(); prefetchAdj(-1); navMes(-1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); prefetchAdj(1);  navMes(1)  }
    }

    // Navegação por Swipe no Android
    let touchStartX = 0
    let touchStartY = 0
    // Gesto que começa dentro de um elemento com rolagem horizontal (ex.: a
    // barra de datas) é pra rolar ele, não pra trocar de mês.
    let gestoEmAreaRolavel = false
    function dentroDeAreaRolavelX(el: EventTarget | null): boolean {
      let n = el instanceof HTMLElement ? el : null
      while (n && n !== document.body) {
        if (n.scrollWidth > n.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true
        n = n.parentElement
      }
      return false
    }
    function onTouchStart(e: TouchEvent) {
      touchStartX = e.touches[0].clientX
      touchStartY = e.touches[0].clientY
      gestoEmAreaRolavel = dentroDeAreaRolavelX(e.target)
    }
    function onTouchEnd(e: TouchEvent) {
      if (drawerAberto || gestoEmAreaRolavel) return
      const dx = e.changedTouches[0].clientX - touchStartX
      const dy = e.changedTouches[0].clientY - touchStartY
      // Movimento horizontal predominante e distância mínima (75px)
      if (Math.abs(dx) > Math.abs(dy) * 2 && Math.abs(dx) > 75) {
        if (dx > 0) { prefetchAdj(-1); navMes(-1) }
        else { prefetchAdj(1);  navMes(1) }
      }
    }

    document.addEventListener('keydown', onKey)
    if (Capacitor.isNativePlatform()) {
      document.addEventListener('touchstart', onTouchStart, { passive: true })
      document.addEventListener('touchend', onTouchEnd, { passive: true })
    }
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchend', onTouchEnd)
    }
  }, [navMes, drawerAberto, prefetchAdj])

  // Status dropdown aberto — guarda também a posição (rect) do badge para
  // renderizar via portal e escapar do overflow:hidden do grupo de dia.
  const [statusOpen,  setStatusOpen]  = useState<{ id: string; top: number; left: number } | null>(null)
  // Modal de antecipação
  const [antecipando,        setAntecipando]        = useState<Lancamento | null>(null)
  // Antecipação parcial: parcelas seguintes da série + as escolhidas (nr_parcela)
  const [anteciparEscolher,   setAnteciparEscolher]   = useState(false)
  const [parcelasSeguintes,   setParcelasSeguintes]   = useState<Lancamento[]>([])
  const [parcelasEscolhidas,  setParcelasEscolhidas]  = useState<number[]>([])
  const [carregandoSeguintes, setCarregandoSeguintes] = useState(false)
  useEffect(() => {
    if (!antecipando?.id_recorrencia) return
    let cancelado = false
    setAnteciparEscolher(false)
    setParcelasEscolhidas([])
    setParcelasSeguintes([])
    setCarregandoSeguintes(true)
    apiFetch<Lancamento[]>(`/transacoes?id_recorrencia=${antecipando.id_recorrencia}`)
      .then(res => {
        if (cancelado) return
        const nrAtual = antecipando.nr_parcela ?? 0
        setParcelasSeguintes(
          (res.ok && res.dados ? res.dados : [])
            .filter(t => (t.nr_parcela ?? 0) > nrAtual)
            .sort((a, b) => (a.nr_parcela ?? 0) - (b.nr_parcela ?? 0)),
        )
      })
      .finally(() => { if (!cancelado) setCarregandoSeguintes(false) })
    return () => { cancelado = true }
  }, [antecipando?.id, antecipando?.id_recorrencia, antecipando?.nr_parcela])
  const [confirmandoProjecao, setConfirmandoProjecao] = useState<Lancamento | null>(null)
  const [valorConfirmado,     setValorConfirmado]     = useState<string>('')
  // Seleção múltipla
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const toggleSelecionado = (id: string) => setSelecionados(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  // Limpar seleção ao trocar de mês
  useEffect(() => { setSelecionados(new Set()) }, [mes])

  // Destaque temporário do lançamento recém-criado/editado
  const [idDestaque, setIdDestaque] = useState<string | null>(null)
  const destaqueTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const linhasRef = useRef<Map<string, HTMLDivElement>>(new Map())

  const destacar = (id?: string) => {
    if (!id) return
    setIdDestaque(id)
    if (destaqueTimerRef.current) clearTimeout(destaqueTimerRef.current)
    destaqueTimerRef.current = setTimeout(() => setIdDestaque(null), 4000)
  }

  // Quando idDestaque muda E a linha está renderizada, rola até ela
  useEffect(() => {
    if (!idDestaque) return
    if (!lancamentos.some(l => l.id === idDestaque)) return
    const el = linhasRef.current.get(idDestaque)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [idDestaque, lancamentos])

  // Cleanup do timer ao desmontar
  useEffect(() => {
    return () => {
      if (destaqueTimerRef.current) clearTimeout(destaqueTimerRef.current)
      if (avisoCalendarioTimerRef.current) clearTimeout(avisoCalendarioTimerRef.current)
    }
  }, [])
  const toast = (msg: string) => { setFeedback(msg); setTimeout(() => setFeedback(null), 3000) }

  const exportarXlsx = async () => {
    if (lancamentosParaExibir.length === 0) return
    const { exportToExcel } = await import('../lib/exportUtils')

    const rows = lancamentosParaExibir.map(l => {
      const isTransf = !!l.id_par_transferencia
      return {
        data:       new Date(l.data + 'T12:00:00'),
        tipo:       isTransf ? 'TRANSFERÊNCIA' : l.tipo,
        descricao:  isTransf ? (l.descricao?.replace(/^\[Transf\. (saída|entrada)\] /, '') ?? '') : (l.descricao ?? ''),
        categoria:  l.categoria_pai_nome ? `${l.categoria_pai_nome} / ${l.categoria_nome}` : (l.categoria_nome ?? ''),
        conta:      l.conta_nome ?? '',
        valor:      l.tipo === 'RECEITA' ? l.valor : -l.valor,
        status:     STATUS_LABEL[l.status] ?? l.status,
        parcela:    l.nr_parcela && l.total_parcelas ? `${l.nr_parcela}/${l.total_parcelas}` : '',
        observacao: l.observacao ?? '',
      }
    })

    const nome = buscaMultiMes ? 'extrato_busca' : `extrato_${mes}`
    await exportToExcel({
      filename: nome,
      sheets: [{
        name: 'Extrato',
        title: 'Extrato de Lançamentos',
        subtitle: buscaMultiMes ? 'Resultado da busca' : `Mês: ${mes}`,
        columns: [
          { key: 'data',       label: 'Data',       type: 'date',     width: 12 },
          { key: 'tipo',       label: 'Tipo',       type: 'text',     width: 14 },
          { key: 'descricao',  label: 'Descrição',  type: 'text',     width: 36 },
          { key: 'categoria',  label: 'Categoria',  type: 'text',     width: 26 },
          { key: 'conta',      label: 'Conta',      type: 'text',     width: 22 },
          { key: 'valor',      label: 'Valor',      type: 'currency', width: 14 },
          { key: 'status',     label: 'Status',     type: 'text',     width: 12 },
          { key: 'parcela',    label: 'Parcela',    type: 'text',     width: 10, align: 'center' },
          { key: 'observacao', label: 'Observação', type: 'text',     width: 32 },
        ],
        rows,
      }],
    })
  }

  const abrirEditar = (l: Lancamento) => {
    // Espaço de agregado sem permissão de escrita: tela é só-leitura (os
    // botões/linha já não aparecem clicáveis, mas centraliza a trava aqui
    // também — defesa contra qualquer outro call-site que venha a existir).
    if (!podeEscrever) return
    // Para transferência, garantir que editamos pela perna de saída
    if (l.id_par_transferencia && l.descricao?.includes('entrada')) {
      const saida = lancamentos.find(x => x.id_par_transferencia === l.id_par_transferencia && x.descricao?.includes('saída'))
      if (saida) { setLancamentoEditando(saida); setNovoLancamento(false); setDrawerAberto(true); return }
    }
    setLancamentoEditando(l); setNovoLancamento(false); setDrawerAberto(true)
  }

  // Ler state da navegação (vindo do Dashboard) — só na montagem / mudança de rota
  const stateAplicado = useRef(false)
  const editarIdPendente = useRef<string | null>(null)
  useEffect(() => {
    const state = location.state as { novoLancamento?: boolean; tipoInicial?: 'DESPESA' | 'RECEITA' | 'TRANSFERENCIA'; [key: string]: unknown } | null
    if (state && !stateAplicado.current) {
      stateAplicado.current = true
      if (state.novoLancamento) {
        const tipo = state.tipoInicial ?? 'DESPESA'
        setTipoNovo(tipo); setLancamentoEditando(null); setNovoLancamento(true); setDrawerAberto(true)
      }
      if (state.limparOutrosFiltros) {
        setFiltContas([])
        setFiltCats([])
      }
      if (state.filtroStatus) setFiltStatus(state.filtroStatus as string[])
      if (state.mes)           setMes(state.mes as string)
      if (state.contaId)       setFiltContas([state.contaId as string])
      // editarId: lancamentos pode ainda não ter carregado (mes/conta acabaram
      // de mudar acima) — guarda pendente e resolve nas próximas rodadas deste
      // effect, disparadas pela mudança de `lancamentos` abaixo.
      if (state.editarId) editarIdPendente.current = state.editarId as string
      // Limpar state para não reabrir ao recarregar
      window.history.replaceState({}, '')
    }
    if (editarIdPendente.current) {
      const tx = lancamentos.find(l => l.id === editarIdPendente.current)
      if (tx) { abrirEditar(tx); editarIdPendente.current = null }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state, lancamentos])

  const [diaFocado, setDiaFocado] = useState<string | null>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!diaFocado) return
    const timer = setTimeout(() => setDiaFocado(null), 2200)
    return () => clearTimeout(timer)
  }, [diaFocado])

  // ── Mostrar botão "voltar ao topo" ao rolar ──
  // (O header sticky em si não colapsa mais sozinho ao rolar — isso causava
  // um pisca-pisca: o header encolhia, o scrollTop era clipado pra perto de
  // zero pelo browser, o que reabria o header, que crescia de novo, e assim
  // por diante. Mês/pesquisa/calendário agora ficam sempre visíveis; só a
  // barra Conta/Categoria/Status/Saldo é recolhível, e só por ação manual —
  // ver `filtrosExpandidos`.)
  const [mostrarVoltarTopo, setMostrarVoltarTopo] = useState(false)
  useEffect(() => {
    const main = document.querySelector('main') as HTMLElement | null
    if (!main) return
    let ticking = false
    function onScroll() {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        setMostrarVoltarTopo(main!.scrollTop > 240)
        ticking = false
      })
    }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => main.removeEventListener('scroll', onScroll)
  }, [])
  const voltarAoTopo = useCallback(() => {
    const main = document.querySelector('main') as HTMLElement | null
    main?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const handleSelectDia = useCallback((data: string) => {
    setDiaFocado(data)
    requestAnimationFrame(() => {
      const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-date="${data}"]`))
      const target = els.find(el => el.offsetParent !== null) ?? els[0]
      if (!target) return
      const scrollEl = document.querySelector('main') as HTMLElement | null
      if (!scrollEl) { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); return }
      const headerH = stickyRef.current?.offsetHeight ?? 160
      const containerRect = scrollEl.getBoundingClientRect()
      const rect = target.getBoundingClientRect()
      const targetTop = rect.top - containerRect.top + scrollEl.scrollTop - headerH - 8
      scrollEl.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' })
    })
  }, [])

  const hoje = useMemo(() => hojeLocal(), [])

  // Barra de filtros (Mês/Conta/Categoria/Status/Saldo anterior) — começa
  // recolhida em qualquer plataforma (Android ou navegador), deixando só o
  // campo de pesquisa visível, com botão pra expandir.
  const [filtrosExpandidos, setFiltrosExpandidos] = useState(false)

  // ── Pesquisa ──────────────────────────────────────────────────
  const [refreshing,        setRefreshing]        = useState(false)
  const [pesquisa,          setPesquisa]          = useState('')
  const [escopoPesquisa,    setEscopoPesquisa]    = useState<'MES_ATUAL' | 'MESES_ANTERIORES' | 'PROXIMOS_MESES'>('MES_ATUAL')
  const [buscaResultados,   setBuscaResultados]   = useState<Lancamento[]>([])
  const [carregandoBusca,   setCarregandoBusca]   = useState(false)
  const [buscaParada,       setBuscaParada]       = useState(false)
  const [buscaNonce,        setBuscaNonce]        = useState(0)
  const [buscaLimiteExtra,   setBuscaLimiteExtra]   = useState(0)
  const [buscaAtingiuLimite, setBuscaAtingiuLimite] = useState(false)
  const buscaDesdeRef = useRef(0)
  const pararBuscaRef = useRef<(() => void) | null>(null)

  // Reseta extensão de período ao trocar critérios de busca
  useEffect(() => {
    buscaDesdeRef.current = 0
    setBuscaLimiteExtra(0)
    setBuscaAtingiuLimite(false)
  }, [pesquisa, escopoPesquisa, mes, filtContas, filtCats, filtStatus])

  const temFiltroAtivo = filtContas.length > 0 || filtCats.length > 0 || filtStatus.length > 0
  const buscaMultiMes = (pesquisa.length > 0 || temFiltroAtivo) && escopoPesquisa !== 'MES_ATUAL'

  const handleRefresh = async () => {
    setRefreshing(true)
    if (buscaMultiMes) {
      setBuscaNonce(n => n + 1)
    } else {
      await carregar()
    }
    setTimeout(() => setRefreshing(false), 600)
  }

  const [buscaMesesVistos, setBuscaMesesVistos] = useState(0)

  useEffect(() => {
    if ((!pesquisa && !temFiltroAtivo) || escopoPesquisa === 'MES_ATUAL') {
      setBuscaResultados([])
      setBuscaMesesVistos(0)
      setCarregandoBusca(false)
      setBuscaAtingiuLimite(false)
      return
    }
    const extending = buscaDesdeRef.current > 0
    if (!extending) {
      setBuscaResultados([])
      setBuscaMesesVistos(0)
    }
    setCarregandoBusca(true)
    setBuscaAtingiuLimite(false)
    setBuscaParada(false)
    const term = pesquisa.toLowerCase()
    const ctrl = new AbortController()
    pararBuscaRef.current = () => { ctrl.abort(); setCarregandoBusca(false); setBuscaParada(true) }
    const timer = setTimeout(async () => {
      const dir         = escopoPesquisa === 'MESES_ANTERIORES' ? -1 : 1
      const filtrosBase = { conta_ids: filtContas, categoria_ids: filtCats, status_ids: filtStatus }
      const matchTerm   = (l: Lancamento) =>
        l.descricao?.toLowerCase().includes(term) ||
        l.categoria_nome?.toLowerCase().includes(term) ||
        l.conta_nome?.toLowerCase().includes(term) ||
        l.observacao?.toLowerCase().includes(term)

      // Com texto: para após 6 meses consecutivos sem resultado (heurística de fim de histórico).
      // Sem texto (só filtros): varre até MAX_MESES_FILTRO meses para não perder lacunas na conta/categoria.
      const LOTE             = 12
      const MAX_VAZIOS_SEQ   = 6
      const MAX_MESES_FILTRO = 60 + buscaLimiteExtra
      const accumulated: Lancamento[] = []
      let vaziosSequenciais = 0
      let totalMeses        = 0
      let offset            = buscaDesdeRef.current + 1

      const deveParar = () => term
        ? vaziosSequenciais >= MAX_VAZIOS_SEQ
        : totalMeses >= MAX_MESES_FILTRO

      while (!deveParar() && !ctrl.signal.aborted) {
        const lote = Array.from({ length: LOTE }, (_, j) => mesAdjacente(mes, dir * (offset + j)))
        offset += LOTE

        const resultados = await Promise.all(
          lote.map(m =>
            fetchLancamentos({ mes: m, ...filtrosBase }, ctrl.signal).catch(() => [] as Lancamento[])
          )
        )
        if (ctrl.signal.aborted) break

        for (const dados of resultados) {
          totalMeses++
          if (dados.length === 0) {
            vaziosSequenciais++
          } else {
            vaziosSequenciais = 0
            accumulated.push(...dados.filter(matchTerm))
          }
        }

        setBuscaMesesVistos(v => v + LOTE)
        setBuscaResultados([...accumulated].sort((a, b) => a.data.localeCompare(b.data)))
      }

      if (!ctrl.signal.aborted) {
        setBuscaAtingiuLimite(!term && totalMeses >= MAX_MESES_FILTRO)
        setCarregandoBusca(false)
      }
    }, 400)
    return () => { clearTimeout(timer); ctrl.abort(); pararBuscaRef.current = null }
  }, [pesquisa, escopoPesquisa, mes, filtContas, filtCats, filtStatus, buscaNonce, buscaLimiteExtra, temFiltroAtivo])

  const limparPesquisa = () => { setPesquisa(''); setEscopoPesquisa('MES_ATUAL') }

  const buscarMais = () => {
    buscaDesdeRef.current = buscaMesesVistos
    setBuscaAtingiuLimite(false)
    setBuscaLimiteExtra(e => e + 60)
  }

  const abrirNovo = (tipo: 'DESPESA' | 'RECEITA' | 'TRANSFERENCIA' = 'DESPESA') => {
    setTipoNovo(tipo); setLancamentoEditando(null); setNovoLancamento(true); setDrawerAberto(true)
  }
  const fecharDrawer = () => { setDrawerAberto(false); setLancamentoEditando(null); setNovoLancamento(false) }



  const handleStatus = async (l: Lancamento, status: StatusTx) => {
    setStatusOpen(null)
    const { ok, erro: e } = await alterarStatus(l.id, status)
    if (!ok) toast(e ?? 'Erro ao alterar status.')
  }

  // Pagar em lote — só o status, sem modal
  const pagarSelecionados = async () => {
    const ids = [...selecionados]
    await Promise.all(ids.map(id => alterarStatus(id, 'PAGO')))
    setSelecionados(new Set())
    toast(`${ids.length} lançamento(s) pagos!`)
  }

  // Cancelar pgto em lote — volta para PENDENTE
  const cancelarPgtoSelecionados = async () => {
    const ids = [...selecionados]
    await Promise.all(ids.map(id => alterarStatus(id, 'PENDENTE')))
    setSelecionados(new Set())
    toast(`${ids.length} lançamento(s) revertidos para pendente!`)
  }

  const excluirSelecionados = async () => {
    const ids = [...selecionados]
    await Promise.all(ids.map(id => excluir(id)))
    setSelecionados(new Set())
    setConfirmandoExcLote(false)
    toast(`${ids.length} lançamento(s) excluído(s)!`)
  }

  // Recálculo de saldo_acumulado conforme filtros ativos:
  // - Filtro de UMA conta (sem categoria): usa saldo histórico da conta como base
  // - Filtro de categoria (com ou sem conta): saldo parcial — acumula só os lançamentos filtrados a partir de zero
  // - Sem filtro: usa saldo_acumulado global da view
  const lancamentosComSaldoCorrigido = useMemo(() => {
    const temConta     = filtContas.length === 1
    const temCategoria = filtCats.length > 0

    if (!temConta && !temCategoria) return lancamentos

    if (temCategoria) {
      // Saldo parcial: acumula só os lançamentos filtrados a partir de zero
      let acum = 0
      return lancamentos.map(l => {
        acum += l.tipo === 'RECEITA' ? l.valor : -l.valor
        return { ...l, saldo_acumulado: acum }
      })
    }

    // Só conta filtrada: usa saldo histórico como base
    const contaId = filtContas[0]
    const base = saldoBaseConta[contaId] ?? contas.find(ct => ct.conta_id === contaId)?.saldo_inicial ?? 0
    let acum = base
    return lancamentos.map(l => {
      acum += l.tipo === 'RECEITA' ? l.valor : -l.valor
      return { ...l, saldo_acumulado: acum }
    })
  }, [lancamentos, filtContas, filtCats, contas, saldoBaseConta])

  // lancamentosParaExibir: aplica filtro de texto + escopo de busca (deve vir após lancamentosComSaldoCorrigido)
  const lancamentosParaExibir = useMemo(() => {
    const porTipo = (lista: Lancamento[]) => {
      if (filtTipo.length === 0) return lista
      return lista.filter(l => {
        const t = l.id_par_transferencia ? 'TRANSFERENCIA' : l.tipo
        return filtTipo.includes(t)
      })
    }
    if (buscaMultiMes) return porTipo(ordenarPernasDeTransferencia(buscaResultados))
    if (!pesquisa) return porTipo(lancamentosComSaldoCorrigido)
    const term = pesquisa.toLowerCase()
    const match = (l: Lancamento) =>
      l.descricao?.toLowerCase().includes(term) ||
      l.categoria_nome?.toLowerCase().includes(term) ||
      l.conta_nome?.toLowerCase().includes(term) ||
      l.observacao?.toLowerCase().includes(term)
    return porTipo(lancamentosComSaldoCorrigido.filter(match))
  }, [buscaMultiMes, pesquisa, lancamentosComSaldoCorrigido, buscaResultados, filtTipo])

  // Pernas de uma mesma transferência que aparecem coladas na lista: a 1ª é
  // 'inicio' (saída) e a 2ª 'fim' (entrada) — a tela as desenha como um bloco só.
  const { posicaoNoPar, corDoPar } = useMemo(() => {
    const pos = new Map<string, 'inicio' | 'fim'>()
    const cor = new Map<string, string>()
    let n = 0
    for (let i = 0; i < lancamentosParaExibir.length - 1; i++) {
      const a = lancamentosParaExibir[i], b = lancamentosParaExibir[i + 1]
      if (a.id_par_transferencia && a.id_par_transferencia === b.id_par_transferencia) {
        const c = CORES_PAR[n++ % CORES_PAR.length]
        pos.set(a.id, 'inicio'); pos.set(b.id, 'fim')
        cor.set(a.id, c); cor.set(b.id, c)
        i++
      }
    }
    return { posicaoNoPar: pos, corDoPar: cor }
  }, [lancamentosParaExibir])

  // Totais do mês/busca — exclui transferências
  const totais = useMemo(() => {
    const isTransf = (l: Lancamento) =>
      !!l.id_par_transferencia ||
      l.descricao?.startsWith('[Transf.') ||
      l.categoria_nome === 'Transferências'
    const receitas = lancamentosParaExibir.filter(l => l.tipo === 'RECEITA' && !isTransf(l)).reduce((s, l) => s + l.valor, 0)
    const despesas = lancamentosParaExibir.filter(l => l.tipo === 'DESPESA' && !isTransf(l)).reduce((s, l) => s + l.valor, 0)
    return { receitas, despesas, resultado: receitas - despesas }
  }, [lancamentosParaExibir])

  // ── Registra snapshot dos dados pra IA poder analisar ─────────────
  useRegistrarContextoIA(useMemo(() => ({
    titulo:    `Extratos · ${mesLabel(mes)}`,
    descricao: 'Lista de lançamentos exibida na página, com totais e filtros ativos',
    dados: {
      mes,
      filtros: {
        contas:     filtContas,
        categorias: filtCats,
        status:     filtStatus,
        pesquisa,
        escopoPesquisa,
        comSaldo,
      },
      totais,
      total_lancamentos: lancamentosParaExibir.length,
      // Amostra dos primeiros 30 lançamentos (suficiente pra IA pegar padrão)
      amostra: lancamentosParaExibir.slice(0, 30).map(l => ({
        data:      l.data,
        tipo:      l.tipo,
        descricao: l.descricao,
        valor:     l.valor,
        status:    l.status,
        conta:     l.conta_nome,
        categoria: l.categoria_nome,
      })),
    },
  }), [mes, filtContas, filtCats, filtStatus, pesquisa, escopoPesquisa, comSaldo, totais, lancamentosParaExibir]))

  // Saldo por data calculado no frontend — 2 modos:
  const saldoPorData = useMemo(() => {
    const grupos = agruparPorData(lancamentosComSaldoCorrigido)
    const map = new Map<string, number>()
    if (comSaldo) {
      for (const [data, grupo] of grupos) {
        const ultimo = grupo[grupo.length - 1]
        if (ultimo?.saldo_acumulado !== undefined) map.set(data, ultimo.saldo_acumulado)
      }
    } else {
      let acumulado = 0
      for (const [data, grupo] of grupos) {
        for (const l of grupo) {
          if (l.tipo === 'RECEITA') acumulado += l.valor
          else if (l.tipo === 'DESPESA') acumulado -= l.valor
        }
        map.set(data, acumulado)
      }
    }
    return map
  }, [lancamentosComSaldoCorrigido, comSaldo])

  // Saldo anterior ao mês — exibido só no 1º grupo quando check ativo
  // Usa saldo_acumulado do 1º lançamento menos o impacto desse lançamento
  const saldoAnterior = useMemo(() => {
    if (!comSaldo || lancamentosComSaldoCorrigido.length === 0) return null
    if (filtCats.length > 0) return null // saldo parcial — sem sentido exibir anterior
    const grupos = agruparPorData(lancamentosComSaldoCorrigido)
    if (grupos.length === 0) return null
    const primeiro = grupos[0][1][0]
    if (primeiro?.saldo_acumulado === undefined) return null
    const delta = primeiro.tipo === 'RECEITA' ? primeiro.valor : -primeiro.valor
    return primeiro.saldo_acumulado - delta
  }, [lancamentosComSaldoCorrigido, comSaldo, filtCats])

  // Primeira data do mês para exibir o badge de saldo anterior
  const primeiraData = useMemo(() => {
    const grupos = agruparPorData(lancamentosComSaldoCorrigido)
    return grupos.length > 0 ? grupos[0][0] : null
  }, [lancamentosComSaldoCorrigido])

  // Saldo até este mês quando ele não tem NENHUM lançamento — sem linhas
  // não há saldo_acumulado vindo do backend (que é a fonte de saldoAnterior
  // acima), então cai no saldo-base por conta (fim do mês anterior), que
  // sem movimento no mês é igual ao saldo até o mês atual. Soma só as
  // contas filtradas (ou todas as ativas, sem filtro de conta).
  // Mesmas ressalvas de `saldoAnterior`: sem sentido com filtro de
  // categoria (saldo parcial); e, diferente do caso com movimento, a RPC
  // de saldo-base não filtra por status — por isso também exige que não
  // haja filtro de status ativo, pra não exibir um total que mistura
  // status fora do que o usuário filtrou.
  const saldoMesVazio = useMemo(() => {
    if (!comSaldo || filtCats.length > 0 || filtStatus.length > 0) return null
    if (lancamentos.length > 0) return null
    if (Object.keys(saldoBaseConta).length === 0) return null
    const contasRelevantes = filtContas.length > 0
      ? filtContas
      : contas.filter(c => c.ativa).map(c => c.conta_id)
    if (contasRelevantes.length === 0) return null
    return contasRelevantes.reduce((acc, id) => acc + (saldoBaseConta[id] ?? 0), 0)
  }, [comSaldo, filtCats, filtStatus, lancamentos, filtContas, contas, saldoBaseConta])

  // Dias do mês com pelo menos um lançamento (para destacar no calendário)
  // Usa lancamentosParaExibir para refletir também a pesquisa por texto
  const diasComMovimento = useMemo(
    () => new Set(lancamentosParaExibir.map(l => l.data)),
    [lancamentosParaExibir]
  )

  // Clique num dia do calendário sem lançamento: pula pro dia com movimento
  // mais próximo (dentro do mês exibido) e avisa com um toast.
  const avisarCalendario = useCallback((msg: string) => {
    setAvisoCalendario(msg)
    if (avisoCalendarioTimerRef.current) clearTimeout(avisoCalendarioTimerRef.current)
    avisoCalendarioTimerRef.current = setTimeout(() => setAvisoCalendario(null), 3500)
  }, [])

  const handleDiaVazio = useCallback((diaClicado: string) => {
    const diasDoMes = Array.from(diasComMovimento).filter(d => d.startsWith(mes))
    if (diasDoMes.length === 0) {
      avisarCalendario(`Nenhum lançamento em ${mesLabel(mes, 'longo')}`)
      return
    }
    const alvo = Number(diaClicado.slice(-2))
    let maisProximo = diasDoMes[0]
    let melhorDist = Infinity
    for (const d of diasDoMes) {
      const dist = Math.abs(Number(d.slice(-2)) - alvo)
      if (dist < melhorDist) { melhorDist = dist; maisProximo = d }
    }
    handleSelectDia(maisProximo)
    avisarCalendario(`Sem lançamentos em ${fmtDataCurta(diaClicado)} — mostrando ${fmtDataCurta(maisProximo)}`)
  }, [diasComMovimento, mes, handleSelectDia, avisarCalendario])

  // Botão "Hoje" do calendário — se o mês exibido não for o atual, troca de
  // mês primeiro e só então foca o dia (precisa esperar `useLancamentos`
  // recarregar pra saber se hoje tem movimento); se já estiver no mês
  // atual, foca direto.
  const [pendingIrHoje, setPendingIrHoje] = useState(false)
  const mesHoje = hoje.slice(0, 7)

  const irParaHoje = useCallback(() => {
    if (mes !== mesHoje) {
      setPendingIrHoje(true)
      setPgState({ mes: mesHoje })
      return
    }
    if (diasComMovimento.has(hoje)) handleSelectDia(hoje)
    else handleDiaVazio(hoje)
  }, [mes, mesHoje, hoje, diasComMovimento, handleSelectDia, handleDiaVazio, setPgState])

  useEffect(() => {
    if (!pendingIrHoje || mes !== mesHoje || loading || fetching) return
    setPendingIrHoje(false)
    if (diasComMovimento.has(hoje)) handleSelectDia(hoje)
    else handleDiaVazio(hoje)
  }, [pendingIrHoje, mes, mesHoje, loading, fetching, diasComMovimento, hoje, handleSelectDia, handleDiaVazio])


  return (
    <div className="p-5">
      {/* ── Sticky: topbar + mês + filtros + pesquisa + calendário ── */}
      <div ref={stickyRef} className="sticky top-0 z-20 -mx-5 px-5 pt-4 pb-2" style={{ background: '#0d1220', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        {/* Topbar — título, mês, filtros, exportar e novo lançamento, tudo em uma linha só */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <h1 className="text-[21px] font-bold flex-shrink-0" style={{ color: '#e8eaf0' }}>
            Lançamentos
          </h1>

          <div className="flex items-center gap-1.5 flex-shrink-0" data-tutorial="extrato-mes">
            <MonthPicker value={mes} onChange={setMes}
              onHoverPrev={() => prefetchAdj(-1)}
              onHoverNext={() => prefetchAdj(1)}
            />
            {fetching && !loading && (
              <span
                className="inline-block w-3.5 h-3.5 rounded-full border-2 border-transparent animate-spin flex-shrink-0"
                style={{ borderTopColor: '#4da6ff', borderRightColor: 'rgba(77,166,255,0.3)' }}
              />
            )}
          </div>

          {/* No celular: Filtros + Exportar + Novo lançamento ficam juntos numa linha própria (sm:contents = sem efeito no desktop) */}
          <div className="flex items-center gap-2 w-full sm:contents">
          {/* Recolhido por padrão. No celular a pesquisa também fica aqui dentro, para sobrar tela. */}
          <button
            onClick={() => setFiltrosExpandidos(v => !v)}
            aria-expanded={filtrosExpandidos}
            className="flex items-center gap-1.5 px-2.5 h-9 rounded-lg border text-[15px] font-medium transition-all flex-shrink-0"
            style={{
              borderColor: temFiltroAtivo || filtTipo.length > 0 || !comSaldo ? 'rgba(77,166,255,0.5)' : 'rgba(255,255,255,0.12)',
              color: temFiltroAtivo || filtTipo.length > 0 || !comSaldo ? '#4da6ff' : '#8b92a8',
              background: temFiltroAtivo || filtTipo.length > 0 || !comSaldo ? 'rgba(77,166,255,0.08)' : 'rgba(255,255,255,0.03)',
            }}
          >
            <Filter size={13} />
            Filtros
            {/* Pesquisa escondida pelo recolhimento só existe no celular (sm:hidden). */}
            {(temFiltroAtivo || filtTipo.length > 0 || !comSaldo || pesquisa) && !filtrosExpandidos && (
              <span
                className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${temFiltroAtivo || filtTipo.length > 0 || !comSaldo ? '' : 'sm:hidden'}`}
                style={{ background: '#4da6ff' }}
              />
            )}
            {filtrosExpandidos ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>

          <div className="flex-1" />

          <button
            data-tutorial="extrato-exportar"
            onClick={exportarXlsx}
            disabled={lancamentosParaExibir.length === 0}
            title="Exportar extrato como XLSX"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[16px] font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
            style={{
              borderColor: 'rgba(255,255,255,0.12)',
              color: '#8b92a8',
              background: 'rgba(255,255,255,0.03)',
            }}
            onMouseEnter={e => {
              if (lancamentosParaExibir.length === 0) return
              const el = e.currentTarget as HTMLElement
              el.style.borderColor = 'rgba(0,200,150,0.45)'
              el.style.color = '#00c896'
            }}
            onMouseLeave={e => {
              const el = e.currentTarget as HTMLElement
              el.style.borderColor = 'rgba(255,255,255,0.12)'
              el.style.color = '#8b92a8'
            }}
          >
            <FileDown size={14} />
            <span className="hidden sm:inline">Exportar XLS</span>
          </button>
          {podeEscrever && (
            <div data-tutorial="extrato-novo-lancamento" className="flex-shrink-0">
              <BotaoNovoLancamento onSelect={abrirNovo} onLembrete={() => setModalLembreteAberto(true)} />
            </div>
          )}
          </div>
        </div>

        {/* Filtros — Conta/Categoria/Status/Saldo anterior, recolhível.
            flex-col no mobile: cada bloco (Conta+Categoria / Status+Atualizar+Filtros
            salvos / Saldo anterior) ocupa 1 linha só — nunca quebra no meio, e não
            fica alto demais a ponto de empurrar o extrato inteiro pra fora da tela. */}
        {filtrosExpandidos && (
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 mb-2 sm:items-center">
        <div className="contents" data-tutorial="extrato-filtros">
          <FiltrosLancamentos
            pagina="extrato"
            filtContas={filtContas} filtCats={filtCats} filtStatus={filtStatus}
            setFiltContas={setFiltContas} setFiltCats={setFiltCats} setFiltStatus={setFiltStatus}
            filtTipo={filtTipo} setFiltTipo={setFiltTipo}
            classNameContas="w-full sm:w-40"
            classNameCats="w-full sm:w-44"
            classNameStatus="w-full sm:w-36"
            extras={{ comSaldo }}
            extrasFiltroAtivo={!comSaldo}
            onAplicarExtras={d => setComSaldo((d.comSaldo as boolean) ?? true)}
            onLimparExtras={() => setComSaldo(true)}
            slotAposStatus={
              <button
                onClick={handleRefresh}
                disabled={refreshing || loading}
                title={buscaMultiMes ? 'Repetir pesquisa' : 'Atualizar lançamentos'}
                className="flex items-center justify-center border rounded-lg transition-colors disabled:opacity-50 flex-shrink-0"
                style={{
                  width: 36, height: 36,
                  color: '#8b92a8',
                  background: 'rgba(255,255,255,0.03)',
                  borderColor: 'rgba(255,255,255,0.1)',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.22)' }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.1)' }}
              >
                <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              </button>
            }
          />
        </div>

        {/* Toggle moderno — incluir saldo anterior */}
        <div className="w-full sm:w-auto flex flex-col gap-0.5 min-w-0" data-tutorial="extrato-saldo-anterior">
          <button
            onClick={() => { if (filtCats.length === 0) setComSaldo(v => !v) }}
            disabled={filtCats.length > 0}
            className="flex items-center justify-center sm:justify-start gap-2 flex-shrink-0 px-3 py-1.5 rounded-lg border transition-all"
            style={{
              background: filtCats.length > 0 ? 'transparent' : comSaldo ? 'rgba(0,200,150,0.1)' : 'transparent',
              borderColor: filtCats.length > 0 ? 'rgba(255,255,255,0.06)' : comSaldo ? 'rgba(0,200,150,0.4)' : 'rgba(255,255,255,0.1)',
              opacity: filtCats.length > 0 ? 0.4 : 1,
              cursor: filtCats.length > 0 ? 'not-allowed' : 'pointer',
            }}
          >
            {/* mini toggle pill */}
            <span className="relative flex-shrink-0" style={{ width: 28, height: 16 }}>
              <span
                className="absolute inset-0 rounded-full transition-colors"
                style={{ background: filtCats.length > 0 ? 'rgba(255,255,255,0.12)' : comSaldo ? '#00c896' : 'rgba(255,255,255,0.12)' }}
              />
              <span
                className="absolute top-[2px] w-3 h-3 bg-white rounded-full shadow transition-all"
                style={{ left: filtCats.length > 0 ? '2px' : comSaldo ? '13px' : '2px' }}
              />
            </span>
            <span
              className="text-[15px] font-medium whitespace-nowrap transition-colors"
              style={{ color: filtCats.length > 0 ? '#8b92a8' : comSaldo ? '#00c896' : '#8b92a8' }}
            >
              Saldo anterior
            </span>
          </button>
          {filtCats.length > 0 && (
            <span className="text-[13px] text-yellow-400/70 px-1">
              Indisponível com filtro de categoria
            </span>
          )}
        </div>

        </div>
        )}
        {/* Pesquisa */}
        <div className={`${filtrosExpandidos ? 'flex' : 'hidden sm:flex'} flex-col sm:flex-row sm:items-center gap-2 mb-2`} data-tutorial="extrato-pesquisa">
          <div className="flex items-center gap-2 flex-1 rounded-lg px-3 py-1.5 border min-w-0"
            style={{ background: '#131825', borderColor: pesquisa ? 'rgba(77,166,255,0.4)' : 'rgba(255,255,255,0.1)' }}>
            <Search size={13} style={{ color: '#8b92a8', flexShrink: 0 }} />
            <input
              type="text"
              value={pesquisa}
              onChange={e => setPesquisa(e.target.value)}
              placeholder="Pesquisar por descrição, categoria ou conta…"
              className="flex-1 bg-transparent text-[16px] text-white placeholder-[#4a5168] focus:outline-none min-w-0"
            />
            {pesquisa && (
              <button onClick={limparPesquisa} className="flex-shrink-0 opacity-60 hover:opacity-100 transition-opacity">
                <X size={12} style={{ color: '#8b92a8' }} />
              </button>
            )}
          </div>
          {(pesquisa || temFiltroAtivo) && (
            <div
              className="flex gap-1 flex-nowrap flex-shrink-0 overflow-x-auto max-w-full"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' } as React.CSSProperties}
            >
              {(['MES_ATUAL', 'MESES_ANTERIORES', 'PROXIMOS_MESES'] as const).map(e => {
                const labels = { MES_ATUAL: 'Mês atual', MESES_ANTERIORES: 'Meses anteriores', PROXIMOS_MESES: 'Próximos meses' }
                const ativo = escopoPesquisa === e
                return (
                  <button key={e} onClick={() => setEscopoPesquisa(e)}
                    className="px-2.5 py-1.5 rounded-lg text-[15px] font-medium border transition-all whitespace-nowrap"
                    style={{
                      background: ativo ? 'rgba(77,166,255,0.15)' : 'transparent',
                      borderColor: ativo ? 'rgba(77,166,255,0.5)' : 'rgba(255,255,255,0.1)',
                      color: ativo ? '#4da6ff' : '#8b92a8',
                    }}>
                    {labels[e]}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        {/* Calendário — oculto em busca multi-mês */}
        {!buscaMultiMes && (
          <div data-tutorial="extrato-calendario" className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <CalendarioStrip mes={mes} diasComMovimento={diasComMovimento} hoje={hoje} onSelectDia={handleSelectDia} onDiaVazio={handleDiaVazio} />
            </div>
            <button
              onClick={irParaHoje}
              title="Ir para o dia de hoje"
              aria-label="Ir para o dia de hoje"
              className="flex-shrink-0 flex items-center gap-1 px-2.5 h-8 mb-4 rounded-md border transition-colors hover:opacity-80"
              style={{ background: 'rgba(0,200,150,0.1)', borderColor: 'rgba(0,200,150,0.3)', color: '#00c896' }}
            >
              <CalendarDays size={14} />
              <span className="text-[14px] font-semibold">Hoje</span>
            </button>
          </div>
        )}
      </div>

      {/* Botão flutuante "voltar ao topo" */}
      {mostrarVoltarTopo && (
        <button
          onClick={voltarAoTopo}
          title="Voltar ao topo"
          aria-label="Voltar ao topo"
          className="fixed bottom-5 right-5 z-30 w-11 h-11 rounded-full border border-white/15 shadow-lg flex items-center justify-center transition-all hover:scale-110"
          style={{ background: 'rgba(13,18,32,0.92)', color: '#e8eaf0', backdropFilter: 'blur(4px)' }}
        >
          <ArrowUp size={18} />
        </button>
      )}

      <Toast msg={feedback} />

      {/* Aviso flutuante — dia sem lançamento no calendário. Fixed pra não
          sumir atrás do cabeçalho sticky quando o clique rola a página. */}
      {avisoCalendario && (
        <div
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-lg border text-[15px] font-semibold shadow-lg whitespace-nowrap"
          style={{ background: 'rgba(13,18,32,0.95)', borderColor: 'rgba(0,200,150,0.35)', color: '#00c896', backdropFilter: 'blur(4px)' }}
        >
          {avisoCalendario}
        </div>
      )}

      {/* Tutorial do mascote (oculta após o usuário fechar) */}
      <div className="mt-4">
        <MascoteTutorial pagina="lancamentos" />
      </div>

      {/* Cards de resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 mb-4" data-tutorial="extrato-resumo">
        {[
          { label: 'Receitas',  valor: totais.receitas,  color: '#00c896' },
          { label: 'Despesas',  valor: totais.despesas,  color: '#f87171' },
          { label: 'Resultado', valor: totais.resultado, color: totais.resultado >= 0 ? '#00c896' : '#f87171' },
        ].map(c => (
          <div key={c.label} className="bg-[#1a1f2e] border border-white/10 rounded-xl px-4 py-3 min-w-0">
            <p className="text-[14px] font-semibold uppercase tracking-wide mb-1" style={{ color: '#8b92a8' }}>{c.label}</p>
            <p className="text-[20px] font-bold break-words" style={{ color: c.color }}>{formatBRL(c.valor)}</p>
          </div>
        ))}
      </div>

      {loading && !buscaMultiMes && <LoadingMascote texto="Carregando lançamentos…" size={130} fullPage />}
      {carregandoBusca && (
        <div className="flex items-center justify-center gap-3 py-4">
          <span className="text-[17px]" style={{ color: '#8b92a8' }}>
            Pesquisando{buscaMesesVistos > 0 ? ` (${buscaMesesVistos} meses, ${buscaResultados.length} encontrado${buscaResultados.length !== 1 ? 's' : ''})` : ''}…
          </span>
          <button
            onClick={() => pararBuscaRef.current?.()}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[15px] font-medium transition-all hover:bg-red-400/10"
            style={{ borderColor: 'rgba(248,113,113,0.4)', color: '#f87171' }}
          >
            <X size={11} /> Parar
          </button>
        </div>
      )}
      {error && !buscaMultiMes && <p className="text-[17px] text-center py-12" style={{ color: '#f87171' }}>{error}</p>}

      {!(loading && !buscaMultiMes) && !error && (
        <>
          {/* Contador — só aparece após a busca concluir */}
          {buscaMultiMes && !carregandoBusca && buscaMesesVistos > 0 && (() => {
            const direcao = escopoPesquisa === 'PROXIMOS_MESES' ? 'próximos' : 'últimos'
            const sufixo  = buscaParada ? ' (interrompida)' : ''
            const textoEscopo = `nos ${direcao} ${buscaMesesVistos} meses verificados${sufixo}`
            return (
              <p className="text-[15px] mb-2 mt-1" style={{ color: '#8b92a8' }}>
                {lancamentosParaExibir.length} resultado{lancamentosParaExibir.length !== 1 ? 's' : ''}
                {pesquisa ? <> para &ldquo;{pesquisa}&rdquo;</> : null}
                {' '}{textoEscopo}
              </p>
            )
          })()}

          {/* Botão "Buscar mais" — só para filtros sem texto, ao atingir o limite */}
          {!carregandoBusca && buscaAtingiuLimite && !pesquisa && (
            <div className="flex items-center gap-2 mb-3">
              <button
                onClick={buscarMais}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[15px] font-medium transition-all hover:bg-blue-400/10"
                style={{ borderColor: 'rgba(77,166,255,0.35)', color: '#4da6ff' }}
              >
                <Search size={11} /> Buscar mais 5 anos anteriores
              </button>
              <span className="text-[14px]" style={{ color: '#4a5168' }}>
                ({buscaMesesVistos} meses verificados)
              </span>
            </div>
          )}

          {/* Estado vazio — só aparece após a busca concluir */}
          {!carregandoBusca && lancamentosParaExibir.length === 0 && (
            <div className="text-center py-16">
              {pesquisa ? (
                <p className="text-[17px]" style={{ color: '#8b92a8' }}>
                  Nenhum resultado para &ldquo;{pesquisa}&rdquo;
                  {escopoPesquisa === 'MESES_ANTERIORES' ? ` nos últimos ${buscaMesesVistos} meses`
                   : escopoPesquisa === 'PROXIMOS_MESES'  ? ` nos próximos ${buscaMesesVistos} meses`
                   : ' neste mês'}.
                </p>
              ) : buscaMultiMes ? (
                <p className="text-[17px]" style={{ color: '#8b92a8' }}>
                  Nenhum lançamento encontrado com os filtros selecionados
                  {escopoPesquisa === 'MESES_ANTERIORES' ? ` nos últimos ${buscaMesesVistos} meses`
                   : escopoPesquisa === 'PROXIMOS_MESES'  ? ` nos próximos ${buscaMesesVistos} meses`
                   : ''}.
                </p>
              ) : (
                <>
                  <p className="text-[17px] mb-3" style={{ color: '#8b92a8' }}>Nenhum lançamento em {mesLabel(mes)}.</p>
                  {saldoMesVazio !== null && (
                    <p className="text-[15px] mb-3">
                      <span style={{ color: '#8b92a8' }}>Saldo até {mesLabel(mes)}: </span>
                      <span className="font-semibold" style={{ color: saldoMesVazio >= 0 ? '#00c896' : '#f87171' }}>
                        {formatBRL(saldoMesVazio)}
                      </span>
                    </p>
                  )}
                  <button onClick={() => abrirNovo()} className="text-[16px] underline underline-offset-2" style={{ color: '#00c896' }}>
                    Criar primeiro lançamento
                  </button>
                </>
              )}
            </div>
          )}

          {/* Grid — aparece com resultados parciais mesmo durante a busca */}
          {lancamentosParaExibir.length > 0 && (
            <>
              {/* ── Tabela desktop ── */}
              <div className="hidden md:block space-y-4" data-tutorial="extrato-lista">
                {agruparPorData(lancamentosParaExibir).map(([data, grupo]) => (
                  <div key={data} data-date={data}
                    className="bg-[#1a1f2e] rounded-xl overflow-hidden"
                    style={{
                      border: data === diaFocado ? '1.5px solid rgba(77,166,255,0.65)' : '1px solid rgba(255,255,255,0.1)',
                      boxShadow: data === diaFocado ? '0 0 0 3px rgba(77,166,255,0.13), 0 4px 20px rgba(77,166,255,0.09)' : undefined,
                    }}>
                    {/* Cabeçalho do grupo de data */}
                    <div className="flex items-center gap-3 px-4 py-2 border-b border-white/10"
                      style={{ background: data === diaFocado ? 'rgba(77,166,255,0.12)' : 'rgba(255,255,255,0.03)' }}>
                      {/* Check selecionar todos do dia */}
                      {(() => {
                        const idsGrupo = grupo.map(l => l.id)
                        const todosMarcados = idsGrupo.every(id => selecionados.has(id))
                        const algumMarcado  = idsGrupo.some(id => selecionados.has(id))
                        return (
                          <span
                            onClick={() => {
                              setSelecionados(prev => {
                                const next = new Set(prev)
                                if (todosMarcados) idsGrupo.forEach(id => next.delete(id))
                                else idsGrupo.forEach(id => next.add(id))
                                return next
                              })
                            }}
                            className="w-4 h-4 rounded flex items-center justify-center border cursor-pointer transition-all flex-shrink-0"
                            style={{
                              background: todosMarcados ? '#00c896' : algumMarcado ? 'rgba(0,200,150,0.3)' : 'transparent',
                              borderColor: todosMarcados || algumMarcado ? '#00c896' : 'rgba(255,255,255,0.2)',
                            }}
                          >
                            {todosMarcados && (
                              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                                <path d="M1.5 5L4 7.5L8.5 2.5" stroke="#0a0f1a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                              </svg>
                            )}
                            {!todosMarcados && algumMarcado && (
                              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                                <path d="M2 5h6" stroke="#0a0f1a" strokeWidth="1.8" strokeLinecap="round"/>
                              </svg>
                            )}
                          </span>
                        )
                      })()}
                      <span className="text-[15px] font-semibold" style={{ color: '#8b92a8' }}>
                        {fmtDataLabel(data)}
                      </span>
                      {comSaldo && data === primeiraData && saldoAnterior !== null && (
                        <span className="text-[14px] px-2 py-0.5 rounded-full border"
                          style={{
                            color: saldoAnterior >= 0 ? '#00c896' : '#f87171',
                            borderColor: saldoAnterior >= 0 ? 'rgba(0,200,150,0.25)' : 'rgba(248,113,113,0.25)',
                            background: saldoAnterior >= 0 ? 'rgba(0,200,150,0.08)' : 'rgba(248,113,113,0.08)',
                          }}>
                          saldo anterior: {formatBRL(saldoAnterior)}
                        </span>
                      )}
                    </div>
                    {/* Header colunas */}
                    <div className="grid gap-2 px-4 py-2 border-b border-white/5"
                      style={{ gridTemplateColumns: '20px 28px 1fr 180px 160px 110px 80px 90px' }}>
                      {['','','Descrição','Categoria','Conta','Valor','Status',''].map((h, i) => (
                        <span key={i} className="text-[14px] font-bold uppercase tracking-wide"
                          style={{ color: '#4a5168' }}>{h}</span>
                      ))}
                    </div>
                    {/* Linhas */}
                    {grupo.map(l => {
                      const isTransf   = !!l.id_par_transferencia
                      const parPos     = posicaoNoPar.get(l.id)
                      const corPar     = corDoPar.get(l.id) ?? '#818cf8'
                      const isRecorr   = !!l.id_recorrencia && !isTransf
                      const isPago     = l.status === 'PAGO'
                      const isAtrasado = !isPago && l.data <= hoje
                      const isSelecionado = selecionados.has(l.id)
                      const isDestaque    = idDestaque === l.id
                      return (
                        <div key={l.id}
                          ref={el => {
                            if (el) linhasRef.current.set(l.id, el)
                            else    linhasRef.current.delete(l.id)
                          }}
                          onClick={() => abrirEditar(l)}
                          className={`relative grid gap-2 px-4 ${parPos === 'inicio' ? 'pt-2.5 pb-1 border-b border-transparent' : parPos === 'fim' ? 'pt-1 pb-2.5 border-b border-white/20' : 'py-2.5 border-b border-white/5'} hover:bg-white/[0.02] transition-colors items-center${podeEscrever ? ' cursor-pointer' : ''}`}
                          style={{
                            gridTemplateColumns: '20px 28px 1fr 180px 160px 110px 80px 90px',
                            ...(parPos && { background: `${corPar}10` }),
                            ...(isAtrasado && {
                              boxShadow: 'inset 4px 0 0 rgba(248,113,113,0.9)',
                              background: 'rgba(248,113,113,0.08)',
                            }),
                            ...(isDestaque && {
                              boxShadow: 'inset 0 0 0 2px rgba(77,166,255,0.7)',
                              background: 'rgba(77,166,255,0.12)',
                              animation: 'pulse-destaque 1.2s ease-out 2',
                            }),
                            ...(isSelecionado && {
                              boxShadow: 'inset 4px 0 0 rgba(0,200,150,0.95)',
                              background: 'rgba(0,200,150,0.10)',
                            }),
                          }}>

                          {/* Barra lateral: liga as 2 pernas da transferência num bloco só */}
                          {parPos && (
                            <span aria-hidden className="absolute left-0 w-[3px]"
                              style={{
                                background: corPar,
                                ...(parPos === 'inicio'
                                  ? { top: 6, bottom: 0, borderRadius: '3px 3px 0 0' }
                                  : { top: 0, bottom: 6, borderRadius: '0 0 3px 3px' }),
                              }} />
                          )}

                          {/* Checkbox seleção */}
                          <div className="flex items-center justify-center">
                            <span
                              onClick={e => { e.stopPropagation(); toggleSelecionado(l.id) }}
                              className="w-4 h-4 rounded flex items-center justify-center border cursor-pointer transition-all flex-shrink-0"
                              style={{
                                background: selecionados.has(l.id) ? '#00c896' : 'transparent',
                                borderColor: selecionados.has(l.id) ? '#00c896' : 'rgba(255,255,255,0.2)',
                              }}
                            >
                              {selecionados.has(l.id) && (
                                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                                  <path d="M1.5 5L4 7.5L8.5 2.5" stroke="#0a0f1a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                              )}
                            </span>
                          </div>

                          {/* Ícone tipo */}
                          <div className="flex items-center justify-center">
                            {isTransf ? (
                              <ArrowLeftRight size={13} style={{ color: '#818cf8' }} />
                            ) : isRecorr ? (
                              <Repeat2 size={13} style={{ color: '#f0b429' }} />
                            ) : (
                              <span className="w-1.5 h-1.5 rounded-full bg-white/20 inline-block" />
                            )}
                          </div>

                          {/* Descrição */}
                          <div className="min-w-0">
                            <p className="text-[16px] font-medium truncate" style={{ color: '#e8eaf0' }}>
                              {isTransf
                                ? l.descricao?.replace(/^\[Transf\. (saída|entrada)\] /, '')
                                : l.descricao}
                              {l.nr_parcela && l.total_parcelas && (
                                <span className="ml-1 text-[14px]" style={{ color: '#8b92a8' }}>
                                  {l.nr_parcela}/{l.total_parcelas}
                                </span>
                              )}
                            </p>
                            {parPos && (
                              <p className="text-[12px] mt-0.5 font-medium" style={{ color: corPar }}>{ROTULO_PERNA[parPos]}</p>
                            )}
                            {l.observacao && (
                              <p className="text-[14px] truncate mt-0.5" style={{ color: '#8b92a8' }}>{l.observacao}</p>
                            )}
                            {l.criado_por_nome && (
                              <p className="text-[13px] truncate mt-0.5" style={{ color: '#6b7a99' }}>
                                lançado por {l.criado_por_nome}
                              </p>
                            )}
                          </div>

                          {/* Categoria */}
                          <div className="flex items-center gap-1.5 min-w-0">
                            {l.categoria_icone && (
                              <span className="text-[17px] flex-shrink-0">{l.categoria_icone}</span>
                            )}
                            <span className="text-[15px] truncate" style={{ color: '#c5cad8' }}>
                              {l.categoria_pai_nome
                                ? `${l.categoria_pai_nome} / ${l.categoria_nome}`
                                : (l.categoria_nome ?? '—')}
                            </span>
                          </div>

                          {/* Conta */}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <IconeConta icone={l.conta_icone} cor={l.conta_cor} size="sm" />
                              <span className="text-[15px] truncate" style={{ color: '#c5cad8' }}>
                                {l.conta_nome ?? '—'}
                              </span>
                            </div>
                            {l.id_par_transferencia && (
                              <ContraparteTransf l={l} outra={contrapartePorId.get(l.id)} contasFiltradas={filtContas} />
                            )}
                          </div>

                          {/* Valor */}
                          <div className="text-right">
                            <p className="text-[17px] font-bold"
                              style={{ color: l.tipo === 'RECEITA' ? '#00c896' : '#f87171' }}>
                              {l.tipo === 'RECEITA' ? '+' : '-'}{formatBRL(l.valor)}
                            </p>
                            {comSaldo && l.saldo_acumulado !== undefined && (
                              <p className="text-[13px]" style={{ color: l.saldo_acumulado >= 0 ? '#00c896' : '#f87171' }}>
                                saldo: {formatBRL(l.saldo_acumulado)}
                              </p>
                            )}
                          </div>

                          {/* Status — clicável (dropdown via portal) só quando pode escrever;
                              senão o badge fica só informativo */}
                          <div className="relative" onClick={e => e.stopPropagation()}>
                            <div onClick={e => {
                              if (!podeEscrever) return
                              if (statusOpen?.id === l.id) { setStatusOpen(null); return }
                              const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
                              setStatusOpen({ id: l.id, top: r.bottom + 4, left: r.left })
                            }}
                              className={podeEscrever ? 'cursor-pointer' : ''}>
                              <StatusBadge status={l.status} />
                            </div>
                          </div>

                          {/* Ações — escondidas no espaço de agregado sem permissão de escrita */}
                          {podeEscrever && (
                            <div className="flex items-center gap-1 justify-end">
                              {/* Antecipar: recorrente + não última parcela */}
                              {!isTransf && !isPago && isRecorr &&
                                (l.nr_parcela ?? 0) < (l.total_parcelas ?? 0) && (
                                <AcaoBtn onClick={e => { e.stopPropagation(); setAntecipando(l) }}
                                  title="Antecipar parcelas" color="#f0b429">
                                  <Zap size={12} />
                                </AcaoBtn>
                              )}
                              {/* Pagar: todo não-PAGO */}
                              {!isTransf && !isPago && (
                                <AcaoBtn onClick={async e => {
                                  e.stopPropagation()
                                  if (l.status === 'PROJECAO') {
                                    setValorConfirmado(l.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
                                    setConfirmandoProjecao(l)
                                  } else {
                                    const { ok, erro: e2 } = await alterarStatus(l.id, 'PAGO')
                                    if (!ok) toast(e2 ?? 'Erro ao pagar.')
                                    else toast('Pago!')
                                  }
                                }} title="Pagar" color="#00c896">
                                  <Check size={12} />
                                </AcaoBtn>
                              )}
                              <AcaoBtn onClick={() => abrirEditar(l)} title="Editar">
                                <Pencil size={12} />
                              </AcaoBtn>
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {/* Rodapé do grupo com saldo do dia — alinhado com coluna Valor */}
                    {!buscaMultiMes && saldoPorData.has(data) && (
                      <div className="grid gap-2 px-4 py-2 border-t border-white/5 items-center"
                        style={{ gridTemplateColumns: '20px 28px 1fr 180px 160px 110px 80px 90px', background: 'rgba(255,255,255,0.015)' }}>
                        <span/><span/>
                        <span className="text-[14px] font-medium uppercase tracking-wider text-right" style={{ color: '#4a5168' }}>Saldo do dia</span>
                        <span/><span/>
                        <span className="text-[16px] font-bold text-right"
                          style={{ color: (saldoPorData.get(data) ?? 0) >= 0 ? '#00c896' : '#f87171' }}>
                          {formatBRL(saldoPorData.get(data) ?? 0)}
                        </span>
                        <span/><span/>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* ── Cards mobile ── */}
              <div className="md:hidden space-y-4">
                {agruparPorData(lancamentosParaExibir).map(([data, grupo]) => (
                  <div key={data} data-date={data}
                    style={{
                      border: data === diaFocado ? '1.5px solid rgba(77,166,255,0.55)' : '1.5px solid transparent',
                      borderRadius: 12,
                      boxShadow: data === diaFocado ? '0 0 0 2px rgba(77,166,255,0.1), 0 4px 16px rgba(77,166,255,0.08)' : undefined,
                    }}>
                    <div className="flex items-center gap-2 px-1 mb-2"
                      style={data === diaFocado ? { background: 'rgba(77,166,255,0.1)', borderRadius: '10px 10px 0 0', padding: '6px 4px' } : undefined}>
                      {/* Check selecionar todos do dia — mesmo controle da tabela desktop, que
                          faltava por completo na view mobile (só existia em `hidden md:block`).
                          Sem isso, o usuário só conseguia selecionar lançamentos girando o
                          celular pra horizontal, onde a largura passa do breakpoint `md` e troca
                          pra tabela desktop. Alvo de toque 28px (mesmo tamanho do AcaoBtn) em vez
                          dos 16px do quadradinho visível, que é pequeno demais pro dedo. */}
                      {(() => {
                        const idsGrupo = grupo.map(l => l.id)
                        const todosMarcados = idsGrupo.every(id => selecionados.has(id))
                        const algumMarcado  = idsGrupo.some(id => selecionados.has(id))
                        return (
                          <span
                            onClick={() => {
                              setSelecionados(prev => {
                                const next = new Set(prev)
                                if (todosMarcados) idsGrupo.forEach(id => next.delete(id))
                                else idsGrupo.forEach(id => next.add(id))
                                return next
                              })
                            }}
                            className="w-7 h-7 rounded flex items-center justify-center cursor-pointer flex-shrink-0"
                          >
                            <span
                              className="w-4 h-4 rounded flex items-center justify-center border transition-all"
                              style={{
                                background: todosMarcados ? '#00c896' : algumMarcado ? 'rgba(0,200,150,0.3)' : 'transparent',
                                borderColor: todosMarcados || algumMarcado ? '#00c896' : 'rgba(255,255,255,0.2)',
                              }}
                            >
                              {todosMarcados && (
                                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                                  <path d="M1.5 5L4 7.5L8.5 2.5" stroke="#0a0f1a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                              )}
                              {!todosMarcados && algumMarcado && (
                                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                                  <path d="M2 5h6" stroke="#0a0f1a" strokeWidth="1.8" strokeLinecap="round"/>
                                </svg>
                              )}
                            </span>
                          </span>
                        )
                      })()}
                      <p className="text-[15px] font-semibold" style={{ color: '#8b92a8' }}>
                        {fmtDataLabel(data)}
                      </p>
                      {comSaldo && data === primeiraData && saldoAnterior !== null && (
                        <span className="text-[14px] px-2 py-0.5 rounded-full border"
                          style={{
                            color: saldoAnterior >= 0 ? '#00c896' : '#f87171',
                            borderColor: saldoAnterior >= 0 ? 'rgba(0,200,150,0.25)' : 'rgba(248,113,113,0.25)',
                            background: saldoAnterior >= 0 ? 'rgba(0,200,150,0.08)' : 'rgba(248,113,113,0.08)',
                          }}>
                          anterior: {formatBRL(saldoAnterior)}
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">
                      {grupo.map(l => {
                        const isTransf  = !!l.id_par_transferencia
                        const parPos    = posicaoNoPar.get(l.id)
                        const corPar    = corDoPar.get(l.id) ?? '#818cf8'
                        const isRecorr  = !!l.id_recorrencia && !isTransf
                        const isPago    = l.status === 'PAGO'
                        const isAtrasado = !isPago && l.data <= hoje
                        const isSelecionado = selecionados.has(l.id)
                        const podeEditar = !(isRecorr && isPago && l.nr_parcela != null && l.total_parcelas != null && l.nr_parcela < l.total_parcelas)
                        return (
                          <div key={l.id}
                            onClick={() => abrirEditar(l)}
                            className={`bg-[#1a1f2e] rounded-xl p-3${podeEscrever ? ' cursor-pointer' : ''}`}
                            style={{
                              border: isAtrasado ? '1px solid rgba(248,113,113,0.4)' : '1px solid rgba(255,255,255,0.1)',
                              ...(parPos && { borderLeft: `3px solid ${corPar}` }),
                              ...(parPos === 'inicio' && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderBottomColor: 'transparent' }),
                              ...(parPos === 'fim' && { marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTopColor: 'transparent' }),
                              ...(isAtrasado && {
                                boxShadow: 'inset 4px 0 0 rgba(248,113,113,0.9)',
                                background: 'rgba(248,113,113,0.07)',
                              }),
                              ...(isSelecionado && {
                                boxShadow: 'inset 4px 0 0 rgba(0,200,150,0.95)',
                                background: 'rgba(0,200,150,0.10)',
                              }),
                            }}>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                {/* Checkbox seleção — mesmo controle da tabela desktop (ver
                                    comentário no header do dia acima sobre por que faltava aqui). */}
                                <span
                                  onClick={e => { e.stopPropagation(); toggleSelecionado(l.id) }}
                                  className="w-7 h-7 -ml-1.5 rounded flex items-center justify-center cursor-pointer flex-shrink-0"
                                >
                                  <span
                                    className="w-4 h-4 rounded flex items-center justify-center border transition-all"
                                    style={{
                                      background: isSelecionado ? '#00c896' : 'transparent',
                                      borderColor: isSelecionado ? '#00c896' : 'rgba(255,255,255,0.2)',
                                    }}
                                  >
                                    {isSelecionado && (
                                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                                        <path d="M1.5 5L4 7.5L8.5 2.5" stroke="#0a0f1a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                                      </svg>
                                    )}
                                  </span>
                                </span>
                                {isTransf ? (
                                  <ArrowLeftRight size={12} style={{ color: '#818cf8', flexShrink: 0 }} />
                                ) : isRecorr ? (
                                  <Repeat2 size={12} style={{ color: '#f0b429', flexShrink: 0 }} />
                                ) : null}
                                <div className="min-w-0">
                                  <p className="text-[17px] font-semibold truncate" style={{ color: '#e8eaf0' }}>
                                    {isTransf
                                      ? l.descricao?.replace(/^\[Transf\. (saída|entrada)\] /, '')
                                      : l.descricao}
                                    {l.nr_parcela && l.total_parcelas && (
                                      <span className="ml-1 text-[14px]" style={{ color: '#8b92a8' }}>
                                        {l.nr_parcela}/{l.total_parcelas}
                                      </span>
                                    )}
                                  </p>
                                  {parPos && (
                                    <p className="text-[12px] mt-0.5 font-medium" style={{ color: corPar }}>{ROTULO_PERNA[parPos]}</p>
                                  )}
                                  <p className="text-[14px] mt-0.5" style={{ color: '#8b92a8' }}>
                                    {l.categoria_nome ?? ''}
                                  </p>
                                  {l.criado_por_nome && (
                                    <p className="text-[13px] truncate mt-0.5" style={{ color: '#6b7a99' }}>
                                      lançado por {l.criado_por_nome}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="text-right flex-shrink-0">
                                <p className="text-[18px] font-bold"
                                  style={{ color: l.tipo === 'RECEITA' ? '#00c896' : '#f87171' }}>
                                  {l.tipo === 'RECEITA' ? '+' : '-'}{formatBRL(l.valor)}
                                </p>
                                <StatusBadge status={l.status} />
                              </div>
                            </div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <IconeConta icone={l.conta_icone} cor={l.conta_cor} size="sm" />
                                <span className="text-[15px]" style={{ color: '#8b92a8' }}>{l.conta_nome}</span>
                                {l.id_par_transferencia && (
                                  <ContraparteTransf l={l} outra={contrapartePorId.get(l.id)} contasFiltradas={filtContas} />
                                )}
                              </div>
                              {podeEscrever && (
                                <div className="flex gap-1">
                                  {!isTransf && !isPago && (
                                    isRecorr ? (
                                      <AcaoBtn onClick={() => setAntecipando(l)} title="Antecipar parcelas" color="#f0b429">
                                        <Zap size={11} />
                                      </AcaoBtn>
                                    ) : (
                                      <AcaoBtn onClick={() => setAntecipando(l)} title="Pagar" color="#00c896">
                                        <Check size={11} />
                                      </AcaoBtn>
                                    )
                                  )}
                                  {podeEditar && (
                                    <AcaoBtn onClick={() => abrirEditar(l)} title="Editar">
                                      <Pencil size={11} />
                                    </AcaoBtn>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    {/* Rodapé mobile com saldo do dia */}
                    {!buscaMultiMes && saldoPorData.has(data) && (
                      <div className="flex items-center gap-2 px-2 pt-2 mt-1 border-t border-white/5">
                        <span className="text-[14px] font-medium uppercase tracking-wider" style={{ color: '#4a5168' }}>
                          Saldo do dia
                        </span>
                        <span className="text-[15px] font-bold"
                          style={{ color: (saldoPorData.get(data) ?? 0) >= 0 ? '#00c896' : '#f87171' }}>
                          {formatBRL(saldoPorData.get(data) ?? 0)}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* Modal confirmação exclusão em lote */}
      {confirmandoExcLote && (
        <ModalExcluir
          nome={`${selecionados.size} lançamento(s)`}
          mensagem="Os lançamentos selecionados serão excluídos permanentemente."
          onConfirmar={excluirSelecionados}
          onCancelar={() => setConfirmandoExcLote(false)}
          salvando={false}
        />
      )}

      <DrawerLancamento
        lancamento={lancamentoEditando}
        novoLancamento={novoLancamento}
        tipoInicial={tipoNovo}
        todasParcelas={lancamentos}
        contaIdInicial={novoLancamento && filtContas.length === 1 ? filtContas[0] : null}
        categoriaIdInicial={novoLancamento && filtCats.length === 1 ? filtCats[0] : null}
        mesInicial={novoLancamento ? mes : null}
        onFechar={fecharDrawer}
        onSalvo={(savedId) => {
          const idAlvo = savedId ?? lancamentoEditando?.id
          carregar()
          destacar(idAlvo ?? undefined)
          toast(lancamentoEditando ? 'Lançamento atualizado!' : 'Lançamento criado!')
        }}
        onExcluido={() => {
          const id    = lancamentoEditando?.id ?? ''
          const idPar = lancamentoEditando?.id_par_transferencia
          fecharDrawer()
          removerLocal(id, idPar)
          carregar()
          toast('Lançamento excluído.')
        }}
      />

      {/* Dropdown de status — renderizado via portal para escapar do
          overflow:hidden do grupo de dia (cabe quando é o último registro). */}
      {statusOpen && (() => {
        const l = lancamentos.find(x => x.id === statusOpen.id)
        if (!l) return null
        return createPortal(
          <>
            <div className="fixed inset-0 z-[200]" onClick={() => setStatusOpen(null)} />
            <div className="fixed bg-[#252d42] border border-white/10 rounded-lg overflow-hidden z-[201] shadow-xl"
              style={{ top: statusOpen.top, left: statusOpen.left }}>
              {(['PAGO','PENDENTE','PROJECAO'] as StatusTx[]).map(s => (
                <button key={s} onClick={() => handleStatus(l, s)}
                  className="flex items-center gap-2 px-3 py-2 w-full text-left hover:bg-white/5 transition-colors">
                  {l.status === s && <Check size={10} style={{ color: '#00c896' }} />}
                  <span className="text-[15px]" style={{ color: '#e8eaf0' }}>
                    {STATUS_LABEL[s] ?? s}
                  </span>
                </button>
              ))}
            </div>
          </>,
          document.body,
        )
      })()}
      {/* ── Modal confirmar projeção → pago ─────────────────── */}
      {confirmandoProjecao && (() => {
        const l      = confirmandoProjecao
        const corVal = l.tipo === 'RECEITA' ? '#00c896' : '#f87171'
        const sinal  = l.tipo === 'RECEITA' ? '+' : '-'
        const vOrig  = l.valor
        const vConf  = parseFloat(valorConfirmado.replace(/\./g, '').replace(',', '.')) || 0
        const diff   = vConf - vOrig
        const hasDiff = Math.abs(diff) > 0.01
        return (
          <div className="fixed inset-0 z-[200] flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60" onClick={() => setConfirmandoProjecao(null)} />
            <div className="relative bg-[#1a1f2e] border border-white/10 rounded-2xl shadow-xl w-full max-w-sm mx-4 p-5">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-green-400/10">
                  <Check size={16} style={{ color: '#00c896' }} />
                </div>
                <p className="text-[18px] font-semibold" style={{ color: '#e8eaf0' }}>Confirmar valor real</p>
              </div>

              <div className="bg-[#252d42] rounded-xl p-3 mb-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-[15px]" style={{ color: '#8b92a8' }}>Descrição</span>
                  <span className="text-[16px] font-medium" style={{ color: '#e8eaf0' }}>{l.descricao}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[15px]" style={{ color: '#8b92a8' }}>Conta</span>
                  <span className="text-[16px]" style={{ color: '#e8eaf0' }}>{l.conta_nome ?? '—'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[15px]" style={{ color: '#8b92a8' }}>Valor projetado</span>
                  <span className="text-[16px]" style={{ color: '#8b92a8' }}>{sinal}{formatBRL(vOrig)}</span>
                </div>
                <div className="flex justify-between items-center gap-3">
                  <span className="text-[15px] whitespace-nowrap" style={{ color: '#8b92a8' }}>Valor real</span>
                  <div className="flex items-center gap-1">
                    <span className="text-[16px]" style={{ color: corVal }}>{sinal}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={valorConfirmado}
                      onChange={e => {
                        const nums = e.target.value.replace(/\D/g, '')
                        if (!nums) { setValorConfirmado(''); return }
                        const n = parseInt(nums, 10)
                        setValorConfirmado((n / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
                      }}
                      className="w-32 text-right text-[17px] font-bold bg-[#1a1f2e] border border-white/10 rounded-lg px-2 py-1 focus:outline-none focus:border-white/30"
                      style={{ color: corVal }}
                      autoFocus
                    />
                  </div>
                </div>
                {hasDiff && (
                  <div className="flex justify-between border-t border-white/5 pt-2">
                    <span className="text-[15px]" style={{ color: '#8b92a8' }}>Diferença</span>
                    <span className="text-[16px]" style={{ color: diff > 0 ? '#00c896' : '#f87171' }}>
                      {diff > 0 ? '+' : ''}{formatBRL(diff)}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-[15px] mb-4 text-center" style={{ color: '#8b92a8' }}>
                O valor projetado será preservado e o lançamento marcado como{' '}
                <span style={{ color: '#00c896' }}>PAGO</span>.
              </p>

              <div className="flex gap-2">
                <button onClick={() => setConfirmandoProjecao(null)}
                  className="flex-1 py-2.5 rounded-lg border border-white/10 text-[16px] font-semibold transition-all hover:border-white/20"
                  style={{ color: '#8b92a8' }}>
                  Cancelar
                </button>
                <button
                  onClick={async () => {
                    const valorReal = parseFloat(valorConfirmado.replace(/\./g, '').replace(',', '.'))
                    if (isNaN(valorReal) || valorReal <= 0) { toast('Valor inválido.'); return }
                    setConfirmandoProjecao(null)
                    const { ok, erro: e } = await editar(l.id, {
                      status: 'PAGO',
                      valor: valorReal,
                      valor_projetado: vOrig,  // preserva o valor original como projetado
                    }, 'SOMENTE_ESTE')
                    if (ok) toast('Lançamento confirmado como pago!')
                    else toast(e ?? 'Erro ao confirmar.')
                  }}
                  className="flex-1 py-2.5 rounded-lg text-[16px] font-semibold transition-all hover:bg-green-500/90"
                  style={{ background: '#00c896', color: '#0a0f1a' }}>
                  <Check size={12} className="inline mr-1" /> Confirmar pago
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Barra flutuante — só aparece com selecionados (e só se puder escrever;
          selecionar linhas é inofensivo, mas as ações da barra não são) */}
      {selecionados.size > 0 && podeEscrever && (
        <div
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl border shadow-xl"
          style={{
            position: 'fixed',
            top: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 200,
            background: '#1a1f2e',
            borderColor: 'rgba(0,200,150,0.35)',
            boxShadow: '0 4px 24px rgba(0,200,150,0.15)',
            minWidth: 400,
          }}
        >
          <span className="text-[15px] font-medium flex-1" style={{ color: '#8b92a8' }}>
            {selecionados.size} selecionado(s)
          </span>
          <button onClick={pagarSelecionados}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[15px] font-semibold transition-all hover:opacity-90"
            style={{ background: '#00c896', color: '#0a0f1a' }}>
            <Check size={12} /> Pagar
          </button>
          <button onClick={cancelarPgtoSelecionados}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[15px] font-semibold border transition-all hover:bg-white/5"
            style={{ borderColor: 'rgba(255,255,255,0.15)', color: '#8b92a8' }}>
            Cancelar pgto
          </button>
          <button onClick={() => setConfirmandoExcLote(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[15px] font-semibold border transition-all hover:bg-red-400/5"
            style={{ borderColor: 'rgba(248,113,113,0.3)', color: '#f87171' }}>
            Excluir
          </button>
          <button onClick={() => setSelecionados(new Set())}
            className="text-[15px] px-2 py-1 rounded-lg transition-all hover:bg-white/5"
            style={{ color: '#8b92a8' }}>
            × Limpar
          </button>
        </div>
      )}

      {/* Modal de antecipação */}
     {antecipando && (() => {
        const isRecorrModal  = !!antecipando.id_recorrencia
        const corValor       = antecipando.tipo === 'RECEITA' ? '#00c896' : '#f87171'
        const sinal          = antecipando.tipo === 'RECEITA' ? '+' : '-'

        // Calcula parcelas futuras pelos metadados da transação (não depende do mês carregado)
        const nrAtual        = antecipando.nr_parcela ?? 0
        const totalParc      = antecipando.total_parcelas ?? 0
        const nTodas         = Math.max(0, totalParc - nrAtual)
        const escolhidas     = parcelasSeguintes.filter(t => parcelasEscolhidas.includes(t.nr_parcela ?? 0))
        const parcial        = isRecorrModal && anteciparEscolher
        const nFuturas       = parcial ? escolhidas.length : nTodas
        const temFuturas     = isRecorrModal && nFuturas > 0
        const semEscolha     = parcial && escolhidas.length === 0
        const nrsOrdenados   = [...parcelasEscolhidas].sort((a, b) => a - b)

        // Valor estimado: valor real das escolhidas; "todas" usa o valor unitário
        const valorUnitario  = antecipando.valor
        const valorFutEst    = parcial
          ? escolhidas.reduce((s, t) => s + t.valor, 0)
          : nFuturas * valorUnitario
        const valorTotal     = antecipando.valor + valorFutEst

        return (
          <div className="fixed inset-0 z-[200] flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60" onClick={() => setAntecipando(null)} />
            <div className="relative bg-[#1a1f2e] border border-white/10 rounded-2xl shadow-xl w-full max-w-sm mx-4 p-5">

              {/* Título */}
              <div className="flex items-center gap-2 mb-4">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isRecorrModal ? 'bg-yellow-400/10' : 'bg-green-400/10'}`}>
                  {isRecorrModal
                    ? <Zap size={16} style={{ color: '#f0b429' }} />
                    : <Check size={16} style={{ color: '#00c896' }} />}
                </div>
                <p className="text-[18px] font-semibold" style={{ color: '#e8eaf0' }}>
                  {isRecorrModal ? 'Confirmar antecipação' : 'Confirmar pagamento'}
                </p>
              </div>

              {/* Escopo: todas as seguintes ou só algumas */}
              {isRecorrModal && nTodas > 0 && (
                <>
                  <div className="grid grid-cols-2 gap-1 p-1 mb-3 rounded-lg bg-[#252d42]" role="radiogroup" aria-label="Quais parcelas antecipar">
                    {([
                      { v: false, t: `Todas (${nTodas})` },
                      { v: true,  t: 'Escolher parcelas' },
                    ] as const).map(o => (
                      <button key={String(o.v)} type="button" role="radio"
                        aria-checked={anteciparEscolher === o.v}
                        onClick={() => setAnteciparEscolher(o.v)}
                        className="py-1.5 rounded-md text-[14px] font-semibold transition-all"
                        style={anteciparEscolher === o.v
                          ? { background: '#f0b429', color: '#0a0f1a' }
                          : { color: '#8b92a8' }}>
                        {o.t}
                      </button>
                    ))}
                  </div>

                  {anteciparEscolher && (
                    <div className="mb-3 rounded-xl border border-white/10 max-h-48 overflow-y-auto divide-y divide-white/5">
                      {carregandoSeguintes && (
                        <p className="p-3 text-[14px] text-center" style={{ color: '#8b92a8' }}>Carregando parcelas…</p>
                      )}
                      {!carregandoSeguintes && parcelasSeguintes.length === 0 && (
                        <p className="p-3 text-[14px] text-center" style={{ color: '#8b92a8' }}>Nenhuma parcela seguinte encontrada.</p>
                      )}
                      {parcelasSeguintes.map(t => {
                        const nr = t.nr_parcela ?? 0
                        const marcada = parcelasEscolhidas.includes(nr)
                        return (
                          <label key={t.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-white/5">
                            <input type="checkbox" checked={marcada}
                              onChange={() => setParcelasEscolhidas(p => p.includes(nr) ? p.filter(n => n !== nr) : [...p, nr])}
                              className="w-4 h-4 accent-[#f0b429]" />
                            <span className="flex-1 text-[15px]" style={{ color: '#e8eaf0' }}>
                              {nr}/{totalParc} · {formatData(t.data)}
                            </span>
                            <span className="text-[15px]" style={{ color: '#8b92a8' }}>{formatBRL(t.valor)}</span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Resumo */}
              <div className="bg-[#252d42] rounded-xl p-3 mb-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-[15px]" style={{ color: '#8b92a8' }}>Descrição</span>
                  <span className="text-[16px] font-medium" style={{ color: '#e8eaf0' }}>{antecipando.descricao}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[15px]" style={{ color: '#8b92a8' }}>Conta</span>
                  <span className="text-[16px]" style={{ color: '#e8eaf0' }}>{antecipando.conta_nome ?? '—'}</span>
                </div>
                {isRecorrModal ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-[15px]" style={{ color: '#8b92a8' }}>Parcela atual</span>
                      <span className="text-[16px]" style={{ color: '#e8eaf0' }}>
                        {nrAtual}/{totalParc} — {formatBRL(valorUnitario)}
                      </span>
                    </div>
                    {temFuturas && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-[15px]" style={{ color: '#8b92a8' }}>Parcelas a eliminar</span>
                          <span className="text-[16px]" style={{ color: corValor }}>
                            {nFuturas}× — {sinal}{formatBRL(valorFutEst)}
                          </span>
                        </div>
                        <div className="border-t border-white/5 pt-2 flex justify-between">
                          <span className="text-[15px] font-semibold" style={{ color: '#8b92a8' }}>
                            Total antecipado ({nFuturas + 1} parcelas)
                          </span>
                          <span className="text-[17px] font-bold" style={{ color: corValor }}>
                            {sinal}{formatBRL(valorTotal)}
                          </span>
                        </div>
                      </>
                    )}
                    {!temFuturas && (
                      <div className="flex justify-between">
                        <span className="text-[15px]" style={{ color: '#8b92a8' }}>Valor</span>
                        <span className="text-[17px] font-bold" style={{ color: corValor }}>
                          {sinal}{formatBRL(valorUnitario)}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex justify-between">
                    <span className="text-[15px]" style={{ color: '#8b92a8' }}>Valor</span>
                    <span className="text-[17px] font-bold" style={{ color: corValor }}>
                      {sinal}{formatBRL(antecipando.valor)}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-[15px] mb-4 text-center" style={{ color: '#8b92a8' }}>
                {temFuturas
                  ? <>A parcela atual será marcada como <span style={{ color: '#00c896' }}>PAGA</span> com o valor consolidado e {parcial ? `as ${nFuturas} parcelas escolhidas (${nrsOrdenados.join(', ')})` : `as ${nFuturas} parcelas seguintes`} serão removidas.</>
                  : <>O lançamento será marcado como <span style={{ color: '#00c896' }}>PAGO</span> com a data de hoje.</>
                }
              </p>

              <div className="flex gap-2">
                <button onClick={() => setAntecipando(null)}
                  className="flex-1 py-2.5 rounded-lg border border-white/10 text-[16px] font-semibold transition-all hover:border-white/20"
                  style={{ color: '#8b92a8' }}>
                  Cancelar
                </button>
                <button
                  disabled={semEscolha}
                  onClick={async () => {
                    const l = antecipando
                    setAntecipando(null)
                    if (isRecorrModal) {
                      const { ok, erro: e } = await antecipar(l.id, parcial ? nrsOrdenados : undefined)
                      if (ok) {
                        // Registrar detalhes da antecipação na observação
                        if (nFuturas > 0) {
                          const dataHoje = new Date().toLocaleDateString('pt-BR')
                          const totalParcs = nFuturas + 1
                          const nota = parcial
                            ? `[Antecip. ${dataHoje}: parc. ${[nrAtual, ...nrsOrdenados].join(', ')}/${totalParc} · ${formatBRL(valorUnitario)}/un · Total ${formatBRL(valorTotal)}]`
                            : `[Antecip. ${dataHoje}: ${totalParcs} parc. (${nrAtual}–${totalParc}/${totalParc}) · ${formatBRL(valorUnitario)}/un · Total ${formatBRL(valorTotal)}]`
                          const obsAtualizada = l.observacao ? `${l.observacao}\n${nota}` : nota
                          await apiMutate(`/transacoes/${l.id}?escopo=SOMENTE_ESTE`, 'PUT', { observacao: obsAtualizada })
                        }
                        toast('Antecipado! Parcelas futuras consolidadas.')
                      } else toast(e ?? 'Erro ao antecipar.')
                    } else {
                      // Avulso: se for projeção, abre modal de confirmação de valor
                      if (l.status === 'PROJECAO') {
                        setValorConfirmado(l.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
                        setConfirmandoProjecao(l)
                      } else {
                        const { ok, erro: e } = await alterarStatus(l.id, 'PAGO')
                        if (ok) toast('Pago!')
                        else toast(e ?? 'Erro ao pagar.')
                      }
                    }
                  }}
                  className={`flex-1 py-2.5 rounded-lg text-[16px] font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${isRecorrModal ? 'hover:bg-yellow-400/90' : 'hover:bg-green-500/90'}`}
                  style={{ background: isRecorrModal ? '#f0b429' : '#00c896', color: '#0a0f1a' }}>
                  {isRecorrModal
                    ? <><Zap size={12} className="inline mr-1" /> Antecipar</>
                    : <><Check size={12} className="inline mr-1" /> Pagar</>
                  }
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      <ModalLembrete
        aberto={modalLembreteAberto}
        onFechar={() => setModalLembreteAberto(false)}
      />

      {/* Tutorial guiado — dispara na 1ª visita e fica disponível pelo atalho F1 */}
      <TutorialTour
        pageKey="extrato-v1"
        passos={TUTORIAL_EXTRATO}
        onStep={(_idx, passo) => {
          if (passo.grupo === 'drawer' && !drawerAberto) abrirNovo()
        }}
      />
    </div>
  )
}
