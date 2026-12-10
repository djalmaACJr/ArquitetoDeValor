// Previsão de caixa: saldo projetado dia a dia com os lançamentos já registrados.
import TutorialTour from '../components/ui/TutorialTour'
import { TUTORIAL_PREVISAO } from '../lib/tutoriaisPaginas'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useQueries } from '@tanstack/react-query'
import { Line } from 'react-chartjs-2'
import {
  Chart as ChartJS, CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Filler,
} from 'chart.js'
import { fetchTransacoesMes, TRANSACOES_MES_STALE } from '../hooks/useLancamentos'
import { useContas } from '../hooks/useContas'
import { useSaldoBaseMesEstado } from '../hooks/useSaldoBaseMes'
import { useContextoUserId } from '../hooks/useEspacoAtivo'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { qk } from '../lib/queryKeys'
import { TIPOS_CONTA, type TipoConta } from '../lib/constants'
import { preverCaixa } from '../lib/previsaoCaixa'
import { formatBRL, formatData, hojeLocal, mesAtual, mesLabel, proximoMes, ultimoDiaMes } from '../lib/utils'
import { Segmented } from '../components/ui/shared'
import LoadingMascote from '../components/ui/LoadingMascote'

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Tooltip, Filler)

const MUTED = '#8b92a8'
const VERDE = '#00c896'
const VERMELHO = '#ff5c7a'
// Cartão e investimento ficam de fora por padrão: não são dinheiro disponível.
const TIPOS_DE_CAIXA = new Set(['CORRENTE', 'REMUNERACAO', 'CARTEIRA', 'OUTROS'])

const ROTULO_TIPO: Record<TipoConta, string> = {
  CORRENTE: 'Corrente', REMUNERACAO: 'Remunerada', CARTAO: 'Cartão',
  INVESTIMENTO: 'Investimento', CARTEIRA: 'Carteira', OUTROS: 'Outros',
}

// Contas marcadas ficam salvas neste aparelho, separadas por usuário/espaço
// (por isso não entram na limpeza de logout).
const chaveContas = (uid: string) => `arqvalor:previsao-contas:${uid}`
function lerContas(uid: string): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(chaveContas(uid)) ?? 'null')
    return Array.isArray(v) ? v : null
  } catch { return null }
}

// Componente à parte para registrar o contexto do chat só com valores simples.
function ContextoPrevisao({ meses, hoje, final, menor, dataMenor, negativo }: {
  meses: string; hoje: number; final: number; menor: number; dataMenor: string; negativo: string | null
}) {
  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Relatórios · Previsão de caixa',
    descricao: 'Saldo projetado com os lançamentos registrados',
    dados: { meses, saldo_hoje: hoje, saldo_final: final, menor_saldo: menor, data_menor: dataMenor, primeiro_dia_negativo: negativo },
  }), [meses, hoje, final, menor, dataMenor, negativo]))
  return null
}

