// Aba "Primeiros 30 dias" do simulador de renda fixa: rendimento dia a dia, com o IOF em destaque
// para os produtos que permitem resgate antes do vencimento. Cálculo em lib/simuladorRendaFixa.ts.
import { useMemo, useState } from 'react'
import { Input, Field } from './shared'
import { formatBRL } from '../../lib/utils'
import { rendimentoDiario, type Premissas, type ProdutoSim } from '../../lib/simuladorRendaFixa'

const MUTED = '#8b92a8'
const VERDE = '#00c896'
const AMBAR = '#f0b429'
const VERMELHO = '#f87171'

const pct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}%`

interface Props {
  produto: ProdutoSim
  valor: number
  premissas: Premissas
  dataInicio: string
  onDataInicio: (v: string) => void
}

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export default function RendimentoDiario({ produto, valor, premissas, dataInicio, onDataInicio }: Props) {
  const [comIOF, setComIOF] = useState(true)
  const inicio = useMemo(() => {
    const [y, m, d] = dataInicio.split('-').map(Number)
    return new Date(y, m - 1, d)
  }, [dataInicio])

  const pontos = useMemo(
    () => rendimentoDiario(produto, valor, premissas, { dias: 30, inicio, comIOF }),
    [produto, valor, premissas, inicio, comIOF],
  )

  const permiteIOF = produto.resgateAntecipado && !produto.isento
  const aplicaIOF = permiteIOF && comIOF
  const ultimo = pontos[pontos.length - 1]
  const iofMax = Math.max(...pontos.map((p) => p.iof))
  const diaIofMax = pontos.find((p) => p.iof === iofMax)?.dia ?? 1

  const dataDoDia = (dia: number) => {
    const dt = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + dia)
    return { texto: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`, semana: DIAS_SEMANA[dt.getDay()] }
  }

  let aviso: string
  if (produto.isento && produto.resgateAntecipado) aviso = `${produto.label} é isenta de IR e de IOF — o saque antes do prazo não tem imposto (só perde o rendimento do mês, que é creditado no aniversário).`
  else if (!produto.resgateAntecipado) aviso = `${produto.label} não permite resgate antes do vencimento (ou só após carência), então o IOF não se aplica. A tabela mostra só o rendimento acumulado.`
  else aviso = `${produto.label} permite resgate antes do vencimento. Nos primeiros 30 dias o IOF retém até 96% do rendimento, caindo a cada dia até zerar no dia 30; depois o IR (22,5% até 180 dias) incide sobre o que sobrou.`

  return (
    <div className="rounded-xl border border-white/10 bg-[#1a1f2e] p-4 mb-4" data-tutorial="sim-30dias">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <div>
          <h2 className="text-[15px] font-semibold text-white">Rendimento dia a dia — {produto.label}</h2>
          <p className="text-[12.5px]" style={{ color: MUTED }}>
            Saldo de {formatBRL(valor)} se resgatasse em cada um dos primeiros 30 dias (aporte único; sáb, dom e feriados nacionais ficam em cinza: não rendem e o saldo repete o do dia anterior).
          </p>
        </div>
        <Field label="Data da aplicação">
          <Input type="date" value={dataInicio} aria-label="Data da aplicação (30 dias)"
            onChange={(e) => e.target.value && onDataInicio(e.target.value)} />
        </Field>
      </div>

      <label className="flex items-start gap-2 cursor-pointer mb-2">
        <input type="checkbox" checked={comIOF} onChange={(e) => setComIOF(e.target.checked)} className="mt-1 accent-[#00c896]" />
        <span className="text-[14px] text-white">
          Considerar IOF no resgate antes de 30 dias
          <span className="block text-[12.5px]" style={{ color: MUTED }}>
            Desmarque para ver o rendimento sem o IOF (útil para comparar o quanto ele custa).
          </span>
        </span>
      </label>
      <p className="text-[13px] mb-3" style={{ color: permiteIOF ? AMBAR : MUTED }} data-testid="sim-30dias-aviso">{aviso}</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
          <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>Rendimento bruto em 30 dias</p>
          <p className="text-[18px] font-bold text-white">{formatBRL(ultimo.rendimentoBruto)}</p>
        </div>
        <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
          <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>{aplicaIOF ? `Maior IOF em R$ (dia ${diaIofMax})` : 'IOF'}</p>
          <p className="text-[18px] font-bold" style={{ color: aplicaIOF ? AMBAR : MUTED }} data-testid="sim-30dias-iof-max">{formatBRL(aplicaIOF ? iofMax : 0)}</p>
        </div>
        <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
          <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>Líquido no dia 29</p>
          <p className="text-[18px] font-bold text-white">{formatBRL(pontos[29].rendimentoLiquido)}</p>
        </div>
        <div className="rounded-lg bg-[#252d42] px-3 py-2.5">
          <p className="text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>Líquido no dia 30</p>
          <p className="text-[18px] font-bold" style={{ color: VERDE }}>{formatBRL(ultimo.rendimentoLiquido)}</p>
        </div>
      </div>

      <div className="max-h-[28rem] overflow-auto rounded-lg border border-white/10">
        <table className="w-full text-[14px]" data-testid="sim-tabela-30dias">
          <thead className="sticky top-0 bg-[#1a1f2e]">
            <tr className="text-left text-[12px] uppercase tracking-wide" style={{ color: MUTED }}>
              <th className="py-2 px-3">Dia</th>
              <th className="py-2 px-3">Data</th>
              <th className="py-2 px-3 text-right">Rend. bruto</th>
              <th className="py-2 px-3 text-right" style={aplicaIOF ? { color: AMBAR } : undefined}>IOF</th>
              <th className="py-2 px-3 text-right">IR</th>
              <th className="py-2 px-3 text-right">Rend. líquido</th>
              <th className="py-2 px-3 text-right">Saldo líquido</th>
            </tr>
          </thead>
          <tbody>
            {pontos.slice(1).map((p) => {
              const dt = dataDoDia(p.dia)
              return (
                <tr key={p.dia} className="border-t border-white/5"
                  style={aplicaIOF && p.iof > 0 ? { background: 'rgba(240,180,41,0.07)' } : undefined}>
                  <td className="py-1.5 px-3 text-white/80">{p.dia}</td>
                  <td className="py-1.5 px-3" style={{ color: p.util ? 'rgba(255,255,255,0.8)' : MUTED }}>
                    {dt.texto} <span className="text-[11.5px]" style={{ color: MUTED }}>{dt.semana}{p.feriado ? ` · feriado: ${p.feriado}` : !p.util && ' · sem rendimento'}</span>
                  </td>
                  <td className="py-1.5 px-3 text-right">{formatBRL(p.rendimentoBruto)}</td>
                  <td className="py-1.5 px-3 text-right font-semibold" style={{ color: aplicaIOF && p.iof > 0 ? AMBAR : MUTED }}
                    title={aplicaIOF && p.aliquotaIOF > 0 ? `IOF de ${pct(p.aliquotaIOF)} do rendimento` : undefined}>
                    {formatBRL(p.iof)}{aplicaIOF && p.aliquotaIOF > 0 && <span className="ml-1 text-[11.5px] font-normal">({pct(p.aliquotaIOF)})</span>}
                  </td>
                  <td className="py-1.5 px-3 text-right" style={{ color: p.ir > 0 ? VERMELHO : MUTED }}>{formatBRL(p.ir)}</td>
                  <td className="py-1.5 px-3 text-right" style={{ color: p.rendimentoLiquido > 0 ? VERDE : MUTED }}>{formatBRL(p.rendimentoLiquido)}</td>
                  <td className="py-1.5 px-3 text-right font-semibold text-white">{formatBRL(p.liquido)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] mt-2" style={{ color: MUTED }}>
        Estimativa: feriados nacionais e da B3 considerados (estaduais/municipais não); custódia B3 do Tesouro (cobrada semestralmente) não entra nestes 30 dias.
      </p>
    </div>
  )
}
