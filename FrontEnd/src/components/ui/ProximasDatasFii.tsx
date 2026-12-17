import { useMemo } from 'react'
import { projetarFiis } from '../../lib/projecaoProventosFii'
import { hojeLocal } from '../../lib/utils'
import type { InvestimentoDividendo } from '../../types'

const MUTED = '#8b92a8'
const dataBR = (iso: string) => iso.split('-').reverse().join('/')

// Página do FII: próximas Data COM e pagamento, estimadas pela regra de datas do próprio fundo.
export default function ProximasDatasFii({ dividendos }: { dividendos: InvestimentoDividendo[] }) {
  const proximas = useMemo(() => projetarFiis(dividendos, hojeLocal(), 3).slice(0, 4), [dividendos])
  if (proximas.length === 0) return null
  return (
    <div className="mb-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px]" data-testid="proximas-datas-fii">
      <p className="font-semibold text-white/80 mb-1">Próximas datas previstas</p>
      <ul className="flex flex-col gap-0.5">
        {proximas.map(p => (
          <li key={`${p.tipo}-${p.data}`} className="flex items-baseline justify-between gap-2">
            <span style={{ color: p.tipo === 'datacom' ? '#eab308' : '#00c896' }}>
              {p.tipo === 'datacom' ? 'Data COM' : 'Pagamento'}
            </span>
            <span className="text-white/85">{dataBR(p.data)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[12px]" style={{ color: MUTED }}>
        Estimativa pelo histórico do fundo ({proximas[0].regra}); a data oficial é a do anúncio.
      </p>
    </div>
  )
}
