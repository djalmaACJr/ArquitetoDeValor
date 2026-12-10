// Quadro "Simular resgate" (Renda Fixa / Tesouro) com IR e IOF estimados.
import { useState } from 'react'
import { Input } from './shared'
import { estimarResgateRF, type LoteRF } from '../../lib/irRendaFixa'
import { formatBRL } from '../../lib/utils'
import type { InvestimentoOperacao, InvestimentoPosicao } from '../../types'

const MUTED = '#8b92a8'
const DIA_MS = 86_400_000

// Um lote por aporte ainda não resgatado (saídas consomem os mais antigos),
// com o custo ajustado ao custo atual da posição.
function montarLotes(posicoes: InvestimentoPosicao[], operacoes: InvestimentoOperacao[]): LoteRF[] {
  const hoje = Date.now()
  const hojeISO = new Date().toLocaleDateString('en-CA')
  const dias = (data: string) => Math.max(0, Math.floor((hoje - new Date(`${data}T00:00:00`).getTime()) / DIA_MS))
  return posicoes.filter((p) => p.status === 'ATIVA').flatMap((p) => {
    const fila: { data: string; qtd: number; unit: number }[] = []
    const ops = operacoes.filter((o) => o.posicao_id === p.id && o.data_operacao <= hojeISO)
      .sort((a, b) => a.data_operacao.localeCompare(b.data_operacao))
    for (const o of ops) {
      const saida = o.tipo_operacao === 'VENDA' || o.tipo_operacao === 'RESGATE'
      const entrada = o.tipo_operacao === 'COMPRA' || o.tipo_operacao === 'APORTE'
      if (!saida && !entrada) continue
      let qtd = Number(o.quantidade)
      if (entrada) {
        if (qtd > 0) fila.push({ data: o.data_operacao, qtd, unit: Number(o.valor_total) / qtd })
        continue
      }
      while (qtd > 0 && fila.length) {
        const usado = Math.min(qtd, fila[0].qtd)
        fila[0].qtd -= usado
        qtd -= usado
        if (fila[0].qtd <= 1e-9) fila.shift()
      }
    }
    const soma = fila.reduce((s, l) => s + l.qtd * l.unit, 0)
    const custo = Number(p.valor_custo)
    if (soma <= 0) return [{ custo, dias: dias(p.data_compra) }]
    return fila.map((l) => ({ custo: custo * (l.qtd * l.unit) / soma, dias: dias(l.data) }))
  })
}

export default function EstimativaResgateRF({ posicoes, operacoes, mercado, isento }: {
  posicoes: InvestimentoPosicao[]; operacoes: InvestimentoOperacao[]
  mercado: number; isento: boolean
}) {
  const [valor, setValor] = useState('')
  const digitado = Number(valor.replace(',', '.'))
  const r = estimarResgateRF(montarLotes(posicoes, operacoes), mercado, valor && digitado >= 0 ? digitado : mercado, isento)

  return (
    <section className="rounded-xl border border-white/10 bg-white/[0.02] p-4" data-testid="estimativa-resgate">
      <h2 className="text-[14px] font-semibold text-white/80">Simular resgate</h2>
      <p className="text-[12px] mt-0.5 mb-3" style={{ color: MUTED }}>
        Saldo atual: {formatBRL(mercado)}. Deixe em branco para simular o resgate total.
      </p>
      <div className="w-48 mb-3">
        <Input type="number" min="0" step="0.01" aria-label="Valor do resgate" placeholder="Valor do resgate (R$)"
          value={valor} onChange={(e) => setValor(e.target.value)} />
      </div>
      <div className="flex items-center flex-wrap gap-x-5 gap-y-1 text-[13px]" style={{ color: MUTED }}>
        <span>Resgate bruto <b className="text-white">{formatBRL(r.bruto)}</b></span>
        <span>Rendimento <b style={{ color: r.rendimento >= 0 ? '#00c896' : '#ff5c7a' }}>{formatBRL(r.rendimento)}</b></span>
        {r.iof > 0 && <span>IOF <b className="text-white">{formatBRL(r.iof)}</b></span>}
        <span>IR estimado <b className="text-white">{formatBRL(r.ir)}</b></span>
        <span>Líquido <b className="text-white">{formatBRL(r.liquido)}</b></span>
      </div>
      <p className="text-[12px] mt-2" style={{ color: MUTED }}>
        {isento ? 'Título isento de IR.' : 'IR regressivo de 22,5% a 15% conforme o tempo de cada aporte, retido na fonte; IOF antes de 30 dias.'}
        {' '}Estimativa: o rendimento é repartido entre os aportes pelo valor e pelo tempo, começando o resgate pelo mais antigo; não inclui taxas de custódia nem marcação a mercado futura.
      </p>
    </section>
  )
}
