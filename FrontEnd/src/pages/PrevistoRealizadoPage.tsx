// Previsto × realizado: quanto foi projetado e quanto foi pago, com a diferença.
import TutorialTour from '../components/ui/TutorialTour'
import { TUTORIAL_PREVISTO } from '../lib/tutoriaisPaginas'
import { Fragment, useMemo, useState } from 'react'
import { ChevronRight, Download } from 'lucide-react'
import { useQueries } from '@tanstack/react-query'
import { fetchTransacoesMes, TRANSACOES_MES_STALE } from '../hooks/useLancamentos'
import { useContextoUserId } from '../hooks/useEspacoAtivo'
import { useRegistrarContextoIA } from '../context/ContextoIAContext'
import { qk } from '../lib/queryKeys'
import { compararPrevistoRealizado, type ItemPR, type SecaoPR } from '../lib/previstoRealizado'
import { formatBRL, formatData, mesAtual, mesLabel, proximoMes } from '../lib/utils'
import { MonthPicker } from '../components/ui/MonthPicker'
import { Segmented } from '../components/ui/shared'
import LoadingMascote from '../components/ui/LoadingMascote'

const MUTED = '#8b92a8'
const VERDE = '#00c896'
const VERMELHO = '#ff5c7a'
const CHAVE_TOLERANCIA = 'arqvalor:previsto-tolerancia'
const TOLERANCIAS = [0, 1, 5, 10, 50]

// Itens de uma categoria agrupados por mês (já vêm em ordem de data).
function porMes(itens: ItemPR[]): [string, ItemPR[]][] {
  const grupos = new Map<string, ItemPR[]>()
  for (const i of itens) {
    const mes = i.data.slice(0, 7)
    grupos.set(mes, [...(grupos.get(mes) ?? []), i])
  }
  return [...grupos]
}

