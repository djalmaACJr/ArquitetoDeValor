// src/pages/DashboardPage.tsx
import { useState, useEffect, useCallback, memo, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import MascoteDica from '../components/ui/MascoteDica'
import { falaResultadoMes } from '../lib/conteudoMascotes'
import LoadingMascote from '../components/ui/LoadingMascote'
import { useMascotePreferido } from '../hooks/useMascotePreferido'
import { ChevronDown, ChevronUp, ChevronRight, RefreshCw, History, Bell, Check, Trash2, Pencil, X, Plus, Search, Filter, Eye } from 'lucide-react'
import { useDashboard } from '../hooks/useDashboard'
import { log } from '../lib/logger'
import { mesLabel, formatBRL, formatData, proximoMes, hojeLocal, mesAtual, dataParaYMD, MESES_ABREV, CORES_CATEGORIA } from '../lib/utils'
import { usePageState } from '../context/PageStateContext'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import TutorialTour from '../components/ui/TutorialTour'
import { TUTORIAL_DASHBOARD } from '../lib/tutoriaisPaginas'
import { MonthPicker } from '../components/ui/MonthPicker'
import { FiltrosLancamentos } from '../components/ui/FiltrosLancamentos'
import { Doughnut, Chart } from 'react-chartjs-2'
import {
  Chart as ChartJS,
  ArcElement, CategoryScale, LinearScale,
  BarElement, LineElement, PointElement,
  Tooltip, Legend, Filler,
} from 'chart.js'
import type { TooltipItem } from 'chart.js'

// Registro seletivo (antes era `import 'chart.js/auto'` que carregava todos
// os tipos e plugins do Chart.js). Aqui só o necessário para Doughnut + Bar/Line.
ChartJS.register(
  ArcElement, CategoryScale, LinearScale,
  BarElement, LineElement, PointElement,
  Tooltip, Legend, Filler,
)
import type { Conta, Transacao, DespesaCategoria } from '../types'
import type { Lancamento } from '../hooks/useLancamentos'
import { useSaldoBaseMes } from '../hooks/useSaldoBaseMes'
import { useMediaDespesasMensais } from '../hooks/useMediaDespesasMensais'
import { useTrilhaAuditoria, type TrilhaAuditoriaItem, type OperacaoAuditoria } from '../hooks/useTrilhaAuditoria'
import DiffAuditoria from '../components/ui/DiffAuditoria'
import DrawerLancamento from '../components/ui/DrawerLancamento'
import BotaoNovoLancamento from '../components/ui/BotaoNovoLancamento'
import CalendarioDashboard from '../components/ui/CalendarioDashboard'
import ModalLembrete from '../components/ui/ModalLembrete'
import NotasRapidasFlutuante from '../components/ui/NotasRapidasFlutuante'
import ModalConfirmarProjecao from '../components/ui/ModalConfirmarProjecao'
import { Toast } from '../components/ui/shared'
import { useQueryClient } from '@tanstack/react-query'
import { apiMutate } from '../lib/api'
import { qk } from '../lib/queryKeys'
import { useContextoUserId, useEmEspacoDeAgregado } from '../hooks/useEspacoAtivo'
import { useLembretes } from '../hooks/useLembretes'
import { useDividendos } from '../hooks/useDividendos'
import { useAssembleiasFii } from '../hooks/useAssembleiasFii'
import { useOcultarValores } from '../hooks/useOcultarValores'
import { BotaoOcultar } from '../components/ui/BotaoOcultar'
import type { Lembrete } from '../types'

// -- Icone de conta inline (sem dependencia externa) ------
function IconeConta({ icone, cor, size = 'md' }: {
  icone?: string | null; cor?: string | null; size?: 'sm' | 'md' | 'lg'
}) {
  const dims  = { sm: 'w-5 h-5', md: 'w-8 h-8', lg: 'w-10 h-10' }[size]
  const texto = { sm: 'text-xs',  md: 'text-sm',  lg: 'text-lg'  }[size]
  const bg    = cor ? `${cor}20` : 'rgba(77,166,255,0.12)'
  const isImg = !!(icone?.startsWith('http') || icone?.startsWith('/') || icone?.startsWith('data:'))
  return (
    <div className={`${dims} rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden`} style={{ background: bg }}>
      {isImg
        ? <img src={icone!} alt="" className="w-full h-full object-contain p-[2px]" onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}/>
        : <span className={texto}>{icone || '🏦'}</span>
      }
    </div>
  )
}

const OCULTO = '••••••'

