import { useMemo, useState } from 'react'
import { Line } from 'react-chartjs-2'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from 'chart.js'
import { useHistoricoPrecos } from '../../hooks/useCompras'
import { agruparExecucoes, seriesPorOferta, variacaoMenor } from '../../lib/historicoPrecos'
import { brl } from './formatos'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend)

const CORES = ['#60a5fa', '#f59e0b', '#c084fc', '#f472b6', '#34d399']
const rotuloData = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Evolução do preço de uma pesquisa: menor preço de cada execução e, se quiser, as ofertas que se repetem. */
export default function GraficoPrecos({ pesquisaId }: { pesquisaId: string }) {
  const { pontos, loading, erro } = useHistoricoPrecos(pesquisaId, true)
  const [individuais, setIndividuais] = useState(false)
  const execucoes = useMemo(() => agruparExecucoes(pontos), [pontos])
  const series = useMemo(() => seriesPorOferta(pontos, execucoes), [pontos, execucoes])
  const variacao = variacaoMenor(execucoes)

  const caixa = { borderColor: 'rgba(255,255,255,0.08)' } as const
  if (loading) return <p className="text-[14px]" style={{ color: '#8b92a8' }}>Carregando o histórico…</p>
  if (erro) return <p role="alert" className="text-[14px]" style={{ color: '#f87171' }}>{erro}</p>
  if (execucoes.length < 2) {
    return (
      <p className="text-[14px] rounded-lg border p-3" style={{ ...caixa, color: '#aab1c5' }}>
        {execucoes.length === 0
          ? 'Ainda não há preços guardados para esta pesquisa. Pesquise de novo (o botão de atualizar) para começar o histórico.'
          : 'Só há uma pesquisa guardada. Pesquise de novo mais tarde para ver como o preço muda.'}
      </p>
    )
  }

  const ultimo = execucoes[execucoes.length - 1]
  const dados = {
    labels: execucoes.map(e => rotuloData(e.quando)),
    datasets: [
      { label: 'Menor preço', data: execucoes.map(e => e.menor), borderColor: '#00c896', backgroundColor: '#00c896', borderWidth: 3, pointRadius: 4, tension: 0.2 },
      ...(individuais ? series.map((s, i) => ({
        label: s.rotulo, data: s.valores, borderColor: CORES[i % CORES.length], backgroundColor: CORES[i % CORES.length],
        borderWidth: 1.5, pointRadius: 3, tension: 0.2, spanGaps: true,
      })) : []),
    ],
  }

  return (
    <div className="rounded-lg border p-3 flex flex-col gap-2" style={caixa}>
      <div className="flex items-baseline gap-x-4 gap-y-1 flex-wrap">
        <p className="text-[14px]" style={{ color: '#e8eaf0' }}>
          Menor preço agora: <strong className="text-[16px]">{brl(ultimo.menor)}</strong>
        </p>
        {variacao != null && (
          <p className="text-[13px]" style={{ color: variacao < 0 ? '#00c896' : variacao > 0 ? '#f87171' : '#8b92a8' }}>
            {variacao === 0 ? 'Igual à primeira pesquisa' : `${variacao < 0 ? 'Caiu' : 'Subiu'} ${Math.abs(variacao).toFixed(1).replace('.', ',')}% desde a primeira pesquisa`}
          </p>
        )}
        {series.length > 0 && (
          <label className="flex items-center gap-1.5 text-[13px] ml-auto" style={{ color: '#aab1c5' }}>
            <input type="checkbox" checked={individuais} onChange={e => setIndividuais(e.target.checked)} /> Mostrar ofertas que se repetem
          </label>
        )}
      </div>
      <div className="h-60" role="img" aria-label={`Gráfico do menor preço em ${execucoes.length} pesquisas, de ${brl(execucoes[0].menor)} a ${brl(ultimo.menor)}`}>
        <Line data={dados} options={{
          responsive: true, maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: individuais, labels: { color: '#aab1c5', boxWidth: 12 } },
            tooltip: { callbacks: { label: c => `${c.dataset.label}: ${brl(c.parsed.y)}` } },
          },
          scales: {
            x: { ticks: { color: '#8b92a8', maxRotation: 0, autoSkip: true }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#8b92a8', callback: v => brl(Number(v)) }, grid: { color: 'rgba(255,255,255,0.05)' } },
          },
        }} />
      </div>
      <p className="text-[12px]" style={{ color: '#8b92a8' }}>
        Preço do produto mais o frete, quando a loja informa. Cada ponto é uma vez em que você pesquisou.
      </p>
    </div>
  )
}