function Tabela({ titulo, secao, maiorEhBom, tolerancia }: {
  titulo: string; secao: SecaoPR; maiorEhBom: boolean; tolerancia: number
}) {
  const diferenca = (v: number) => {
    // Margem de 0,001: centavos não podem furar a tolerância.
    if (Math.abs(v) <= tolerancia + 0.001) return <span style={{ color: MUTED }}>ok</span>
    return <span style={{ color: (v > 0) === maiorEhBom ? VERDE : VERMELHO }}>{v > 0 ? '+' : '−'}{formatBRL(Math.abs(v))}</span>
  }
  const { total } = secao
  // Despesa se paga; receita se recebe.
  const verbo = maiorEhBom ? { coluna: 'Recebido', feito: 'recebido' } : { coluna: 'Pago', feito: 'pago' }
  // Itens abertos (só fazem sentido quando a linha é uma categoria).
  const [abertos, setAbertos] = useState<string[]>([])
  const alternar = (chave: string) =>
    setAbertos((a) => (a.includes(chave) ? a.filter((x) => x !== chave) : [...a, chave]))
  const td = 'py-2 px-1 sm:px-2 text-right whitespace-nowrap'
  // Zebrado por mês: os lançamentos de um mês sim, outro não, ganham fundo mais claro.
  const mesesDaLista = [...new Set(secao.linhas.flatMap((l) => l.itens.map((i) => i.data.slice(0, 7))))].sort()
  const fundoDoMes = (data: string | null) =>
    data && mesesDaLista.indexOf(data.slice(0, 7)) % 2 === 1 ? { background: 'rgba(255,255,255,0.06)' } : undefined

  // Data e descrição na mesma linha. No celular essa linha ocupa a largura toda
  // e os valores vêm logo abaixo; em telas maiores fica na coluna Item.
  const rotulo = (data: string, descricao: string) => (
    <p className="flex items-baseline gap-2 min-w-0">
      <span className="shrink-0" style={{ color: MUTED }}>{formatData(data)}</span>
      <span className="truncate" title={descricao}>{descricao}</span>
    </p>
  )
  const linhaNoCelular = (data: string, descricao: string) => (
    <tr className="sm:hidden border-t border-white/5" style={fundoDoMes(data)}>
      <td colSpan={4} className="pt-2 px-1 max-w-0">{rotulo(data, descricao)}</td>
    </tr>
  )

  const lancamentoDaCategoria = (i: ItemPR) => (
    <Fragment key={i.id}>
      {linhaNoCelular(i.data, i.descricao)}
      <tr className="text-[12px] text-white/70" style={fundoDoMes(i.data)}>
        <td className="py-1.5 pl-5 sm:pl-12 pr-1 max-w-[96px] sm:max-w-[260px]">
          <div className="hidden sm:block">{rotulo(i.data, i.descricao)}</div>
        </td>
        <td className={td}>{formatBRL(i.projetado)}</td>
        {i.pago !== null
          ? <><td className={td}>{formatBRL(i.pago)}</td><td className={td}>{diferenca(i.pago - i.projetado)}</td></>
          : <td className={td} colSpan={2} style={{ color: MUTED }}>ainda não {verbo.feito}</td>}
      </tr>
    </Fragment>
  )

  // Dentro da categoria: um total por mês, que abre os lançamentos dele.
  const linhaDoMes = (categoria: string, mes: string, itens: ItemPR[]) => {
    const chave = `${categoria}|${mes}`
    const aberto = abertos.includes(chave)
    const pagos = itens.filter((i) => i.pago !== null)
    const projetado = pagos.reduce((s, i) => s + i.projetado, 0)
    const pago = pagos.reduce((s, i) => s + (i.pago ?? 0), 0)
    const emAberto = itens.filter((i) => i.pago === null).reduce((s, i) => s + i.projetado, 0)
    return (
      <Fragment key={chave}>
        <tr onClick={() => alternar(chave)} className="cursor-pointer text-white/85 hover:bg-white/5" style={fundoDoMes(mes)}>
          <td className="py-2 pl-3 sm:pl-7 pr-1 max-w-[96px] sm:max-w-[260px]">
            <button type="button" aria-expanded={aberto} className="flex items-center gap-1">
              <ChevronRight size={13} className={`shrink-0 transition-transform ${aberto ? 'rotate-90' : ''}`} />
              {mesLabel(mes)}
            </button>
            {emAberto > 0 && <p className="text-[12px]" style={{ color: MUTED }}>em aberto: {formatBRL(emAberto)}</p>}
          </td>
          {pagos.length > 0
            ? <><td className={td}>{formatBRL(projetado)}</td><td className={td}>{formatBRL(pago)}</td><td className={td}>{diferenca(pago - projetado)}</td></>
            : <td className={td} colSpan={3} style={{ color: MUTED }}>ainda não {verbo.feito}</td>}
        </tr>
        {aberto && itens.map(lancamentoDaCategoria)}
      </Fragment>
    )
  }

  const linhaDaTabela = (l: SecaoPR['linhas'][number]) => {
    const expansivel = l.data === null
    const aberto = expansivel && abertos.includes(l.chave)
    return (
      <Fragment key={l.chave}>
        {l.data && linhaNoCelular(l.data, l.titulo)}
        <tr onClick={expansivel ? () => alternar(l.chave) : undefined}
          className={expansivel ? 'cursor-pointer hover:bg-white/5' : ''} style={fundoDoMes(l.data)}>
          <td className="py-2 px-1 sm:px-2 max-w-[96px] sm:max-w-[260px]">
            {expansivel
              ? <button type="button" aria-expanded={aberto} className="flex items-center gap-1 max-w-full text-left">
                  <ChevronRight size={13} className={`shrink-0 transition-transform ${aberto ? 'rotate-90' : ''}`} />
                  <span className="truncate" title={l.titulo}>{l.titulo}</span>
                </button>
              : <div className="hidden sm:block">{rotulo(l.data!, l.titulo)}</div>}
            {l.emAberto > 0 && <p className="text-[12px]" style={{ color: MUTED }}>em aberto: {formatBRL(l.emAberto)}</p>}
          </td>
          {l.pago > 0
            ? <><td className={td}>{formatBRL(l.projetado)}</td><td className={td}>{formatBRL(l.pago)}</td><td className={td}>{diferenca(l.diferenca)}</td></>
            : <td className={td} colSpan={3} style={{ color: MUTED }}>ainda não {verbo.feito}</td>}
        </tr>
        {aberto && porMes(l.itens).map(([mesDoItem, itens]) => linhaDoMes(l.chave, mesDoItem, itens))}
      </Fragment>
    )
  }

  return (
    <section className="bg-[#1a1f2e] border border-white/10 rounded-xl p-2 sm:p-4">
      <h2 className="text-[14px] font-semibold text-white/80 mb-2">{titulo}</h2>
      {secao.linhas.length === 0
        ? <p className="text-[13px]" style={{ color: MUTED }}>Nenhum lançamento projetado no período.</p>
        : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] sm:text-[13px] text-white/85">
              <thead>
                <tr className="text-[12px] uppercase sm:tracking-wider border-b border-white/10" style={{ color: MUTED }}>
                  <th className="py-2 px-1 sm:px-2 text-left font-medium">Item</th>
                  <th className="py-2 px-1 sm:px-2 text-right font-medium">Projetado</th>
                  <th className="py-2 px-1 sm:px-2 text-right font-medium">{verbo.coluna}</th>
                  <th className="py-2 px-1 sm:px-2 text-right font-medium">Diferença</th>
                </tr>
              </thead>
              <tbody className="sm:divide-y sm:divide-white/5">
                {secao.linhas.map((l) => linhaDaTabela(l))}
              </tbody>
              <tfoot>
                <tr className="border-t border-white/20 font-bold">
                  <td className="py-2 px-1 sm:px-2">Total</td>
                  <td className={td}>{formatBRL(total.projetado)}</td>
                  <td className={td}>{formatBRL(total.pago)}</td>
                  <td className={td}>{diferenca(total.diferenca)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      <div className="mt-2 text-[12px] space-y-0.5" style={{ color: MUTED }}>
        {total.emAberto > 0 && <p>Projetado ainda não {verbo.feito}: {formatBRL(total.emAberto)} (fora do total).</p>}
        {secao.pagoSemProjecao > 0 && <p>{verbo.coluna} sem projeção: {formatBRL(secao.pagoSemProjecao)} (fora da comparação).</p>}
      </div>
    </section>
  )
}

export default function PrevistoRealizadoPage() {
  const uid = useContextoUserId()
  const [mes, setMes] = useState(mesAtual)
  const [periodo, setPeriodo] = useState('1')
  const [agrupar, setAgrupar] = useState<'categoria' | 'lancamento'>('categoria')
  const [tolerancia, setTolerancia] = useState(() => {
    const v = Number(localStorage.getItem(CHAVE_TOLERANCIA) ?? 1)
    return TOLERANCIAS.includes(v) ? v : 1
  })

  const meses = Array.from({ length: Number(periodo) }, (_, i) => proximoMes(mes, -i))
  const consultas = useQueries({
    queries: meses.map((m) => ({
      queryKey: qk.transacoesMes(uid, m),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchTransacoesMes(m, signal),
      staleTime: TRANSACOES_MES_STALE,
      enabled: !!uid,
    })),
  })
  const carregando = consultas.some((q) => q.isLoading)
  const falhou = consultas.some((q) => q.isError)
  const lancamentos = consultas.flatMap((q) => q.data ?? [])
  const despesas = compararPrevistoRealizado(lancamentos, 'DESPESA', agrupar)
  const receitas = compararPrevistoRealizado(lancamentos, 'RECEITA', agrupar)

  const intervalo = Number(periodo) === 1 ? mesLabel(mes) : `${mesLabel(proximoMes(mes, 1 - Number(periodo)))} a ${mesLabel(mes)}`
  useRegistrarContextoIA(useMemo(() => ({
    titulo: 'Relatórios · Previsto x Realizado',
    descricao: 'Valor projetado comparado com o valor pago',
    dados: {
      periodo: intervalo,
      despesas_projetadas: despesas.total.projetado, despesas_pagas: despesas.total.pago,
      receitas_projetadas: receitas.total.projetado, receitas_recebidas: receitas.total.pago,
    },
  }), [intervalo, despesas.total.projetado, despesas.total.pago, receitas.total.projetado, receitas.total.pago]))

  const [exportando, setExportando] = useState(false)
  const [erroExportar, setErroExportar] = useState(false)
  const vazio = despesas.linhas.length === 0 && receitas.linhas.length === 0
  const exportar = async () => {
    setExportando(true)
    setErroExportar(false)
    try {
      // Carregado só na hora: leva junto a biblioteca de Excel.
      const { exportarPrevistoRealizado } = await import('../lib/previstoRealizadoExcel')
      await exportarPrevistoRealizado(despesas, receitas, intervalo, `previsto-realizado-${meses.length > 1 ? `${meses[meses.length - 1]}_a_` : ''}${mes}.xlsx`)
    } catch {
      setErroExportar(true)
    }
    setExportando(false)
  }

  const mudarTolerancia = (v: number) => {
    setTolerancia(v)
    localStorage.setItem(CHAVE_TOLERANCIA, String(v))
  }

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div>
        <h1 className="text-[20px] font-bold text-white">Previsto x Realizado</h1>
        <p className="text-[13px]" style={{ color: MUTED }}>
          O que você projetou e o que foi pago. Só entram lançamentos que nasceram como Projeção.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2" data-tutorial="previsto-filtros">
        <MonthPicker value={mes} onChange={setMes} max={mesAtual()} className="w-full sm:w-auto" />
        <Segmented barra value={periodo} onChange={setPeriodo} opcoes={[
          { value: '1', label: '1 mês' }, { value: '3', label: '3 meses' },
          { value: '6', label: '6 meses' }, { value: '12', label: '12 meses' },
        ]} />
        <Segmented barra value={agrupar} onChange={(v) => setAgrupar(v as typeof agrupar)} opcoes={[
          { value: 'categoria', label: 'Por categoria' }, { value: 'lancamento', label: 'Por lançamento' },
        ]} />
        <label className="flex items-center justify-between gap-2 h-9 w-full sm:w-auto text-[13px] text-white/70 whitespace-nowrap">
          Ignorar diferenças até
          <select value={tolerancia} onChange={(e) => mudarTolerancia(Number(e.target.value))}
            className="h-9 bg-[#252d42] border border-white/10 rounded-lg px-2 text-[14px] text-white/85">
            {TOLERANCIAS.map((t) => <option key={t} value={t}>{formatBRL(t)}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => void exportar()} disabled={carregando || falhou || vazio || exportando}
          className="flex items-center justify-center gap-1.5 h-9 w-full sm:w-auto px-3 rounded-lg text-[14px] border border-white/10 text-white/85 hover:bg-white/5 disabled:opacity-40">
          <Download size={14} /> {exportando ? 'Gerando...' : 'Exportar Excel'}
        </button>
      </div>

      {falhou && <p className="text-[13px]" style={{ color: VERMELHO }}>Não foi possível carregar os lançamentos.</p>}
      {erroExportar && <p className="text-[13px]" style={{ color: VERMELHO }}>Não foi possível gerar o arquivo.</p>}
      {carregando && <LoadingMascote />}
      {!carregando && !falhou && (
        <>
          <Tabela titulo="Despesas" secao={despesas} maiorEhBom={false} tolerancia={tolerancia} />
          <Tabela titulo="Receitas" secao={receitas} maiorEhBom tolerancia={tolerancia} />
        </>
      )}
      <TutorialTour pageKey="previsto-v1" passos={TUTORIAL_PREVISTO} />
    </div>
  )
}