// -- Card de resultado do mes -----------------------------
const CardResultados = memo(function CardResultados({
  resumo,
}: {
  resumo: { total_entradas: number; total_saidas: number } | null
}) {
  const resultado = (resumo?.total_entradas ?? 0) - (resumo?.total_saidas ?? 0)
  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4 h-full">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-2 h-2 rounded-full bg-av-green"/>
        <span className="text-[16px] font-semibold text-gray-500 dark:text-gray-400">Resultados do mês</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-0 divide-y sm:divide-y-0 sm:divide-x divide-gray-200 dark:divide-gray-700 min-w-0">
        {[
          { label: 'Receitas',  value: resumo?.total_entradas ?? 0, cor: 'text-av-green' },
          { label: 'Despesas',  value: resumo?.total_saidas   ?? 0, cor: 'text-red-400'  },
          { label: 'Resultado', value: resultado,                    cor: resultado >= 0 ? 'text-av-green' : 'text-red-400' },
        ].map(({ label, value, cor }) => (
          <div key={label} className="px-0 py-2 first:pt-0 last:pb-0 sm:px-3 sm:py-0 sm:first:pl-0 sm:last:pr-0 min-w-0">
            <p className="text-[15px] text-gray-400 mb-1">{label}</p>
            <p className={`text-[19px] sm:text-[20px] font-bold break-words ${cor}`}>
              {formatBRL(value)}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
})

// -- Card de saldo acumulado ------------------------------
const CardSaldo = memo(function CardSaldo({ contas, oculto, mes, historico, modo, setModo }: {
  contas: Conta[]
  oculto: boolean
  mes: string
  historico: { mes: string; saldo_mes?: number }[]
  modo: 'hoje' | 'fim'
  setModo: (m: 'hoje' | 'fim') => void
}) {
  const mesAtualStr = mesAtual()
  const isMesAtual  = mes === mesAtualStr
  // Saldo ate hoje (soma dos saldos_atual das contas - posicao real agora)
  const saldoHoje = contas.reduce((s, c) => s + c.saldo_atual, 0)

  // Saldo do mes selecionado: ultimo saldo_acumulado do mes no historico
  const entradaMes  = historico.find(h => h.mes === mes)
  const saldoFimMes = entradaMes?.saldo_mes ?? null

  // Logica de exibicao:
  // - Mes atual + "ate hoje"  -> saldo real das contas agora
  // - Mes atual + "ate fim"   -> saldo_acumulado fim do mes (historico)
  // - Qualquer outro mes      -> saldo_acumulado fim do mes (historico) - NUNCA saldoHoje
  const saldoExibido = isMesAtual
    ? (modo === 'hoje' ? saldoHoje : (saldoFimMes ?? saldoHoje))
    : (saldoFimMes ?? 0)

  const progressoMes = (() => {
    if (!isMesAtual) return 100
    const hoje      = new Date()
    const diaAtual  = hoje.getDate()
    const totalDias = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate()
    return Math.round((diaAtual / totalDias) * 100)
  })()

  // Reserva: quantos meses o saldo exibido cobre no ritmo médio de gastos dos
  // últimos 24 meses (despesas pagas, sem transferências). Proventos B3
  // (inv_dividendos associados ao extrato) abatem o gasto na 2ª conta.
  const mediaDesp = useMediaDespesasMensais()
  const fmtMeses = (m: number) => m >= 120 ? 'Mais de 10 anos'
    : m >= 24 ? `${(m / 12).toFixed(1).replace('.', ',')} anos`
    : `${m.toFixed(1).replace('.', ',')} ${m >= 1.95 || m < 1 ? 'meses' : 'mês'}`
  const reserva = (() => {
    if (!mediaDesp || mediaDesp.meses === 0 || mediaDesp.media <= 0) return null
    const { media, proventos } = mediaDesp
    const texto = saldoExibido <= 0 ? 'Sem reserva' : fmtMeses(saldoExibido / media)
    const detalhe = `Gasto médio de ${formatBRL(media)}/mês (${mediaDesp.meses} ${mediaDesp.meses === 1 ? 'mês' : 'meses'})${mediaDesp.categoriasIgnoradas > 0 ? ` · sem ${mediaDesp.categoriasIgnoradas} ${mediaDesp.categoriasIgnoradas === 1 ? 'categoria esporádica' : 'categorias esporádicas'}` : ''}`
    const cobertura = Math.round((proventos / media) * 100)
    const liquido = media - proventos
    const comProventos = proventos <= 0 ? null
      : liquido <= 0 ? 'Proventos cobrem todos os gastos'
      : saldoExibido <= 0 ? 'Sem reserva' : fmtMeses(saldoExibido / liquido)
    return { texto, detalhe, proventos, cobertura, comProventos }
  })()

  // Label do subtitulo
  const labelData = (() => {
    if (!isMesAtual) {
      const [ano, m] = mes.split('-')
      const ultimoDia = new Date(parseInt(ano), parseInt(m), 0).getDate()
      return `Saldo em ${ultimoDia}/${m}/${ano}`
    }
    return modo === 'hoje'
      ? `Posição em ${formatData(hojeLocal())}`
      : 'Projetado até fim do mês'
  })()

  return (
    <div className="bg-[#1a1f2e] rounded-xl p-4 relative overflow-hidden h-full">
      <div className="absolute inset-0 opacity-[0.07]" style={{
        backgroundImage: 'repeating-linear-gradient(0deg,transparent,transparent 19px,#4da6ff 19px,#4da6ff 20px),repeating-linear-gradient(90deg,transparent,transparent 19px,#4da6ff 19px,#4da6ff 20px)'
      }}/>
      <div className="relative flex items-center justify-between mb-2">
        <span className="text-[16px] font-semibold text-white/50">
          {isMesAtual ? 'Saldo acumulado' : `Saldo em ${mes.split('-')[1]}/${mes.split('-')[0]}`}
        </span>
        {isMesAtual && (
          <select
            value={modo} onChange={e => setModo(e.target.value as 'hoje' | 'fim')}
            className="text-[15px] bg-blue-400/10 border border-blue-400/30 rounded-md text-av-blue px-2 py-1 cursor-pointer"
            style={{ colorScheme: 'auto' }}
          >
            <option value="hoje">Até hoje</option>
            <option value="fim">Até fim do mês</option>
          </select>
        )}
        {!isMesAtual && (
          <span className="text-[15px] bg-blue-400/10 border border-blue-400/30 rounded-md text-av-blue px-2 py-1">
            {mes.split('-')[1]}/{mes.split('-')[0]}
          </span>
        )}
      </div>
      {/* Saldo e Reserva lado a lado quando há espaço; o flex-wrap leva a Reserva
          para baixo do saldo em telas/cartões estreitos. */}
      <div className="relative flex flex-wrap items-start gap-x-6 gap-y-3">
      <div className="flex-1 min-w-[230px]">
      <p className="text-[32px] font-bold text-av-green leading-none">
        {oculto ? OCULTO : formatBRL(saldoExibido)}
      </p>
      <p className="text-[15px] text-white/35 mt-1.5">
        {oculto ? '-' : labelData}
      </p>
      <div className="relative mt-3 h-[3px] rounded-full bg-blue-400/15">
        <div className="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-av-green to-av-amber"
          style={{ width: oculto ? '0%' : `${progressoMes}%` }}/>
      </div>
      </div>
      {reserva && (
        <div className="flex-[1.4] min-w-[280px] rounded-lg bg-white/[0.04] p-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <p className="text-[15px] text-white/50">Reserva</p>
              <p className="text-[20px] font-bold text-white leading-tight">{oculto ? OCULTO : reserva.texto}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[15px] text-white/50">Proventos B3 / mês</p>
              <p className="text-[20px] font-bold text-av-green leading-tight break-words">
                {oculto ? OCULTO : formatBRL(reserva.proventos)}
              </p>
            </div>
          </div>
          <p className="text-[13px] text-white/35 mt-1">{oculto ? '-' : reserva.detalhe}</p>
          {reserva.comProventos && (
            <p className="text-[13px] text-white/50 mt-0.5">
              {oculto ? '-' : `Proventos cobrem ${reserva.cobertura}% dos gastos · reserva descontando proventos: ${reserva.comProventos}`}
            </p>
          )}
        </div>
      )}
      </div>
    </div>
  )
})

// -- Grupo de conta dentro do card de alertas -------------
function GrupoConta({
  nomeConta, icone, cor, total, itens, corTotal, onEditar, onPagar,
}: {
  nomeConta: string; icone: string | null; cor: string | null
  total: number; itens: Transacao[]; corTotal: string
  onEditar: (tx: Transacao) => void
  onPagar?: (tx: Transacao) => void
}) {
  const [aberto, setAberto] = useState(false)
  const colsLinha = onPagar
    ? 'grid-cols-[minmax(0,1fr)_76px_96px_28px]'
    : 'grid-cols-[minmax(0,1fr)_76px_96px]'

  return (
    <div className="border-b border-gray-100 dark:border-gray-700 last:border-0">
      {/* Cabecalho do grupo - clicavel */}
      <button
        onClick={() => setAberto(a => !a)}
        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          {aberto
            ? <ChevronDown size={13} className="text-gray-400 flex-shrink-0"/>
            : <ChevronRight size={13} className="text-gray-400 flex-shrink-0"/>
          }
          <IconeConta icone={icone} cor={cor} size="sm" />
          <span className="text-[16px] font-semibold text-gray-700 dark:text-gray-200 text-left">
            {nomeConta}
          </span>
          <span className="text-[14px] text-gray-400 ml-1">
            ({itens.length} {itens.length === 1 ? 'item' : 'itens'})
          </span>
        </div>
        <span className="text-[16px] font-bold whitespace-nowrap" style={{ color: corTotal }}>
          {formatBRL(Math.abs(total))}
        </span>
      </button>

      {/* Lancamentos expandidos */}
      {aberto && (
        <div className="bg-gray-50/50 dark:bg-gray-700/30">
          <div className={`grid ${colsLinha} gap-2 px-6 py-1 text-[14px] font-semibold text-gray-400 uppercase tracking-wide border-b border-gray-100 dark:border-gray-700`}>
            <span>Transação</span><span className="text-center">Data</span><span className="text-right">Valor</span>{onPagar && <span />}
          </div>
          {itens.map(tx => (
            <div
              key={tx.id}
              onClick={() => onEditar(tx)}
              className={`grid ${colsLinha} gap-2 items-center px-6 py-[5px] border-b border-gray-100 dark:border-gray-700 last:border-0 cursor-pointer hover:bg-white/5 transition-colors`}
            >
              <span className="text-[16px] text-gray-700 dark:text-gray-200 truncate flex items-center gap-1 min-w-0">
                {tx.id_recorrencia && (
                  <span className="w-3 h-3 rounded-full border border-gray-400 flex items-center justify-center flex-shrink-0 text-[11px] text-gray-400">↻</span>
                )}
                <span className="truncate">{tx.descricao}</span>
                {tx.nr_parcela && tx.total_parcelas && (
                  <span className="text-gray-400 text-[14px] flex-shrink-0">({tx.nr_parcela}/{tx.total_parcelas})</span>
                )}
              </span>
              <span className="text-[15px] text-gray-400 text-center whitespace-nowrap">{formatData(tx.data)}</span>
              <span className={`text-[16px] font-semibold text-right whitespace-nowrap ${tx.tipo === 'RECEITA' ? 'text-av-green' : 'text-red-400'}`}>
                {tx.tipo === 'RECEITA' ? '+' : '-'}{formatBRL(tx.valor)}
              </span>
              {onPagar && (
                // Transferência não tem baixa avulsa (mesma regra do Extrato)
                tx.id_par_transferencia ? <span /> : (
                  <button
                    onClick={e => { e.stopPropagation(); onPagar(tx) }}
                    title="Pagar"
                    aria-label={`Pagar ${tx.descricao}`}
                    className="w-6 h-6 rounded-md border border-white/10 flex items-center justify-center hover:border-av-green/60 hover:bg-av-green/10 transition-colors"
                    style={{ color: '#00c896' }}
                  >
                    <Check size={12} />
                  </button>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// -- Card de alertas agrupado por conta -------------------
const CardAlertas = memo(function CardAlertas({
  titulo, cor, total, itens, contas, onVerTodos, onEditar, onPagar, filtravel, mes,
}: {
  titulo: string; cor: string; total: number
  itens: Transacao[]; contas: Conta[]; onVerTodos: () => void; onEditar: (tx: Transacao) => void
  onPagar?: (tx: Transacao) => void
  filtravel?: boolean; mes?: string
}) {
  const [aberto, setAberto] = useState(true)
  const [periodo, setPeriodo] = useState<'mes' | '30dias'>('mes')

  // Filtrar itens pelo periodo selecionado (so quando filtravel=true)
  const itensFiltrados = (() => {
    if (!filtravel) return itens
    if (periodo === 'mes') {
      // Somente do mes selecionado no dashboard
      const anoMes = mes ?? mesAtual()
      return itens.filter(t => t.data.startsWith(anoMes))
    }
    // 30 dias: a partir de HOJE ate hoje+30 - independente do mes selecionado
    const hoje = new Date()
    const limite = new Date(hoje)
    limite.setDate(hoje.getDate() + 30)
    const limiteStr = dataParaYMD(limite)
    const hojeStr   = dataParaYMD(hoje)
    return itens.filter(t => t.data > hojeStr && t.data <= limiteStr)
  })()

  const totalFiltrado = itensFiltrados.reduce((s, t) => s + (t.tipo === 'DESPESA' ? -t.valor : t.valor), 0)

  // Agrupar itens por conta_id
  const porConta = itensFiltrados.reduce<Record<string, Transacao[]>>((acc, tx) => {
    if (!acc[tx.conta_id]) acc[tx.conta_id] = []
    acc[tx.conta_id].push(tx)
    return acc
  }, {})

  const contaMap = Object.fromEntries(contas.map(c => [c.conta_id, c]))

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden">
      {/* Cabecalho do card - clicavel */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
        <button
          onClick={() => setAberto(a => !a)}
          className="flex items-center gap-2 hover:opacity-70 transition-opacity"
        >
          <span className="w-2 h-2 rounded-full" style={{ background: cor }}/>
          <span className="text-[16px] font-semibold text-gray-700 dark:text-gray-200">{titulo}</span>
          <span className="text-[16px] font-bold" style={{ color: cor }}>{formatBRL(Math.abs(filtravel ? totalFiltrado : total))}</span>
          {aberto ? <ChevronDown size={13} className="text-gray-400"/> : <ChevronRight size={13} className="text-gray-400"/>}
        </button>
        {filtravel && aberto && (() => {
          const mesAtualStr = mesAtual()
          const isMesAtual  = !mes || mes === mesAtualStr
          if (!isMesAtual) return null
          return (
            <div className="flex rounded-lg overflow-hidden border border-white/10 text-[14px] font-semibold">
              {(['mes', '30dias'] as const).map((p, i) => (
                <button
                  key={p}
                  onClick={() => setPeriodo(p)}
                  className="px-2 py-1 transition-colors"
                  style={{
                    background: periodo === p ? 'rgba(240,180,41,0.15)' : 'transparent',
                    color: periodo === p ? '#f0b429' : '#8b92a8',
                    borderRight: i === 0 ? '1px solid rgba(255,255,255,0.1)' : 'none',
                  }}
                >
                  {p === 'mes' ? 'Este mês' : '30 dias'}
                </button>
              ))}
            </div>
          )
        })()}
      </div>

      {/* Grupos por conta */}
      {aberto && <div className="max-h-[240px] overflow-y-auto">
        {Object.keys(porConta).length === 0 && (
          <p className="text-[16px] text-gray-400 text-center py-6">Nenhum lançamento pendente</p>
        )}
        {Object.entries(porConta).map(([contaId, txs]) => {
          const conta    = contaMap[contaId]
          const totalConta = txs.reduce((s, t) => s + (t.tipo === 'DESPESA' ? -t.valor : t.valor), 0)
          const corTotal   = totalConta >= 0 ? '#00c896' : '#ff6b4a'
          return (
            <GrupoConta
              key={contaId}
              nomeConta={conta?.nome ?? 'Conta desconhecida'}
              icone={conta?.icone ?? null}
              cor={conta?.cor ?? null}
              total={totalConta}
              itens={txs}
              corTotal={corTotal}
              onEditar={onEditar}
              onPagar={onPagar}
            />
          )
        })}
      </div>}

      {aberto && (
        <button
          onClick={onVerTodos}
          className="w-full text-[15px] text-av-blue py-2 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border-t border-gray-100 dark:border-gray-700"
        >
          Ver todos os lançamentos
        </button>
      )}
    </div>
  )
})

// -- Grafico barras + linha de saldo ----------------------
const GraficoBarras = memo(function GraficoBarras({ historico, oculto, pagos, pendentes, projecoes, loading = false, onMesClick }: {
  historico: { mes: string; total_entradas: number; total_saidas: number; saldo_mes?: number }[];
  oculto: boolean;
  pagos: { receitas: number; despesas: number }[];
  pendentes: { receitas: number; despesas: number }[];
  projecoes: { receitas: number; despesas: number }[];
  loading?: boolean;
  onMesClick?: (mes: string) => void;
}) {
  const isAndroid = Capacitor.isNativePlatform()
  const [isPortrait, setIsPortrait] = useState(window.innerHeight > window.innerWidth)

  useEffect(() => {
    const handler = () => setIsPortrait(window.innerHeight > window.innerWidth)
    window.addEventListener('resize', handler)
    window.addEventListener('orientationchange', handler)
    return () => {
      window.removeEventListener('resize', handler)
      window.removeEventListener('orientationchange', handler)
    }
  }, [])

  const nMeses = isAndroid ? (isPortrait ? 3 : 6) : historico.length
  const hSlice = nMeses >= historico.length ? historico : historico.slice(-nMeses)
  const pSlice = nMeses >= pagos.length ? pagos : pagos.slice(-nMeses)
  const penSlice = nMeses >= pendentes.length ? pendentes : pendentes.slice(-nMeses)
  const projSlice = nMeses >= projecoes.length ? projecoes : projecoes.slice(-nMeses)

  const labels = hSlice.map(h => mesLabel(h.mes))

  const data = {
    labels,
    datasets: [
      // Receitas (stacked)
      {
        type: 'bar' as const,
        label: 'Receitas Pagas',
        data: pSlice.map(p => p.receitas),
        backgroundColor: '#10b981',
        borderRadius: 4,
        stack: 'receitas',
        yAxisID: 'y',
        order: 3,
      },
      {
        type: 'bar' as const,
        label: 'Receitas Pendentes',
        data: penSlice.map(p => p.receitas),
        backgroundColor: '#84cc16',
        borderRadius: 4,
        stack: 'receitas',
        yAxisID: 'y',
        order: 3,
      },
      {
        type: 'bar' as const,
        label: 'Receitas Projeções',
        data: projSlice.map(p => p.receitas),
        backgroundColor: '#06b6d4',
        borderRadius: 4,
        stack: 'receitas',
        yAxisID: 'y',
        order: 3,
      },
      // Despesas (stacked)
      {
        type: 'bar' as const,
        label: 'Despesas Pagas',
        data: pSlice.map(p => p.despesas),
        backgroundColor: '#dc2626',
        borderRadius: 4,
        stack: 'despesas',
        yAxisID: 'y',
        order: 3,
      },
      {
        type: 'bar' as const,
        label: 'Despesas Pendentes',
        data: penSlice.map(p => p.despesas),
        backgroundColor: '#f59e0b',
        borderRadius: 4,
        stack: 'despesas',
        yAxisID: 'y',
        order: 3,
      },
      {
        type: 'bar' as const,
        label: 'Despesas Projeções',
        data: projSlice.map(p => p.despesas),
        backgroundColor: '#8b5cf6',
        borderRadius: 4,
        stack: 'despesas',
        yAxisID: 'y',
        order: 3,
      },
      {
        type: 'line' as const,
        label: 'Resultado',
        data: hSlice.map(h => h.total_entradas - h.total_saidas),
        borderColor: '#f97316',
        backgroundColor: 'rgba(249,115,22,0.1)',
        borderWidth: 2,
        borderDash: [4, 3],
        pointRadius: 4,
        pointBackgroundColor: '#f97316',
        pointBorderColor: '#fff',
        pointBorderWidth: 1.5,
        tension: 0.35,
        fill: false,
        yAxisID: 'yResultado',
        order: 2,
      },
      {
        type: 'line' as const,
        label: 'Saldo',
        data: oculto ? hSlice.map(() => null) : hSlice.map(h => h.saldo_mes ?? null),
        borderColor: '#a78bfa',
        backgroundColor: 'rgba(167,139,250,0.15)',
        borderWidth: 2,
        pointRadius: 4,
        pointBackgroundColor: '#a78bfa',
        pointBorderColor: '#fff',
        pointBorderWidth: 1.5,
        tension: 0.35,
        fill: false,
        yAxisID: 'ySaldo',
        order: 1,
      },
    ],
  }

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    onClick: (
      _evt: unknown,
      elements: { index: number }[],
      chart: { tooltip?: { _active?: { index: number }[] } },
    ) => {
      if (!onMesClick) return
      // Tooltip ativo (mode 'index') é a fonte mais confiável do mês clicado
      const idxTooltip = chart?.tooltip?._active?.[0]?.index
      const idx = idxTooltip ?? elements?.[0]?.index
      if (idx === undefined) return
      const m = historico[idx]?.mes
      if (m) onMesClick(m)
    },
    onHover: (evt: { native?: Event }, elements: unknown[]) => {
      const target = (evt?.native?.target as HTMLElement | undefined)
      if (target && onMesClick) target.style.cursor = elements.length > 0 ? 'pointer' : 'default'
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: () => '',
          afterBody: (items: TooltipItem<'bar'>[]) => {
            if (!items.length) return []
            const idx = items[0].dataIndex

            const recPagas = pagos[idx]?.receitas   ?? 0
            const recPend  = pendentes[idx]?.receitas ?? 0
            const recProj  = projecoes[idx]?.receitas ?? 0
            const desPagas = pagos[idx]?.despesas   ?? 0
            const desPend  = pendentes[idx]?.despesas ?? 0
            const desProj  = projecoes[idx]?.despesas ?? 0
            const saldo    = historico[idx]?.saldo_mes ?? null

            const linhas: string[] = []

            const temReceita = recPagas > 0 || recPend > 0 || recProj > 0
            if (temReceita) {
              linhas.push('  Receitas')
              if (recPagas > 0) linhas.push(`    ✅ Pagas:      ${formatBRL(recPagas)}`)
              if (recPend  > 0) linhas.push(`    🟡 Pendentes:  ${formatBRL(recPend)}`)
              if (recProj  > 0) linhas.push(`    🔵 Projeções:  ${formatBRL(recProj)}`)
            }

            const temDespesa = desPagas > 0 || desPend > 0 || desProj > 0
            if (temDespesa) {
              if (temReceita) linhas.push('')
              linhas.push('  Despesas')
              if (desPagas > 0) linhas.push(`    ✅ Pagas:      ${formatBRL(desPagas)}`)
              if (desPend  > 0) linhas.push(`    🟡 Pendentes:  ${formatBRL(desPend)}`)
              if (desProj  > 0) linhas.push(`    🔵 Projeções:  ${formatBRL(desProj)}`)
            }

            const resultado = (recPagas + recPend + recProj) - (desPagas + desPend + desProj)
            if (temReceita || temDespesa) linhas.push('')
            linhas.push(`  Resultado: ${resultado >= 0 ? '+' : ''}${formatBRL(resultado)}`)
            if (!oculto && saldo !== null) linhas.push(`  Saldo:     ${formatBRL(saldo)}`)

            return linhas
          },
          title: (items: TooltipItem<'bar'>[]) => {
            if (!items.length) return ''
            const h = historico[items[0].dataIndex]
            return h?.mes ? mesLabel(h.mes) : ''
          },
        },
      },
    },
    scales: {
      x: {
        ticks: { color: '#9ca3af', font: { size: 14 } },
        grid: { display: false },
        border: { display: false },
      },
      y: {
        position: 'left' as const,
        ticks: {
          color: '#9ca3af',
          font: { size: 14 },
          callback: (v: number | string) => `R$${(Number(v)/1000).toFixed(0)}k`,
        },
        grid: { color: 'rgba(128,128,128,0.1)' },
        border: { display: false },
      },
      ySaldo: {
        position: 'right' as const,
        display: !oculto,
        ticks: {
          color: '#a78bfa',
          font: { size: 14 },
          callback: (v: number | string) => `R$${(Number(v)/1000).toFixed(0)}k`,
        },
        grid: { display: false },
        border: { display: false },
      },
      // Eixo invisível dedicado à linha de Resultado. Sem isso, a linha
      // dividia a escala com o Saldo acumulado (centenas de milhares),
      // ficando achatada perto de zero. Auto-ajusta à faixa do resultado.
      yResultado: {
        display: false,
        position: 'right' as const,
      },
    },
  }

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4">
      <p className="text-[17px] font-semibold text-gray-700 dark:text-gray-200 mb-0.5">Evolução mensal</p>
      <p className="text-[15px] text-gray-400 mb-3">Receitas, despesas e saldo - últimos {nMeses} meses</p>
      <div className="flex flex-wrap gap-x-6 gap-y-1 mb-3 text-[14px]">
        <div className="flex items-center gap-2">
          <span className="text-gray-600 font-semibold">Status:</span>
          {pagos.some(p => p.receitas > 0 || p.despesas > 0) && (
            <>
              <span className="w-2 h-2 rounded-sm bg-green-500"/>
              <span className="text-gray-600">Pagas</span>
            </>
          )}
          {pendentes.some(p => p.receitas > 0 || p.despesas > 0) && (
            <>
              <span className="w-2 h-2 rounded-sm bg-yellow-500"/>
              <span className="text-gray-600">Pendentes</span>
            </>
          )}
          {projecoes.some(p => p.receitas > 0 || p.despesas > 0) && (
            <>
              <span className="w-2 h-2 rounded-sm bg-blue-500"/>
              <span className="text-gray-600">Projeções</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-gray-600 font-semibold">Linhas:</span>
          <svg width="16" height="8"><line x1="0" y1="4" x2="16" y2="4" stroke="#f97316" strokeWidth="2" strokeDasharray="4 3"/></svg>
          <span className="text-gray-600">Resultado</span>
          <svg width="16" height="8"><line x1="0" y1="4" x2="16" y2="4" stroke="#a78bfa" strokeWidth="2"/></svg>
          <span className="text-gray-600">Saldo</span>
        </div>
      </div>
      <div style={{ position: 'relative', height: '300px', width: '100%' }}>
        {loading ? (
          <div className="absolute inset-0 flex flex-col justify-end gap-2 px-2 pb-2">
            {[0.6, 0.85, 0.5, 0.75, 0.4, 0.9].map((h, i) => (
              <div key={i} className="flex-1 flex items-end gap-1">
                <div className="flex-1 rounded animate-pulse" style={{ height: `${h * 100}%`, background: 'rgba(255,255,255,0.07)' }} />
                <div className="flex-1 rounded animate-pulse" style={{ height: `${(1 - h * 0.6) * 100}%`, background: 'rgba(255,255,255,0.05)' }} />
              </div>
            ))}
          </div>
        ) : (
          /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
          <Chart type="bar" data={data} options={options as any} />
        )}
      </div>
    </div>
  )
})

// -- Grafico donut de categoria ---------------------------

const rotuloCurto = (s: string, max = 13) => s.length > max ? `${s.slice(0, max - 1)}…` : s

const GraficoDonut = memo(function GraficoDonut({ titulo, subtitulo, total, dados, corCentro, topN = 5 }: {
  titulo: string; subtitulo: string; total: number
  dados: DespesaCategoria[]; corCentro: string
  topN?: number
}) {
  const isAndroid = Capacitor.getPlatform() === 'android'
  const [expandido, setExpandido] = useState(false)
  const [legendaAberta, setLegendaAberta] = useState(!isAndroid)
  const [busca, setBusca] = useState('')

  // Normaliza para busca: lowercase + sem acento. Mesmo padrão de outras telas.
  const normalizar = (s: string) =>
    s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const dadosFiltrados = busca.trim()
    ? dados.filter(d => normalizar(d.categoria_nome).includes(normalizar(busca.trim())))
    : dados
  const totalFiltrado = busca.trim()
    ? dadosFiltrados.reduce((s, d) => s + d.total, 0)
    : total

  // Reseta busca ao fechar
  const fechar = () => { setExpandido(false); setBusca('') }

  // Soma das categorias mostradas (no donut/lista compacta). Se houver mais que
  // topN, a soma das demais vira a fatia "Outros".
  const tops    = dados.slice(0, topN)
  const sobras  = dados.slice(topN)
  const outros  = sobras.reduce((s, d) => s + d.total, 0)
  const temOutros = sobras.length > 0

  const labelsChart = temOutros ? [...tops.map(d => d.categoria_nome), 'Outros'] : tops.map(d => d.categoria_nome)
  const valuesChart = temOutros ? [...tops.map(d => d.total),       outros]      : tops.map(d => d.total)
  const suavizarCor = (hex: string, mix = 0.28) => {
    const h = hex.replace('#', '')
    const r = parseInt(h.slice(0, 2), 16)
    const g = parseInt(h.slice(2, 4), 16)
    const b = parseInt(h.slice(4, 6), 16)
    const m = (c: number) => Math.round(c + (255 - c) * mix)
    return `rgb(${m(r)}, ${m(g)}, ${m(b)})`
  }
  const coresChart  = temOutros
    ? [...tops.map((_, i) => suavizarCor(CORES_CATEGORIA[i % CORES_CATEGORIA.length])), '#a3a9b8']
    : tops.map((_, i) => suavizarCor(CORES_CATEGORIA[i % CORES_CATEGORIA.length]))

  const formatPct = (v: number) => total > 0 ? ((v / total) * 100).toFixed(1) : '0.0'

  // Mesmo padrão visual do donut "Ativos na Carteira" (InvestimentosPage):
  // nome + % dentro de cada fatia grande o suficiente (fatias pequenas só no
  // tooltip) e o total no buraco central — sem legenda em grade abaixo.
  //
  // IMPORTANTE: react-chartjs-2 só aplica a prop `plugins` na criação inicial
  // do Chart.js (veja node_modules/react-chartjs-2/dist/index.js) — updates
  // subsequentes só repassam `data`/`options`, nunca `plugins`. Por isso este
  // plugin NÃO pode capturar `total`/`corCentro` via closure (ficaria travado
  // no valor do primeiro render, tipicamente 0 porque os dados ainda não
  // carregaram) — ele lê `chart.options.plugins.donutCenterText` a cada
  // desenho, que É atualizado a cada render via a prop `options`.
  const donutLabelsPlugin = useMemo(() => ({
    id: 'donut-labels',
    afterDatasetsDraw(chart: ChartJS) {
      const meta = chart.getDatasetMeta(0)
      const dataset = chart.data.datasets[0] as { data: number[] } | undefined
      if (!meta?.data?.length || !dataset?.data?.length) return

      const ctx = chart.ctx
      const totalDataset = dataset.data.reduce((s, v) => s + Number(v || 0), 0)
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      if (totalDataset > 0) {
        meta.data.forEach((arcEl, i) => {
          const value = Number(dataset.data[i] || 0)
          const pct = (value / totalDataset) * 100
          if (pct < 5) return // fatia muito pequena: identifica só no tooltip

          const pos = (arcEl as unknown as { tooltipPosition: () => { x: number; y: number } }).tooltipPosition()
          const label = rotuloCurto(String(chart.data.labels?.[i] ?? ''), 14)

          ctx.fillStyle = '#0e1525'
          ctx.font = '600 10px Space Grotesk, system-ui, sans-serif'
          ctx.fillText(label, pos.x, pos.y - 8)
          ctx.font = '700 12px Space Grotesk, system-ui, sans-serif'
          ctx.fillText(`${pct.toFixed(1).replace('.', ',')}%`, pos.x, pos.y + 8)
        })
      }

      // Total no buraco central — lido de chart.options (não de closure) para
      // sempre refletir o valor do render mais recente, ver nota acima.
      const centro = (chart.options.plugins as { donutCenterText?: { total: number; cor: string } } | undefined)?.donutCenterText
      const arc0 = meta.data[0] as unknown as { x: number; y: number } | undefined
      if (arc0 && centro) {
        ctx.fillStyle = '#8b92a8'
        ctx.font = '500 11px Space Grotesk, system-ui, sans-serif'
        ctx.fillText('Total', arc0.x, arc0.y - 11)
        ctx.fillStyle = centro.cor
        ctx.font = '700 16px Space Grotesk, system-ui, sans-serif'
        ctx.fillText(formatBRL(centro.total), arc0.x, arc0.y + 9)
      }

      ctx.restore()
    },
  }), [])

  return (
    <div className="rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 flex flex-col">
      {/* Cabeçalho — mesmo padrão do card "Ativos na Carteira" (Investimentos) */}
      <div
        className={`flex items-center justify-between mb-3 ${isAndroid ? 'cursor-pointer select-none' : ''}`}
        onClick={() => isAndroid && setLegendaAberta(!legendaAberta)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-[15px] font-semibold text-gray-700 dark:text-white truncate">{titulo}</p>
            {isAndroid && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-white/5 text-gray-400 uppercase tracking-wider">
                {legendaAberta ? 'Ocultar' : 'Ver'}
              </span>
            )}
          </div>
          <p className="text-[13px] text-gray-400 truncate" style={{ color: '#8b92a8' }}>{subtitulo}</p>
        </div>
        {dados.length > topN && (
          <button
            onClick={(e) => { e.stopPropagation(); setExpandido(true) }}
            className="text-[13px] font-semibold px-2 py-0.5 rounded-full transition-colors hover:bg-blue-500/20 flex-shrink-0 ml-2"
            style={{ background: 'rgba(77,166,255,0.12)', color: '#4da6ff' }}
            title="Ver todas as categorias"
          >
            Ver todas ({dados.length})
          </button>
        )}
      </div>

      {/* Rosca em destaque: rótulos (nome + %) dentro das fatias e total no
          centro — clicável, também abre a expansão.
          O wrapper externo (`relative`) participa do layout flex normalmente,
          mas o canvas mora num filho `absolute inset-0`: assim o tamanho do
          canvas nunca realimenta o tamanho do próprio wrapper (loop clássico
          do Chart.js responsive dentro de containers com altura automática,
          que só cresce e nunca encolhe ao trocar de mês). */}
      <div
        className="flex-1 min-h-[292px] relative"
        style={{ cursor: dados.length > topN ? 'pointer' : 'default' }}
        onClick={() => { if (dados.length > topN) setExpandido(true) }}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <Doughnut
            data={{
              labels: labelsChart,
              datasets: [{
                data: valuesChart,
                backgroundColor: coresChart,
                borderWidth: 0,
                borderRadius: 12,
                spacing: 3,
                hoverOffset: 8,
              }],
            }}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              cutout: '62%',
              plugins: {
                legend: { display: false },
                tooltip: {
                  backgroundColor: 'rgba(10,15,26,0.94)',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderWidth: 1,
                  padding: 10,
                  titleColor: '#e8eaf0',
                  bodyColor: '#c5cad8',
                  displayColors: true,
                  callbacks: {
                    label: (ctx: TooltipItem<'doughnut'>) => ` ${formatBRL(ctx.parsed)} (${formatPct(ctx.parsed)}%)`,
                  },
                },
                // Lido pelo donutLabelsPlugin a cada desenho — ver nota acima
                // sobre por que o total não pode vir de closure.
                donutCenterText: { total, cor: corCentro },
                /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
              } as any,
            }}
            plugins={[donutLabelsPlugin]}
          />
        </div>
      </div>

      {/* Legenda compacta — apenas top N, com valor e percentual. */}
      {legendaAberta && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0 mt-4">
          {tops.map((d, i) => (
            <div key={d.categoria_id} className="rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] px-3 py-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: coresChart[i] }} />
                <span className="flex-1 min-w-0 text-[14px] font-semibold text-gray-700 dark:text-gray-200 truncate">{d.categoria_nome}</span>
                <span className="text-[13px] font-bold text-gray-400 whitespace-nowrap">{formatPct(d.total)}%</span>
              </div>
              <p className="mt-1 text-[14px] font-bold text-gray-700 dark:text-gray-100">{formatBRL(d.total)}</p>
            </div>
          ))}
          {temOutros && (
            <div className="rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] px-3 py-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: '#a3a9b8' }} />
                <span className="flex-1 min-w-0 text-[14px] font-semibold text-gray-500 italic truncate">Outros ({sobras.length})</span>
                <span className="text-[13px] font-bold text-gray-400 whitespace-nowrap">{formatPct(outros)}%</span>
              </div>
              <p className="mt-1 text-[14px] font-bold text-gray-500">{formatBRL(outros)}</p>
            </div>
          )}
        </div>
      )}

      {/* Modal expandido — lista completa com valor e % */}
      {expandido && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center px-4"
          onClick={fechar}
        >
          <div className="fixed inset-0 bg-black/60" />
          <div
            className="relative bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
              <div>
                <p className="text-[18px] font-bold text-gray-800 dark:text-gray-100">{titulo} — todas as categorias</p>
                <p className="text-[15px] text-gray-400 mt-0.5">
                  {subtitulo} ·{' '}
                  {busca.trim()
                    ? <>{dadosFiltrados.length} de {dados.length} categorias · subtotal {formatBRL(totalFiltrado)}</>
                    : <>{dados.length} categorias · total {formatBRL(total)}</>
                  }
                </p>
              </div>
              <button
                onClick={fechar}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                style={{ color: '#8b92a8' }}
              >
                <span className="text-lg">×</span>
              </button>
            </div>

            {/* Campo de busca */}
            <div className="px-5 py-3 border-b border-gray-100 dark:border-gray-700">
              <div
                className="flex items-center gap-2 rounded-lg px-3 py-1.5 border"
                style={{
                  background: '#131825',
                  borderColor: busca ? 'rgba(77,166,255,0.4)' : 'rgba(255,255,255,0.1)',
                }}
              >
                <Search size={13} style={{ color: '#8b92a8' }} />
                <input
                  autoFocus
                  type="text"
                  value={busca}
                  onChange={e => setBusca(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setBusca('') } }}
                  placeholder="Buscar categoria..."
                  className="flex-1 bg-transparent text-[16px] text-white placeholder-[#4a5168] focus:outline-none"
                />
                {busca && (
                  <button
                    onClick={() => setBusca('')}
                    title="Limpar busca"
                    className="p-0.5 rounded hover:bg-white/10 transition-colors"
                  >
                    <X size={12} style={{ color: '#8b92a8' }} />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-y-auto px-5 pb-5">
              {dados.length === 0 ? (
                <p className="text-[16px] text-center text-gray-400 py-8">Nenhuma categoria neste período.</p>
              ) : dadosFiltrados.length === 0 ? (
                <p className="text-[16px] text-center text-gray-400 py-8">
                  Nenhuma categoria encontrada para "{busca.trim()}".
                </p>
              ) : (
                <table className="w-full border-collapse">
                  <thead>
                    {/* Cabeçalho sticky: bg sólido nas células (mais robusto que no thead/tr)
                        e shadow inset embaixo para criar separação visual ao rolar */}
                    <tr className="text-[14px] font-bold uppercase tracking-wider text-gray-400">
                      {(['#', 'Categoria', 'Valor', '%', 'Distribuição'] as const).map((h, i) => (
                        <th
                          key={h}
                          className={
                            'sticky top-0 z-10 bg-white dark:bg-gray-800 py-2 ' +
                            (i === 0 ? 'text-left w-[30px] ' :
                             i === 1 ? 'text-left ' :
                             i === 2 ? 'text-right w-[100px] ' :
                             i === 3 ? 'text-right w-[60px] ' :
                                       'text-left pl-3 w-[120px] ')
                          }
                          style={{ boxShadow: 'inset 0 -1px 0 rgba(255,255,255,0.08), 0 1px 0 rgba(255,255,255,0.08)' }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dadosFiltrados.map((d) => {
                      // Cor mantém o índice ORIGINAL da categoria no ranking
                      // (para coerência visual com o donut, independente do filtro)
                      const idxOriginal = dados.findIndex(x => x.categoria_id === d.categoria_id)
                      const cor = CORES_CATEGORIA[idxOriginal % CORES_CATEGORIA.length]
                      const pct = total > 0 ? (d.total / total) * 100 : 0
                      return (
                        <tr key={d.categoria_id} className="border-b border-gray-100 dark:border-gray-700/50 last:border-0">
                          <td className="py-2 text-[15px] text-gray-400">{idxOriginal + 1}</td>
                          <td className="py-2 text-[16px] text-gray-700 dark:text-gray-200">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-sm flex-shrink-0" style={{ background: cor }} />
                              <span>{d.categoria_nome}</span>
                            </div>
                          </td>
                          <td className="py-2 text-right text-[16px] font-semibold text-gray-700 dark:text-gray-200">{formatBRL(d.total)}</td>
                          <td className="py-2 text-right text-[15px] text-gray-500">{pct.toFixed(1)}%</td>
                          <td className="py-2 pl-3">
                            <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-700">
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: cor }} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 dark:border-gray-600">
                      <td colSpan={2} className="py-2.5 text-[15px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                        {busca.trim() ? 'Subtotal' : 'Total'}
                      </td>
                      <td className="py-2.5 text-right text-[17px] font-bold text-gray-800 dark:text-gray-100">{formatBRL(totalFiltrado)}</td>
                      <td className="py-2.5 text-right text-[15px] text-gray-500">
                        {total > 0 ? ((totalFiltrado / total) * 100).toFixed(1) : '0.0'}%
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
})

// -- Card de últimas alterações ------------------------------------
// Fonte: trilha_auditoria (tabela=transacoes), não a tabela transacoes
// direto — assim EXCLUSÕES também aparecem (a linha já não existe mais em
// transacoes pra listar por lá, mas o snapshot fica em dados_antigos).
// Ver ARCHITECTURE.md § "Trilha de auditoria".
type SnapshotTransacao = {
  descricao?: string | null; valor?: number; tipo?: string
  data?: string; status?: string; conta_id?: string
}

function formatRelativo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const min  = Math.floor(diff / 60000)
  if (min < 1)  return 'agora'
  if (min < 60) return `${min}min atrás`
  const h = Math.floor(min / 60)
  if (h < 24)   return `${h}h atrás`
  const d = Math.floor(h / 24)
  if (d < 7)    return `${d}d atrás`
  return formatData(iso.split('T')[0])
}

const ROTULO_OPERACAO: Record<OperacaoAuditoria, string> = {
  INSERT: 'criado', UPDATE: 'editado', DELETE: 'excluído',
}
const COR_OPERACAO: Record<OperacaoAuditoria, string> = {
  INSERT: 'bg-green-500', UPDATE: 'bg-amber-400', DELETE: 'bg-red-400',
}

// Modal "Ver alterações" — mostra o diff de UM evento da trilha (o item já
// traz dados_antigos/dados_novos, sem precisar de nova chamada). Estilo
// dark fixo, mesmo padrão de ModalLembrete/Drawer usados no resto do app.
function ModalVerAlteracao({ item, onClose, contas }: { item: TrilhaAuditoriaItem | null; onClose: () => void; contas: Conta[] }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape' && item) onClose() }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [item, onClose])

  if (!item) return null
  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-[200]" onClick={onClose} />
      <div role="dialog" aria-modal="true"
        className="fixed z-[201] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2
          w-[min(440px,calc(100vw-32px))] max-h-[80vh] rounded-2xl border border-white/10 flex flex-col"
        style={{ background: '#1a1f2e' }}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <History size={15} style={{ color: '#4da6ff' }} />
            <span className="text-[18px] font-semibold" style={{ color: '#e8eaf0' }}>
              Lançamento {ROTULO_OPERACAO[item.operacao]}
            </span>
          </div>
          <button onClick={onClose}
            className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center hover:border-white/30"
            style={{ color: '#8b92a8' }}>
            <X size={14} />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">
          <p className="text-[13px] mb-3" style={{ color: '#8b92a8' }}>{formatDataHoraCompleta(item.alterado_em)}</p>
          <DiffAuditoria item={item} contas={contas} />
        </div>
      </div>
    </>
  )
}

function formatDataHoraCompleta(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit',
  })
}

const CardUltimasAlteracoes = memo(function CardUltimasAlteracoes({ contas, onEditar }: { contas: Conta[]; onEditar: (id: string) => void }) {
  const [aberto,      setAberto]      = useState(false)
  // Filtro opcional por conta — 'todas' = sem filtro
  const [contaFiltro, setContaFiltro] = useState<string>('todas')
  // Localizar/filtrar por descrição — client-side, sobre os itens já carregados
  const [busca,       setBusca]       = useState('')
  const [verAlteracao, setVerAlteracao] = useState<TrilhaAuditoriaItem | null>(null)

  const contasOrdenadas = [...contas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  // user_id explícito: admin enxerga a trilha de TODOS por RLS, e sem este
  // filtro o card mostrava alterações de outros usuários. No espaço de um
  // dono (agregado) o uid de contexto é o do dono, dono dos registros.
  const uidCtx = useContextoUserId()
  // Paginação: começa com 20 e cada "Ver mais" soma 20 (teto 500 do backend).
  const [limite, setLimite] = useState(20)
  const { itens: itensBrutos, loading, recarregar } = useTrilhaAuditoria(
    { tabela: 'transacoes', user_id: uidCtx ?? undefined, conta_id: contaFiltro === 'todas' ? undefined : contaFiltro, limit: limite },
    aberto,
  )

  const buscaNorm = busca.trim().toLowerCase()
  const itens = buscaNorm
    ? itensBrutos.filter(item => {
        const snap = (item.dados_novos ?? item.dados_antigos) as SnapshotTransacao | null
        return (snap?.descricao ?? '').toLowerCase().includes(buscaNorm)
      })
    : itensBrutos

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4">
      <button
        onClick={() => setAberto(o => !o)}
        className="flex items-center justify-between w-full"
      >
        <div className="flex items-center gap-2">
          <History size={14} className="text-blue-400"/>
          <span className="text-[16px] font-semibold text-gray-500 dark:text-gray-400">Últimas alterações</span>
        </div>
        {aberto ? <ChevronDown size={14} className="text-gray-400"/> : <ChevronRight size={14} className="text-gray-400"/>}
      </button>

      {aberto && (
        <div className="mt-3">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <div className="relative flex-1 min-w-[140px]">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"/>
              <input
                type="text"
                value={busca}
                onChange={e => setBusca(e.target.value)}
                placeholder="Localizar por descrição..."
                className="w-full text-[14px] pl-7 pr-2 py-1 rounded-md border border-gray-200 dark:border-gray-600 bg-transparent text-gray-700 dark:text-gray-200 placeholder:text-gray-400"
              />
            </div>
            <select
              value={contaFiltro}
              onChange={e => { setContaFiltro(e.target.value); setLimite(20) }}
              className="text-[14px] bg-blue-400/10 border border-blue-400/30 rounded-md text-av-blue px-2 py-1 cursor-pointer"
              style={{ colorScheme: 'auto' }}
            >
              <option value="todas">Todas as contas</option>
              {contasOrdenadas.map(c => (
                <option key={c.conta_id} value={c.conta_id}>{c.nome}</option>
              ))}
            </select>
            <button
              onClick={() => recarregar()}
              className="text-[14px] text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 flex items-center gap-1"
            >
              <RefreshCw size={10}/> Atualizar
            </button>
          </div>
          {loading ? (
            <p className="text-[16px] text-gray-400 text-center py-4">Carregando...</p>
          ) : itens.length === 0 ? (
            <p className="text-[16px] text-gray-400 text-center py-4">
              {buscaNorm ? 'Nenhuma alteração encontrada para essa busca.' : 'Nenhuma alteração encontrada.'}
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {itens.map(item => {
                const snap = (item.dados_novos ?? item.dados_antigos) as SnapshotTransacao | null
                const conta = contas.find(c => c.conta_id === snap?.conta_id)
                const isRec = snap?.tipo === 'RECEITA'
                const excluido = item.operacao === 'DELETE'
                return (
                  <div key={item.id} className="flex items-start gap-2 py-1.5 border-b border-gray-100 dark:border-gray-700 last:border-0 rounded">
                    <span className={`mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0 ${COR_OPERACAO[item.operacao]}`}/>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[16px] truncate ${excluido ? 'line-through text-gray-400 dark:text-gray-500' : 'text-gray-700 dark:text-gray-200'}`}>
                        {snap?.descricao || '—'}
                      </p>
                      <p className="text-[14px] text-gray-400 truncate">
                        {snap?.data ? formatData(snap.data) : '—'} · {conta?.nome ?? '—'} · {ROTULO_OPERACAO[item.operacao]} {formatRelativo(item.alterado_em)}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className={`text-[16px] font-semibold ${isRec ? 'text-green-500' : 'text-red-400'}`}>
                        {snap?.valor != null ? formatBRL(snap.valor) : '—'}
                      </p>
                      <div className="flex items-center justify-end gap-1 mt-1">
                        {!excluido && (
                          <button onClick={() => onEditar(item.registro_id)} title="Editar registro"
                            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                            <Pencil size={13} />
                          </button>
                        )}
                        <button onClick={() => setVerAlteracao(item)} title="Ver o que foi alterado"
                          className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                          <Eye size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
              {itensBrutos.length >= limite && limite < 500 && (
                <button onClick={() => setLimite(l => l + 20)}
                  className="w-full text-[14px] text-av-blue hover:underline py-1.5">
                  Ver mais
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <ModalVerAlteracao item={verAlteracao} onClose={() => setVerAlteracao(null)} contas={contas} />
    </div>
  )
})

// -- Card de contas com saldo dinâmico ------------------------------
const CardContas = memo(function CardContas({ contas, oculto, mes, modo, setModo, saldoBaseMes, doMesRaw, ultimaTxPorConta }: {
  contas: Conta[];
  oculto: boolean;
  mes: string;
  historico: { mes: string; saldo_mes?: number }[];
  modo: 'hoje' | 'fim';
  setModo: (m: 'hoje' | 'fim') => void;
  /** Saldo PAGO no fim do mês anterior (vindo do RPC fn_saldos_contas_ate_data). */
  saldoBaseMes: Record<string, number>;
  /** Todas as transações do mês exibido (qualquer status). */
  doMesRaw: Transacao[];
  /** Data do último lançamento por conta (janela carregada — 6 meses). */
  ultimaTxPorConta: Record<string, string>;
}) {
  const navigate = useNavigate()
  const mesAtualStr = mesAtual()
  const isMesAtual = mes === mesAtualStr
  const isAndroid = Capacitor.isNativePlatform()
  const [aberto, setAberto] = useState(!isAndroid)

  // Saldo na data-alvo calculado client-side: parte do saldo PAGO no fim do
  // mês anterior (RPC) e aplica as transações do mês até a data-alvo.
  //
  // Regra de status:
  //   • "Até hoje" (mês atual) ou meses passados → só PAGO (saldo real).
  //   • "Até fim do mês" (atual) ou meses futuros → inclui PENDENTE+PROJECAO
  //     (projeção de saldo final). Com isso a opção do dropdown muda valor.
  const dataAlvo = (() => {
    const hoje = hojeLocal()
    const [y, m] = mes.split('-').map(Number)
    const ultimoDia = dataParaYMD(new Date(y, m, 0))
    if (isMesAtual) return modo === 'hoje' ? hoje : ultimoDia
    return ultimoDia
  })()
  const incluirPlanejado = (mes > mesAtualStr) || (isMesAtual && modo === 'fim')

  const getSaldoConta = (c: Conta): number => {
    const base = saldoBaseMes[c.conta_id]
    if (base === undefined) return c.saldo_atual // fallback enquanto RPC carrega
    let s = base
    for (const tx of doMesRaw) {
      if (tx.conta_id !== c.conta_id) continue
      if (tx.data > dataAlvo) continue
      if (!incluirPlanejado && tx.status !== 'PAGO') continue
      // Regra de negócio: saldo de CARTAO ignora PROJECAO mesmo quando
      // incluirPlanejado=true (alinha com a view vw_saldo_contas e os
      // RPCs fn_saldos_contas_ate_data/fn_saldo_conta_ate_data —
      // ver 20260526000001_saldo_cartao_ignora_projecao.sql).
      if (c.tipo === 'CARTAO' && tx.status === 'PROJECAO') continue
      s += tx.tipo === 'RECEITA' ? tx.valor : -tx.valor
    }
    return s
  }

  const gruposDash = [
    {
      label: 'Contas bancárias',
      cor: '#00c896',
      tipos: ['CORRENTE', 'REMUNERACAO'],
    },
    {
      label: 'Investimentos',
      cor: '#a78bfa',
      tipos: ['INVESTIMENTO'],
    },
    {
      label: 'Carteira',
      cor: '#f0b429',
      tipos: ['CARTEIRA'],
    },
    {
      label: 'Cartões de crédito',
      cor: '#f87171',
      tipos: ['CARTAO'],
    },
    {
      label: 'Outros',
      cor: '#8b92a8',
      tipos: ['OUTROS'],
    },
  ]

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-4">
      <div
        className={`flex items-center justify-between ${isAndroid ? 'cursor-pointer select-none' : ''} ${aberto ? 'mb-3' : ''}`}
        onClick={() => isAndroid && setAberto(!aberto)}
      >
        <div className="flex items-center gap-2">
          <p className="text-[17px] font-semibold text-gray-700 dark:text-gray-200">Minhas contas</p>
          {isAndroid && (
            aberto ? <ChevronDown size={18} className="text-gray-400" /> : <ChevronRight size={18} className="text-gray-400" />
          )}
        </div>
        {isMesAtual && aberto && (
          <select
            value={modo} onChange={e => { e.stopPropagation(); setModo(e.target.value as 'hoje' | 'fim') }}
            className="text-[15px] bg-blue-400/10 border border-blue-400/30 rounded-md text-av-blue px-2 py-1 cursor-pointer"
            style={{ colorScheme: 'auto' }}
          >
            <option value="hoje">Até hoje</option>
            <option value="fim">Até fim do mês</option>
          </select>
        )}
      </div>

      {aberto && (
        <>
          {(() => {
            // Total geral — soma de todos os saldos das contas ativas exibidas.
            const todasAtivas = contas.filter(c => c.ativa)
            const totalGeral = todasAtivas.reduce((s, c) => s + getSaldoConta(c), 0)
            const algumaContaAtiva = todasAtivas.length > 0
            return algumaContaAtiva && (
              <div className="flex items-center justify-between mb-4 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="text-[15px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>Total geral</span>
                <span
                  className="text-[20px] font-bold whitespace-nowrap"
                  style={{ color: totalGeral >= 0 ? '#00c896' : '#ff6b4a' }}
                >
                  {oculto ? OCULTO : formatBRL(totalGeral)}
                </span>
              </div>
            )
          })()}
          {gruposDash.map(grupo => {
            const contasGrupo = contas
              .filter(c => grupo.tipos.includes(c.tipo) && c.ativa)
              .sort((a, b) => getSaldoConta(b) - getSaldoConta(a) || a.nome.localeCompare(b.nome, 'pt-BR'))
            if (contasGrupo.length === 0) return null
            const totalGrupo = contasGrupo.reduce((s, c) => s + getSaldoConta(c), 0)
            // Bancárias e Investimentos ganham linha extra: saldo === 0 mostra a
            // data do último lançamento; saldo ≠ 0 mostra % do total do grupo.
            const temInfoExtra = grupo.label === 'Contas bancárias' || grupo.label === 'Investimentos'
            return (
              <div key={grupo.label} className="mb-4 last:mb-0">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[14px] font-semibold text-gray-400 uppercase tracking-wide">{grupo.label}</span>
                  <span className="text-[15px] font-bold" style={{ color: grupo.cor }}>{oculto ? OCULTO : formatBRL(totalGrupo)}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                  {contasGrupo.map(conta => {
                    const saldoConta = getSaldoConta(conta)
                    let infoExtra: string | null = null
                    if (temInfoExtra) {
                      if (saldoConta === 0) {
                        const ult = ultimaTxPorConta[conta.conta_id]
                        infoExtra = ult
                          ? `Último mov.: ${new Date(ult + 'T12:00:00').toLocaleDateString('pt-BR')}`
                          : 'Sem movimento recente'
                      } else if (totalGrupo !== 0) {
                        const pct = (saldoConta / totalGrupo) * 100
                        infoExtra = `${pct.toFixed(1).replace('.', ',')}% do total`
                      }
                    }
                    return (
                      <div
                        key={conta.conta_id}
                        className="bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg p-3 flex items-center gap-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors"
                        onClick={() => navigate('/lancamentos', { state: { contaId: conta.conta_id, mes } })}
                      >
                        <IconeConta icone={conta.icone} cor={conta.cor} size="md" />
                        <div className="flex-1 min-w-0">
                          <p className="text-[16px] font-semibold text-gray-700 dark:text-gray-200 truncate">{conta.nome}</p>
                          <p className="text-[14px] text-gray-400 truncate">
                            {infoExtra ?? conta.tipo}
                          </p>
                        </div>
                        <p className="text-[16px] font-bold whitespace-nowrap"
                          style={{ color: saldoConta >= 0 ? '#00c896' : '#ff6b4a' }}>
                          {oculto ? OCULTO : formatBRL(saldoConta)}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
})

// -- Painel todos os lembretes ----------------------------
function labelMesAbr(ym: string) {
  const [y, m] = ym.split('-').map(Number)
  return `${MESES_ABREV[m - 1]} ${y}`
}

function PainelTodosLembretes({
  lembretes, loading, onFechar, onEditar, onExcluir, onToggle, onNovo,
}: {
  lembretes: Lembrete[]
  loading: boolean
  onFechar: () => void
  onEditar: (l: Lembrete) => void
  onExcluir: (id: string) => void
  onToggle: (id: string, status: 'PENDENTE' | 'CONCLUIDO') => void
  onNovo: () => void
}) {
  const hoje = hojeLocal()
  const [verTodos, setVerTodos] = useState(false)

  const sorted = [...lembretes].sort((a, b) => a.data.localeCompare(b.data))
  const filtrados = verTodos ? sorted : sorted.filter(l => l.data >= hoje)

  const porMes = filtrados.reduce<Record<string, Lembrete[]>>((acc, l) => {
    const mes = l.data.slice(0, 7)
    if (!acc[mes]) acc[mes] = []
    acc[mes].push(l)
    return acc
  }, {})

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(2px)' }}
      onClick={onFechar}
    >
      <div
        className="rounded-xl border border-white/10 flex flex-col"
        style={{ background: '#141929', width: 340, maxHeight: '80vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-white/8 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Bell size={13} style={{ color: '#f0b429' }} />
            <span className="text-[17px] font-semibold" style={{ color: '#e8eaf0' }}>Lembretes</span>
          </div>
          <div className="flex items-center gap-1.5">
            {/* Toggle */}
            <div className="flex rounded-lg overflow-hidden border border-white/10 text-[14px] font-semibold">
              {([false, true] as const).map((v, i) => (
                <button
                  key={String(v)}
                  onClick={() => setVerTodos(v)}
                  className="px-2 py-1 transition-colors"
                  style={{
                    background: verTodos === v ? 'rgba(240,180,41,0.15)' : 'transparent',
                    color: verTodos === v ? '#f0b429' : '#8b92a8',
                    borderRight: i === 0 ? '1px solid rgba(255,255,255,0.1)' : 'none',
                  }}
                >
                  {v ? 'Todos' : 'A partir de hoje'}
                </button>
              ))}
            </div>
            <button
              onClick={onNovo}
              className="w-5 h-5 flex items-center justify-center rounded transition-all hover:opacity-80"
              title="Novo lembrete"
              style={{ background: 'rgba(240,180,41,0.15)', border: '1px solid rgba(240,180,41,0.3)' }}
            >
              <Plus size={10} style={{ color: '#f0b429' }} />
            </button>
            <button
              onClick={onFechar}
              className="w-5 h-5 flex items-center justify-center rounded"
              style={{ color: '#8b92a8' }}
            >
              <X size={12} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 p-2 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <span className="text-[16px]" style={{ color: '#4a5168' }}>Carregando...</span>
            </div>
          ) : filtrados.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2">
              <Bell size={24} style={{ color: '#4a5168' }} />
              <span className="text-[16px]" style={{ color: '#4a5168' }}>
                {verTodos ? 'Nenhum lembrete cadastrado.' : 'Nenhum lembrete a partir de hoje.'}
              </span>
              {!verTodos && (
                <button
                  onClick={() => setVerTodos(true)}
                  className="text-[15px] underline"
                  style={{ color: '#f0b429' }}
                >
                  Ver todos
                </button>
              )}
            </div>
          ) : (
            Object.entries(porMes).map(([mes, lembs]) => (
              <div key={mes}>
                <div
                  className="text-[14px] font-semibold uppercase tracking-wider px-1 pb-1 mb-1"
                  style={{ color: '#4a5168', borderBottom: '1px solid rgba(255,255,255,0.05)' }}
                >
                  {labelMesAbr(mes)}
                </div>
                <div className="space-y-1">
                  {lembs.map(l => {
                    const passado   = l.data < hoje
                    const concluido = l.status === 'CONCLUIDO'
                    return (
                      <div
                        key={l.id}
                        className="flex items-center gap-1.5 py-1.5 px-2 rounded"
                        style={{
                          background: concluido
                            ? 'rgba(255,255,255,0.02)'
                            : passado
                            ? 'rgba(248,113,113,0.05)'
                            : 'rgba(240,180,41,0.06)',
                          border: `1px solid ${
                            concluido
                              ? 'rgba(255,255,255,0.05)'
                              : passado
                              ? 'rgba(248,113,113,0.1)'
                              : 'rgba(240,180,41,0.1)'
                          }`,
                          opacity: concluido ? 0.55 : 1,
                        }}
                      >
                        <span
                          className="text-[14px] font-mono flex-shrink-0 w-[32px]"
                          style={{ color: passado && !concluido ? '#f87171' : '#4a5168' }}
                        >
                          {new Date(`${l.data}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                        </span>
                        <Bell size={8} style={{ color: concluido ? '#4a5168' : '#f0b429', flexShrink: 0 }} />
                        <span
                          className="flex-1 text-[15px] truncate"
                          style={{
                            color: concluido ? '#4a5168' : '#e8eaf0',
                            textDecoration: concluido ? 'line-through' : 'none',
                          }}
                        >
                          {l.descricao}
                        </span>
                        <div className="flex items-center gap-0.5 flex-shrink-0">
                          <button
                            onClick={() => onToggle(l.id, l.status === 'CONCLUIDO' ? 'PENDENTE' : 'CONCLUIDO')}
                            className="w-4 h-4 flex items-center justify-center rounded"
                            title={l.status === 'CONCLUIDO' ? 'Marcar pendente' : 'Marcar concluído'}
                            style={{
                              background: concluido ? 'rgba(0,200,150,0.15)' : 'rgba(255,255,255,0.06)',
                              border: `1px solid ${concluido ? 'rgba(0,200,150,0.3)' : 'rgba(255,255,255,0.1)'}`,
                            }}
                          >
                            <Check size={8} style={{ color: concluido ? '#00c896' : '#4a5168' }} />
                          </button>
                          <button
                            onClick={() => onEditar(l)}
                            className="w-4 h-4 flex items-center justify-center rounded"
                            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}
                          >
                            <Pencil size={8} style={{ color: '#8b92a8' }} />
                          </button>
                          <button
                            onClick={() => onExcluir(l.id)}
                            className="w-4 h-4 flex items-center justify-center rounded"
                            style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.15)' }}
                          >
                            <Trash2 size={8} style={{ color: '#f87171' }} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

// -- Dashboard Page ----------------------------------------
export default function DashboardPage() {
  const navigate = useNavigate()
  const { dashboard: pgState, setDashboard: setPgState } = usePageState()
  const mes          = pgState.mes
  const contasFiltro = pgState.contasFiltro
  const filtCats     = pgState.filtCats
  const filtStatus   = pgState.filtStatus
  const modo         = pgState.modo
  const setMes          = useCallback((v: string)         => setPgState({ mes: v }), [setPgState])
  const setContasFiltro = (v: string[])       => setPgState({ contasFiltro: v })
  const setFiltCats     = (v: string[])       => setPgState({ filtCats: v })
  const setFiltStatus   = (v: string[])       => setPgState({ filtStatus: v })
  const setModo         = (v: 'hoje' | 'fim') => setPgState({ modo: v })
  const { oculto, toggle: toggleOculto } = useOcultarValores()

  // Barra de filtros (Conta/Categoria/Status) — recolhida por padrão,
  // deixando só o mês visível de cara (mesmo padrão do Extrato).
  const [filtrosExpandidos, setFiltrosExpandidos] = useState(false)
  const temFiltroAtivo = contasFiltro.length > 0 || filtCats.length > 0 || filtStatus.length > 0


  const [lancamentoEditando, setLancamentoEditando] = useState<Transacao | null>(null)
  const [editandoId,         setEditandoId]         = useState<string | null>(null)
  const [refreshing,         setRefreshing]         = useState(false)
  const [modalLembreteAberto,  setModalLembreteAberto]  = useState(false)
  const [lembreteEditando,     setLembreteEditando]     = useState<Lembrete | null>(null)
  const [dataInicialLembrete,  setDataInicialLembrete]  = useState<string | undefined>(undefined)
  const [painelTodosAberto,    setPainelTodosAberto]    = useState(false)
  const [notaPainelAberto,     setNotaPainelAberto]     = useState(false)
  const novoLancamentoRef = useRef<HTMLDivElement>(null)
  const emEspacoDeAgregado = useEmEspacoDeAgregado()

  const { lembretes, editar: editarLembrete, excluir: excluirLembrete } = useLembretes({ mes })
  const { lembretes: todosLembretes, loading: loadingTodos } = useLembretes({ enabled: painelTodosAberto })

  const handleRefresh = async () => {
    setRefreshing(true)
    await refetch()
    setTimeout(() => setRefreshing(false), 600)
  }

  const abrirEdicao = (tx: Transacao) => {
    setLancamentoEditando(tx)
  }

  const { contas, pendentes, proximas, doMesRaw, ultimaTxPorConta, resumo, despesasCat, receitasCat, historico, pagos, pendentesStatus, projecoes, loading, loadingHistorico, error, refetch, prefetchMesSeguinte, prefetchMesAnterior } = useDashboard(mes, contasFiltro, filtCats, filtStatus)
  const { mascote } = useMascotePreferido()

  // ── Baixa (Pagar) direto do quadro "Vencidos Não Confirmados" ──────────
  // Mesma regra do botão Pagar do Extrato: PENDENTE vira PAGO na hora;
  // PROJEÇÃO pede o valor real antes (preserva valor_projetado).
  const qc = useQueryClient()
  const uidCtx = useContextoUserId()
  const [feedback, setFeedback] = useState<string | null>(null)
  const [confirmandoProjecao, setConfirmandoProjecao] = useState<Transacao | null>(null)
  const toast = (msg: string) => { setFeedback(msg); setTimeout(() => setFeedback(null), 3000) }

  const baixar = async (tx: Transacao, extra: Record<string, unknown> = {}) => {
    const res = await apiMutate(`/transacoes/${tx.id}?escopo=SOMENTE_ESTE`, 'PUT', { status: 'PAGO', ...extra })
    if (!res.ok) { toast(res.erro ?? 'Erro ao pagar.'); return }
    await qc.invalidateQueries({ queryKey: qk.transacoesMesPref(uidCtx) })
    refetch()
    toast(extra.valor !== undefined ? 'Lançamento confirmado como pago!' : 'Pago!')
  }
  const pagarVencido = (tx: Transacao) => setConfirmandoProjecao(tx)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // ←/→ navegam meses. ↑/↓ ficam livres pra scroll natural da página.
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prefetchMesAnterior()
        setMes(proximoMes(mes, -1))
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        prefetchMesSeguinte()
        setMes(proximoMes(mes, 1))
      }
    }

    // Navegação por Swipe no Android
    let touchStartX = 0
    let touchStartY = 0
    function onTouchStart(e: TouchEvent) {
      touchStartX = e.touches[0].clientX
      touchStartY = e.touches[0].clientY
    }
    function onTouchEnd(e: TouchEvent) {
      const dx = e.changedTouches[0].clientX - touchStartX
      const dy = e.changedTouches[0].clientY - touchStartY
      // Movimento horizontal predominante e distância mínima (75px)
      if (Math.abs(dx) > Math.abs(dy) * 2 && Math.abs(dx) > 75) {
        if (dx > 0) {
          prefetchMesAnterior()
          setMes(proximoMes(mes, -1))
        } else {
          prefetchMesSeguinte()
          setMes(proximoMes(mes, 1))
        }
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
  }, [mes, setMes, prefetchMesAnterior, prefetchMesSeguinte])

  // Recarrega ao montar para pegar transações criadas em outra página (ex: LancamentosPage)
  useEffect(() => { refetch() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Debug (no-op em produção via lib/logger)
  useEffect(() => {
    log('🔍 Estado do Dashboard:', {
      contas: contas.length,
      pendentes: pendentes.length,
      proximas: proximas.length,
      resumo,
      despesasCat: despesasCat.length,
      receitasCat: receitasCat.length,
      historico: historico.length,
      loading,
      error,
    })
  }, [contas, pendentes, proximas, resumo, despesasCat, receitasCat, historico, loading, error])

  const totalPendentes = pendentes.reduce((s, t) => s + (t.tipo === 'DESPESA' ? -t.valor : t.valor), 0)

  // `proximas` vem de useDashboard incluindo o mês selecionado + o mês
  // seguinte (pendMes + pendProx). Por padrão o card "Próximas não pagas"
  // mostra só o mês corrente — o toggle "30 dias" expande para o próximo
  // mês. Para alinhar o BOTÃO/CONTEXTO da IA com o estado padrão do card,
  // filtramos aqui ao mês selecionado.
  const proximasNoMes = useMemo(
    () => proximas.filter(t => t.data.startsWith(mes)),
    [proximas, mes],
  )
  const totalProximas = proximasNoMes.reduce((s, t) => s + (t.tipo === 'DESPESA' ? -t.valor : t.valor), 0)

  // ── Registra snapshot dos dados pra IA poder analisar ─────────────
  useRegistrarContextoIA(useMemo(() => ({
    titulo:    `Orçamento · ${mesLabel(mes)}`,
    descricao: 'Snapshot dos números visíveis no painel principal',
    dados: {
      mes,
      filtros: {
        contas:     contasFiltro,
        categorias: filtCats,
        status:     filtStatus,
      },
      resumo: {
        receitas:   resumo?.total_entradas ?? 0,
        despesas:   resumo?.total_saidas   ?? 0,
        resultado: (resumo?.total_entradas ?? 0) - (resumo?.total_saidas ?? 0),
      },
      contas: contas.map(c => ({ nome: c.nome, tipo: c.tipo })),
      vencidos_nao_pagos: {
        total: totalPendentes,
        qtd:   pendentes.length,
      },
      proximos_vencimentos: {
        total: totalProximas,
        qtd:   proximasNoMes.length,
      },
      receitas_por_categoria: receitasCat.slice(0, 6).map(c => ({ cat: c.categoria_nome, total: c.total })),
      despesas_por_categoria: despesasCat.slice(0, 6).map(c => ({ cat: c.categoria_nome, total: c.total })),
      evolucao_6m: historico.slice(-6).map(h => ({
        mes:      h.mes,
        receitas: h.total_entradas,
        despesas: h.total_saidas,
        saldo:    h.saldo_mes ?? (h.total_entradas - h.total_saidas),
      })),
    },
  }), [mes, contasFiltro, filtCats, filtStatus, resumo, contas, totalPendentes, pendentes.length, totalProximas, proximasNoMes.length, receitasCat, despesasCat, historico]))

  // Saldo das contas no fim do mês anterior ao mês exibido — usado como
  // base para projeção dia-a-dia da detecção de saldo negativo.
  // RPC `fn_saldos_contas_ate_data(p_user_id, p_data)` retorna saldo PAGO por
  // conta na data informada (defesa em profundidade: ainda valida por user_id).
  const saldoBaseMes = useSaldoBaseMes(mes)

  // Alerta de saldo negativo — para TODOS os dias do mês exibido.
  // Considera contas correntes (CORRENTE + REMUNERACAO) ativas; aplica todas
  // as transações do mês dia a dia (qualquer status) sobre o saldo do fim do
  // mês anterior e marca em quais contas o saldo ficou negativo a cada dia.
  const diasNegativos = useMemo(() => {
    const vazio = new Map<string, { nome: string; saldo: number }[]>()
    const correntes = contas.filter(c =>
      ['CORRENTE', 'REMUNERACAO'].includes(c.tipo) && c.ativa
    )
    if (correntes.length === 0) return vazio
    // Aguarda o RPC retornar antes de avaliar — caso contrário todas as contas
    // partiriam de saldo 0 e qualquer despesa virara "negativo" momentaneamente.
    if (Object.keys(saldoBaseMes).length === 0) return vazio

    const contaIds = new Set(correntes.map(c => c.conta_id))
    const saldos: Record<string, number> = {}
    for (const c of correntes) {
      saldos[c.conta_id] = saldoBaseMes[c.conta_id] ?? 0
    }

    const txPorDia = new Map<string, Transacao[]>()
    for (const tx of doMesRaw) {
      if (!contaIds.has(tx.conta_id)) continue
      const arr = txPorDia.get(tx.data) ?? []
      arr.push(tx)
      txPorDia.set(tx.data, arr)
    }

    const datesOrdenadas = Array.from(txPorDia.keys()).sort()
    const resultado = new Map<string, { nome: string; saldo: number }[]>()
    for (const ds of datesOrdenadas) {
      // Registra quais contas tiveram movimento NESTE dia — só elas podem
      // gerar alerta hoje. Sem isso, uma conta que ficou negativa em dia
      // anterior e não voltou ao positivo marcaria todos os dias seguintes.
      const contasComMovimento = new Set<string>()
      for (const tx of txPorDia.get(ds) ?? []) {
        if (tx.tipo === 'RECEITA') saldos[tx.conta_id] += tx.valor
        else if (tx.tipo === 'DESPESA') saldos[tx.conta_id] -= tx.valor
        contasComMovimento.add(tx.conta_id)
      }
      const contasNegativas = correntes
        .filter(c => contasComMovimento.has(c.conta_id) && saldos[c.conta_id] < 0)
        .map(c => ({ nome: c.nome, saldo: saldos[c.conta_id] }))
      if (contasNegativas.length > 0) resultado.set(ds, contasNegativas)
    }
    log('[diasNegativos] mes=', mes, 'detalhes=',
      Array.from(resultado.entries()).map(([d, cs]) => `${d}: ${cs.map(c => `${c.nome}(${c.saldo.toFixed(2)})`).join(', ')}`))
    return resultado
  }, [contas, doMesRaw, saldoBaseMes, mes])

  // Dias com última parcela de recorrência do tipo PROJEÇÃO no mês exibido.
  const ultimasParcelas = useMemo(() => {
    const mapa = new Map<string, { descricao: string; valor: number; tipo: string }[]>()
    for (const tx of doMesRaw) {
      if (
        tx.tipo_recorrencia === 'PROJECAO' &&
        tx.nr_parcela !== null &&
        tx.total_parcelas !== null &&
        tx.nr_parcela === tx.total_parcelas
      ) {
        const lista = mapa.get(tx.data) ?? []
        lista.push({ descricao: tx.descricao, valor: tx.valor, tipo: tx.tipo })
        mapa.set(tx.data, lista)
      }
    }
    return mapa
  }, [doMesRaw])

  // Dias com Data COM de provento (última data com direito ao próximo
  // pagamento) no mês exibido — só proventos ainda em PROJEÇÃO (já pagos
  // não precisam mais de aviso). Mesma fonte do aviso de login
  // (useAvisosDataCom), aqui só filtrada pro mês do calendário em vez de
  // "próximos N dias".
  const { dividendos: dividendosDoMes } = useDividendos({})
  const datasComProventos = useMemo(() => {
    const mapa = new Map<string, { ticker: string; valorProjetado: number }[]>()
    for (const d of dividendosDoMes) {
      if (!d.data_com || !d.data_com.startsWith(mes)) continue
      if (d.transacoes?.status !== 'PROJECAO') continue
      const lista = mapa.get(d.data_com) ?? []
      lista.push({ ticker: d.inv_ativos?.ticker ?? '', valorProjetado: d.valor })
      mapa.set(d.data_com, lista)
    }
    return mapa
  }, [dividendosDoMes, mes])

  // Assembleias de FIIs da carteira (análise por IA, v8.0.0) no mês exibido; hora no fuso de Brasília.
  const { assembleias: assembleiasFii } = useAssembleiasFii()
  const assembleiasDoMes = useMemo(() => {
    const mapa = new Map<string, { ticker: string; hora: string; importante: boolean; prazo?: boolean }[]>()
    const incluir = (iso: string | null, a: typeof assembleiasFii[number], prazo: boolean) => {
      if (!iso) return
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return
      const dia = d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })   // YYYY-MM-DD
      if (!dia.startsWith(mes)) return
      const hora = d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
      const lista = mapa.get(dia) ?? []
      lista.push({ ticker: a.inv_ativos?.ticker ?? '', hora, importante: a.relevancia === 'IMPORTANTE', prazo })
      mapa.set(dia, lista)
    }
    for (const a of assembleiasFii) {
      incluir(a.data_evento, a, false)
      incluir(a.prazo_voto_em, a, true)   // prazo do voto à distância (pode cair em outro dia)
    }
    return mapa
  }, [assembleiasFii, mes])

  return (
    <div className="p-5">
      <h1 className="text-[21px] font-bold text-gray-800 dark:text-gray-100 text-center sm:text-left mb-3">Orçamento</h1>

      {/* Barra fixa — mês e "+ Novo lançamento" ficam sempre visíveis ao rolar a tela
          (`sticky top-0`, relativo ao <main> que rola em AppLayout). Fundo opaco via
          --bg-page (mesmo token do app-shell) pra não deixar o conteúdo por baixo
          transparecendo; -mx-5/px-5 estica o fundo até a borda do container com p-5.
          Centralizados como uma unidade só (mês + botão juntos) — antes o botão vinha
          numa linha separada empurrado por um spacer flex-1, que só funcionava alinhado
          à direita no desktop; no mobile (linhas quebradas) ficava desalinhado do resto,
          que é centralizado. */}
      <div className="sticky top-0 z-20 -mx-5 px-5 py-2 mb-3 flex flex-wrap items-center justify-center sm:justify-start gap-3 border-b border-gray-200 dark:border-gray-700"
        style={{ background: 'var(--bg-page)' }}>
        <div data-tutorial="dashboard-mes" className="flex-shrink-0">
          <MonthPicker
            value={mes}
            onChange={setMes}
            onHoverPrev={prefetchMesAnterior}
            onHoverNext={prefetchMesSeguinte}
          />
        </div>

        <div ref={novoLancamentoRef} data-tutorial="dashboard-novo-lancamento" className="flex-shrink-0">
          <BotaoNovoLancamento
            onSelect={tipo => navigate('/lancamentos', { state: { novoLancamento: true, tipoInicial: tipo } })}
            onLembrete={() => { setLembreteEditando(null); setDataInicialLembrete(undefined); setModalLembreteAberto(true) }}
            onNota={emEspacoDeAgregado ? undefined : () => setNotaPainelAberto(true)}
          />
        </div>
      </div>

      <NotasRapidasFlutuante
        aberto={notaPainelAberto}
        ancoraRef={novoLancamentoRef}
        onFechar={() => setNotaPainelAberto(false)}
      />

      {/* Filtros, atualizar e ocultar — rolam com o resto do conteúdo (não fixos) */}
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-3">
        {/* Recolhida por padrão no Android — o mês continua sempre visível */}
        <button
          data-tutorial="dashboard-filtros"
          onClick={() => setFiltrosExpandidos(v => !v)}
          aria-expanded={filtrosExpandidos}
          className={
            'flex items-center gap-1.5 px-3 h-9 rounded-lg border text-[16px] font-medium transition-colors flex-shrink-0 ' +
            (temFiltroAtivo
              ? 'border-blue-400/60 text-blue-600 bg-blue-50 dark:border-blue-400/40 dark:text-blue-400 dark:bg-blue-400/10'
              : 'border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800')
          }
        >
          <Filter size={14} />
          Filtros
          {temFiltroAtivo && !filtrosExpandidos && (
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0 bg-blue-500" />
          )}
          {filtrosExpandidos ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>

        {/* Botao atualizar */}
        <button
          onClick={handleRefresh}
          title="Atualizar dados"
          disabled={refreshing || loading}
          className="flex items-center justify-center gap-1.5 text-[16px] text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 h-9 rounded-lg hover:border-gray-300 dark:hover:border-gray-600 transition-colors disabled:opacity-50 flex-shrink-0"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''}/>
        </button>

        <div data-tutorial="dashboard-ocultar" className="flex-shrink-0">
          <BotaoOcultar oculto={oculto} onToggle={toggleOculto} />
        </div>
      </div>

      {/* Campos de filtro — só aparecem quando expandido, numa linha própria abaixo da topbar */}
      {filtrosExpandidos && (
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 mb-3">
          <FiltrosLancamentos
            pagina="dashboard"
            filtContas={contasFiltro} filtCats={filtCats} filtStatus={filtStatus}
            setFiltContas={setContasFiltro} setFiltCats={setFiltCats} setFiltStatus={setFiltStatus}
            classNameContas="w-full sm:w-40"
            classNameCats="w-full sm:w-44"
            classNameStatus="w-full sm:w-36"
          />
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <LoadingMascote texto="Carregando dados…" size={150} />
        </div>
      ) : (
        <div className="space-y-3">
          {/* Dica do mascote preferido — texto e pose variam com o mascote
              escolhido E o resultado do mês. Cada personagem fala na voz
              própria (ver lib/conteudoMascotes.ts). */}
          {(() => {
            const fala = falaResultadoMes({
              receitas: resumo?.total_entradas ?? 0,
              despesas: resumo?.total_saidas   ?? 0,
              vencidos: Math.abs(totalPendentes),
              mascote,
            })
            return <MascoteDica nome={mascote} pose={fala.pose} texto={fala.texto} />
          })()}

          {/* Linha 1: calendário + resultados + saldo. Lado a lado a partir de
              `lg` (1024px) — breakpoint mais baixo que o resto da página
              (`xl`/1280px) porque este é o primeiro quadro da tela e o
              calendário sozinho não precisa da largura toda num notebook. */}
          <div className="flex flex-col lg:flex-row gap-3 items-stretch">
            <div data-tutorial="dashboard-calendario" className="w-full lg:w-auto min-w-0 flex justify-center">
              <CalendarioDashboard
                mes={mes}
                lembretes={lembretes}
                contas={contas}
                diasNegativos={diasNegativos}
                ultimasParcelas={ultimasParcelas}
                datasComProventos={datasComProventos}
                assembleiasFii={assembleiasDoMes}
                onAbrirAssembleia={() => navigate('/investimentos/relatorios?aba=assembleias')}
                onEditar={l => { setLembreteEditando(l); setModalLembreteAberto(true) }}
                onExcluir={id => excluirLembrete(id)}
                onToggle={(id, novoStatus) => editarLembrete(id, { status: novoStatus })}
                onNovoNoDia={data => { setLembreteEditando(null); setDataInicialLembrete(data); setModalLembreteAberto(true) }}
                onAbrirTodosLembretes={() => setPainelTodosAberto(true)}
              />
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-3">
              <div data-tutorial="dashboard-resultados"><CardResultados resumo={resumo}/></div>
              <div data-tutorial="dashboard-saldo"><CardSaldo contas={contas} oculto={oculto} mes={mes} historico={historico} modo={modo} setModo={setModo}/></div>
            </div>
          </div>

          {/* Linha 2: alertas + últimas alterações.
              O card do meio (Próximas) tem título mais longo + toggle "Este mês / 30 dias",
              então ganha um pouco mais de largura que os dois laterais. */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1.25fr_1fr] gap-3">
            <div data-tutorial="dashboard-vencidos">
              <CardAlertas
                titulo="Vencidos Não Confirmados"
                cor="#ff6b4a"
                total={totalPendentes}
                itens={pendentes}
                contas={contas}
                onVerTodos={() => navigate('/lancamentos', { state: { filtroStatus: ['PENDENTE', 'PROJECAO'], mes, limparOutrosFiltros: true } })}
                onEditar={abrirEdicao}
                onPagar={pagarVencido}
              />
            </div>
            <div data-tutorial="dashboard-proximas">
              <CardAlertas
                titulo="Próximas Não Confirmadas"
                cor="#f0b429"
                total={totalProximas}
                itens={proximas}
                contas={contas}
                onVerTodos={() => navigate('/lancamentos', { state: { filtroStatus: ['PENDENTE', 'PROJECAO'], mes, limparOutrosFiltros: true } })}
                onEditar={abrirEdicao}
                filtravel
                mes={mes}
              />
            </div>
            <div data-tutorial="dashboard-alteracoes">
              <CardUltimasAlteracoes contas={contas} onEditar={id => setEditandoId(id)} />
            </div>
          </div>

          {/* Linha 3: grafico de barras */}
          <div data-tutorial="dashboard-evolucao">
            <GraficoBarras
                historico={historico}
                oculto={oculto}
                pagos={pagos}
                pendentes={pendentesStatus}
                projecoes={projecoes}
                loading={loadingHistorico}
                onMesClick={setMes}
              />
          </div>

          {/* Linha 4: donuts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3" data-tutorial="dashboard-donuts">
            <GraficoDonut
              titulo="Receitas por categoria"
              subtitulo={mesLabel(mes)}
              total={receitasCat.reduce((s, d) => s + d.total, 0)}
              dados={receitasCat}
              corCentro="#00c896"
            />
            <GraficoDonut
              titulo="Despesas por categoria"
              subtitulo={mesLabel(mes)}
              total={despesasCat.reduce((s, d) => s + d.total, 0)}
              dados={despesasCat}
              corCentro="#ff6b4a"
            />
          </div>

          {/* Linha 5: contas */}
          <div data-tutorial="dashboard-contas">
            <CardContas contas={contas} oculto={oculto} mes={mes} historico={historico} modo={modo} setModo={setModo} saldoBaseMes={saldoBaseMes} doMesRaw={doMesRaw} ultimaTxPorConta={ultimaTxPorConta}/>
          </div>
        </div>
      )}
      {/* Drawer de edicao de lancamento */}
      <Toast msg={feedback} />
      {confirmandoProjecao && (
        <ModalConfirmarProjecao
          lancamento={confirmandoProjecao}
          contaNome={contas.find(c => c.conta_id === confirmandoProjecao.conta_id)?.nome}
          onCancelar={() => setConfirmandoProjecao(null)}
          onConfirmar={valorReal => {
            const tx = confirmandoProjecao
            if (isNaN(valorReal) || valorReal <= 0) { toast('Valor inválido.'); return }
            setConfirmandoProjecao(null)
            void baixar(tx, tx.status === 'PROJECAO'
              ? { valor: valorReal, valor_projetado: tx.valor }
              : { valor: valorReal })
          }}
        />
      )}
      {lancamentoEditando && (
        <DrawerLancamento
          lancamento={lancamentoEditando}
          todasParcelas={[...(pendentes || []), ...(proximas || [])] as Transacao[] as unknown as Lancamento[]}
          onFechar={() => setLancamentoEditando(null)}
          onSalvo={() => { setLancamentoEditando(null); refetch() }}
          onExcluido={() => { setLancamentoEditando(null); refetch() }}
        />
      )}
      {editandoId && !lancamentoEditando && (
        <DrawerLancamento
          lancamentoId={editandoId}
          onFechar={() => setEditandoId(null)}
          onSalvo={() => { setEditandoId(null); refetch() }}
          onExcluido={() => { setEditandoId(null); refetch() }}
        />
      )}
      <ModalLembrete
        aberto={modalLembreteAberto}
        onFechar={() => { setModalLembreteAberto(false); setLembreteEditando(null) }}
        lembrete={lembreteEditando}
        dataInicial={dataInicialLembrete}
        onSalvo={() => { setModalLembreteAberto(false); setLembreteEditando(null) }}
      />
      {painelTodosAberto && (
        <PainelTodosLembretes
          lembretes={todosLembretes}
          loading={loadingTodos}
          onFechar={() => setPainelTodosAberto(false)}
          onEditar={l => {
            setPainelTodosAberto(false)
            setLembreteEditando(l)
            setModalLembreteAberto(true)
          }}
          onExcluir={id => excluirLembrete(id)}
          onToggle={(id, novoStatus) => editarLembrete(id, { status: novoStatus })}
          onNovo={() => {
            setPainelTodosAberto(false)
            setLembreteEditando(null)
            setDataInicialLembrete(undefined)
            setModalLembreteAberto(true)
          }}
        />
      )}

      {/* Tutorial guiado — dispara na 1ª visita e fica disponível pelo botão ❓ */}
      <TutorialTour pageKey="dashboard-v1" passos={TUTORIAL_DASHBOARD} />
    </div>
  )
}
