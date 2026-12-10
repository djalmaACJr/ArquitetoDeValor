// Quadro de IR estimado na simulação de venda (detalhe do ativo).
import { useInvestimentosOperacoes } from '../../hooks/useInvestimentosOperacoes'
import { estimarIRVenda, limiteIsencaoMensal } from '../../lib/irRendaVariavel'
import { formatBRL } from '../../lib/utils'
import type { TipoAtivoInvestimento } from '../../types'

const MUTED = '#8b92a8'

export default function EstimativaIRVenda({ tipoAtivo, exterior, quantidade, preco, precoMedio }: {
  tipoAtivo: TipoAtivoInvestimento; exterior: boolean
  quantidade: number; preco: number; precoMedio: number
}) {
  const limite = limiteIsencaoMensal(tipoAtivo, exterior)
  const hoje = new Date()
  const mes = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`
  // Só quem tem limite mensal precisa das outras vendas do mês.
  const { operacoes, loading, error } = useInvestimentosOperacoes(
    { tipo_ativo: tipoAtivo, de: `${mes}-01`, ate: `${mes}-${String(hoje.getDate()).padStart(2, '0')}` },
    { enabled: limite != null },
  )
  const vendasNoMes = limite == null ? 0 : operacoes
    .filter((o) => (o.tipo_operacao === 'VENDA' || o.tipo_operacao === 'RESGATE') && !o.id_par_transferencia
      // Ativos em moeda estrangeira seguem a regra do exterior: não contam no limite.
      && (o.inv_posicoes?.inv_ativos?.moeda ?? 'BRL').toUpperCase() === 'BRL')
    .reduce((s, o) => s + Number(o.valor_total), 0)

  const r = estimarIRVenda({ tipoAtivo, exterior, quantidade, preco, precoMedio, vendasNoMes })
  const pct = `${Math.round(r.aliquota * 100)}%`

  const regra = exterior
    ? `Ativo no exterior: ${pct} sobre o lucro, apurado na declaração anual, sem isenção mensal.`
    : limite == null
      ? `${pct} sobre o lucro, sem isenção mensal. DARF até o último dia útil do mês seguinte.`
      : r.isento
        ? `Isento: as vendas do mês (${formatBRL(vendasNoMes + r.valorVenda)}) não passam de ${formatBRL(limite)}.`
        : `As vendas do mês (${formatBRL(vendasNoMes + r.valorVenda)}) passam de ${formatBRL(limite)}: ${pct} sobre o lucro${vendasNoMes > 0 ? ', inclusive o das vendas anteriores do mês (não somado aqui)' : ''}. DARF até o último dia útil do mês seguinte.`

  return (
    <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.02] p-3" data-testid="estimativa-ir">
      <div className="flex items-center justify-between flex-wrap gap-x-4 gap-y-1 text-[13px]">
        <span style={{ color: MUTED }}>{r.lucro >= 0 ? 'Lucro estimado' : 'Prejuízo estimado'}{' '}
          <span className="font-semibold" style={{ color: r.lucro >= 0 ? '#00c896' : '#ff5c7a' }}>{formatBRL(Math.abs(r.lucro))}</span>
        </span>
        <span style={{ color: MUTED }}>IR estimado{' '}
          <span className="font-semibold text-white">{loading ? '…' : formatBRL(r.ir)}</span>
        </span>
        <span style={{ color: MUTED }}>Líquido da venda{' '}
          <span className="font-semibold text-white">{loading ? '…' : formatBRL(r.liquido)}</span>
        </span>
      </div>
      <p className="text-[12px] mt-1.5" style={{ color: MUTED }}>
        {r.lucro <= 0 ? 'Sem imposto: venda sem lucro. O prejuízo pode ser compensado em vendas futuras.' : regra}
        {error && limite != null ? ' Não foi possível consultar as outras vendas do mês.' : ''}
        {' '}Estimativa: não considera day trade, prejuízos anteriores nem IR retido na fonte.
      </p>
    </div>
  )
}