export default function PrevisaoCaixaPage() {
  const uid = useContextoUserId()
  const { contas, loading: carregandoContas } = useContas()
  const [meses, setMeses] = useState('3')
  const [marcadas, setMarcadas] = useState<Record<string, string[]>>({})
  // Tipos de conta abertos (começam todos recolhidos).
  const [abertos, setAbertos] = useState<TipoConta[]>([])
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(null)
  // Dia clicado no gráfico; `vez` faz um novo clique no mesmo dia rolar de novo.
  const [foco, setFoco] = useState<{ data: string; vez: number } | null>(null)

  const ativas = useMemo(() => contas.filter((c) => c.ativa !== false), [contas])
  const escolhidas = uid ? marcadas[uid] ?? lerContas(uid) : null
  const ids = escolhidas
    ? escolhidas.filter((id) => ativas.some((c) => c.conta_id === id))
    : ativas.filter((c) => TIPOS_DE_CAIXA.has(c.tipo)).map((c) => c.conta_id)

  const mes = mesAtual()
  const hoje = hojeLocal()
  const fim = ultimoDiaMes(proximoMes(mes, Number(meses)))
  const listaMeses = Array.from({ length: Number(meses) + 1 }, (_, i) => proximoMes(mes, i))
  const consultas = useQueries({
    queries: listaMeses.map((m) => ({
      queryKey: qk.transacoesMes(uid, m),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchTransacoesMes(m, signal),
      staleTime: TRANSACOES_MES_STALE,
      enabled: !!uid,
    })),
  })
  const { saldo: saldoBase, pronto: saldoPronto, falhou: saldoFalhou } = useSaldoBaseMesEstado(mes)

  const carregando = carregandoContas || consultas.some((q) => q.isLoading)
    || !saldoPronto
  const falhou = saldoFalhou || consultas.some((q) => q.isError)

  const previsao = carregando || falhou ? null : preverCaixa({
    saldoBase, contaIds: ids, hoje, fim,
    lancamentos: consultas.flatMap((q) => q.data ?? []),
  })

  const alternar = (id: string) => {
    if (!uid) return
    const novas = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    localStorage.setItem(chaveContas(uid), JSON.stringify(novas))
    setMarcadas((m) => ({ ...m, [uid]: novas }))
  }

  // Lista paginada por mês, dentro do horizonte escolhido.
  const mesLista = mesEscolhido && listaMeses.includes(mesEscolhido) ? mesEscolhido : mes
  const pagina = listaMeses.indexOf(mesLista)
  const doMes = previsao?.dias.filter((d) => d.itens.length > 0 && d.data.startsWith(mesLista)) ?? []
  const focoNaLista = foco && foco.data.startsWith(mesLista) ? foco.data : null

  const irParaDia = (data: string) => {
    setMesEscolhido(data.slice(0, 7))
    setFoco((f) => ({ data, vez: (f?.vez ?? 0) + 1 }))
  }
  const mudarMes = (delta: number) => { setMesEscolhido(listaMeses[pagina + delta]); setFoco(null) }

  useEffect(() => {
    if (!foco) return
    const alvo = document.getElementById(`dia-${foco.data}`) ?? document.getElementById('previsao-lista')
    alvo?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    alvo?.focus({ preventScroll: true })
  }, [foco])

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[20px] font-bold text-white">Previsão de caixa</h1>
          <p className="text-[13px]" style={{ color: MUTED }}>
            Quanto você terá em conta nos próximos meses, pelos lançamentos já registrados.
          </p>
        </div>
        <div data-tutorial="previsao-horizonte">
          <Segmented barra value={meses} onChange={setMeses} opcoes={[
            { value: '1', label: '1 mês' }, { value: '3', label: '3 meses' },
            { value: '6', label: '6 meses' }, { value: '12', label: '12 meses' },
          ]} />
        </div>
      </div>

      {/* Contas recolhidas por tipo: o clique no tipo as revela da esquerda para a direita. */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 items-start" data-tutorial="previsao-contas">
        {TIPOS_CONTA.map((tipo) => {
          const doTipo = ativas.filter((c) => c.tipo === tipo)
          if (doTipo.length === 0) return null
          const aberto = abertos.includes(tipo)
          const marcadasDoTipo = doTipo.filter((c) => ids.includes(c.conta_id)).length
          return (
            <div key={tipo} className="min-w-0">
              <button type="button" aria-expanded={aberto} aria-controls={`previsao-contas-${tipo}`}
                onClick={() => setAbertos((a) => aberto ? a.filter((x) => x !== tipo) : [...a, tipo])}
                className="w-full flex items-center justify-between gap-1 px-3 py-1.5 rounded-lg text-[13px] border border-white/10 text-white/85 hover:bg-white/5">
                <span className="flex items-center gap-1">
                  <ChevronRight size={14} className={`transition-transform duration-300 ${aberto ? 'rotate-90' : ''}`} />
                  {ROTULO_TIPO[tipo]}
                </span>
                <span style={{ color: marcadasDoTipo > 0 ? VERDE : MUTED }}>{marcadasDoTipo}/{doTipo.length}</span>
              </button>
              <div id={`previsao-contas-${tipo}`} role="group" aria-label={ROTULO_TIPO[tipo]}
                className={`grid transition-all duration-500 ease-out motion-reduce:transition-none ${
                  aberto ? 'visible grid-rows-[1fr] opacity-100 translate-x-0' : 'invisible grid-rows-[0fr] opacity-0 -translate-x-8'
                }`}
                style={{ clipPath: aberto ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)' }}>
                <div className="overflow-hidden min-h-0">
                  <div className="flex flex-col gap-1.5 pt-1.5">
                  {doTipo.map((c) => {
                    const ligada = ids.includes(c.conta_id)
                    return (
                      <button key={c.conta_id} type="button" aria-pressed={ligada} onClick={() => alternar(c.conta_id)}
                        className={`w-full px-3 py-1.5 rounded-lg text-[13px] text-left truncate border transition-colors ${
                          ligada ? 'border-av-green/40 bg-av-green/15 text-av-green' : 'border-white/10 text-white/50 hover:text-white/80'
                        }`}>
                        {c.nome}
                      </button>
                    )
                  })}
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {falhou && <p className="text-[13px]" style={{ color: VERMELHO }}>Não foi possível carregar os lançamentos.</p>}
      {carregando && <LoadingMascote />}

      {previsao && (
        <>
          <ContextoPrevisao meses={meses} hoje={previsao.saldoHoje} final={previsao.saldoFinal}
            menor={previsao.menor.saldo} dataMenor={previsao.menor.data} negativo={previsao.primeiroNegativo?.data ?? null} />
          {previsao.primeiroNegativo && (
            <div className="rounded-xl border px-4 py-3 text-[13px]" data-testid="alerta-negativo"
              style={{ borderColor: `${VERMELHO}55`, background: `${VERMELHO}14`, color: '#e8eaf0' }}>
              O saldo fica negativo em <b>{formatData(previsao.primeiroNegativo.data)}</b> ({formatBRL(previsao.primeiroNegativo.saldo)}).
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3" data-tutorial="previsao-resumo">
            {([
              ['Saldo hoje', previsao.saldoHoje, ''],
              [`Saldo em ${formatData(fim)}`, previsao.saldoFinal, ''],
              ['Menor saldo no período', previsao.menor.saldo, formatData(previsao.menor.data)],
            ] as const).map(([rotulo, valor, sub]) => (
              <div key={rotulo} className="bg-[#1a1f2e] border border-white/10 rounded-xl px-4 py-3">
                <p className="text-[12px] uppercase tracking-wider" style={{ color: MUTED }}>{rotulo}</p>
                <p className="text-[20px] font-bold" style={{ color: valor < 0 ? VERMELHO : '#e8eaf0' }}>{formatBRL(valor)}</p>
                {sub && <p className="text-[12px]" style={{ color: MUTED }}>{sub}</p>}
              </div>
            ))}
          </div>

          <div className="bg-[#1a1f2e] border border-white/10 rounded-xl p-4 h-72" data-tutorial="previsao-grafico">
            <Line
              data={{
                labels: previsao.dias.map((d) => formatData(d.data).slice(0, 5)),
                datasets: [{
                  data: previsao.dias.map((d) => d.saldo), borderColor: VERDE, borderWidth: 2, pointRadius: 0,
                  stepped: true, fill: { target: 'origin', above: 'rgba(0,200,150,0.08)', below: 'rgba(255,92,122,0.18)' },
                }],
              }}
              options={{
                responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
                onClick: (_, elementos) => {
                  const dia = elementos[0] && previsao.dias[elementos[0].index]
                  if (dia) irParaDia(dia.data)
                },
                onHover: (e, elementos) => {
                  const alvo = e.native?.target as HTMLElement | null
                  if (alvo) alvo.style.cursor = elementos.length ? 'pointer' : 'default'
                },
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => formatBRL(Number(c.raw)) } } },
                scales: {
                  x: { grid: { display: false }, ticks: { color: MUTED, maxTicksLimit: 12 } },
                  y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: MUTED, callback: (v) => formatBRL(Number(v)) } },
                },
              }}
            />
          </div>

          <section id="previsao-lista" tabIndex={-1} className="bg-[#1a1f2e] border border-white/10 rounded-xl p-4 outline-none" data-tutorial="previsao-lista">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <h2 className="text-[14px] font-semibold text-white/80">Próximos dias com movimento</h2>
              <div className="flex items-center gap-2 text-[13px] text-white/85">
                <button type="button" aria-label="Mês anterior" disabled={pagina <= 0} onClick={() => mudarMes(-1)}
                  className="p-1.5 rounded-lg border border-white/10 hover:bg-white/5 disabled:opacity-30">
                  <ChevronLeft size={14} />
                </button>
                <span className="min-w-[72px] text-center">{mesLabel(mesLista)}</span>
                <button type="button" aria-label="Próximo mês" disabled={pagina >= listaMeses.length - 1} onClick={() => mudarMes(1)}
                  className="p-1.5 rounded-lg border border-white/10 hover:bg-white/5 disabled:opacity-30">
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
            {focoNaLista && !doMes.some((d) => d.data === focoNaLista) && (
              <p className="text-[13px] mb-1" style={{ color: MUTED }}>Sem lançamentos em {formatData(focoNaLista)}.</p>
            )}
            {doMes.length === 0 && <p className="text-[13px]" style={{ color: MUTED }}>Nenhum lançamento neste mês.</p>}
            <ul className="divide-y divide-white/5">
              {doMes.map((d) => (
                <li key={d.data} id={`dia-${d.data}`} tabIndex={-1}
                  className={`py-2 px-2 rounded-lg flex items-start justify-between gap-3 text-[13px] outline-none ${
                    d.data === focoNaLista ? 'bg-av-green/15 ring-1 ring-av-green/40' : ''}`}>
                  <div className="min-w-0">
                    <p className="text-white/85">{formatData(d.data)}</p>
                    <p className="truncate" style={{ color: MUTED }}>{d.itens.map((i) => i.descricao).join(' · ')}</p>
                  </div>
                  <div className="text-right whitespace-nowrap">
                    {d.entradas > 0 && <p style={{ color: VERDE }}>+{formatBRL(d.entradas)}</p>}
                    {d.saidas > 0 && <p style={{ color: VERMELHO }}>−{formatBRL(d.saidas)}</p>}
                    <p style={{ color: d.saldo < 0 ? VERMELHO : MUTED }}>saldo {formatBRL(d.saldo)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <p className="text-[12px]" style={{ color: MUTED }}>
            Entram todos os lançamentos, pagos ou não. A fatura do cartão só aparece se o pagamento estiver lançado.
          </p>
        </>
      )}
      <TutorialTour pageKey="previsao-v1" passos={TUTORIAL_PREVISAO} />
    </div>
  )
}
