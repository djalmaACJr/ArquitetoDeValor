import { X, Megaphone, ExternalLink } from 'lucide-react'
import { useAnunciosProventos } from '../../hooks/useAnunciosProventos'
import { formatData } from '../../lib/utils'

const MUTED = '#8b92a8'
const LARANJA = '#fb923c'

// Card de login: a CVM publicou um anúncio de remuneração de uma ação da carteira
// que o sistema não conseguiu converter em projeção no extrato (valor/data não
// ficaram inequívocos no texto). Mostra o título e o link do documento oficial.
// Montado uma vez em AppLayout, empilhado com os demais avisos de proventos.
export default function AvisoAnuncioProvento() {
  const { avisos, dispensar } = useAnunciosProventos()
  if (avisos.length === 0) return null

  // A companhia pode protocolar o mesmo anúncio em duas categorias (Fato Relevante e
  // Comunicado ao Mercado): vira um item só, com um link por documento.
  const grupos = new Map<string, typeof avisos>()
  for (const a of avisos) {
    const chave = [a.tickers.join(), a.data_entrega, a.assunto].join('|')
    grupos.set(chave, [...(grupos.get(chave) ?? []), a])
  }

  return (
    <div className="pointer-events-auto w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border shadow-2xl"
      style={{ borderColor: 'rgba(251,146,60,0.4)', background: '#0f1729' }}>
      <div className="flex items-start gap-3 p-4">
        <span className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'rgba(251,146,60,0.15)' }}>
          <Megaphone size={16} style={{ color: LARANJA }} />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-semibold text-white">Anúncio de provento (CVM)</p>
          <p className="text-[13px] mt-0.5" style={{ color: MUTED }}>
            {avisos.length === 1 ? 'Uma empresa da sua carteira anunciou' : 'Empresas da sua carteira anunciaram'} remuneração.
            Confira o documento — o valor e as datas não puderam ser lançados automaticamente.
          </p>
        </div>
        <button onClick={dispensar} aria-label="Fechar"
          className="shrink-0 p-1 rounded-md hover:bg-white/10" style={{ color: MUTED }}>
          <X size={16} />
        </button>
      </div>

      <ul className="px-4 pb-3 space-y-2 max-h-52 overflow-auto">
        {[...grupos.entries()].map(([chave, [a, ...outros]]) => (
          <li key={chave} className="text-[12px]">
            <p className="text-white">
              {a.tickers.join(', ')}
              <span style={{ color: MUTED }}> · {formatData(a.data_entrega)}</span>
              {a.data_com && <span style={{ color: '#eab308' }}> · COM {formatData(a.data_com)}</span>}
            </p>
            <a href={a.url_documento} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-start gap-1 hover:underline" style={{ color: LARANJA }}>
              <span>{a.assunto}</span><ExternalLink size={11} className="mt-0.5 shrink-0" />
            </a>
            {outros.map((o) => (
              <a key={o.protocolo} href={o.url_documento} target="_blank" rel="noopener noreferrer"
                className="block hover:underline" style={{ color: MUTED }}>
                Ver também: {o.categoria}
              </a>
            ))}
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-end px-4 py-3 border-t border-white/10">
        <button onClick={dispensar} className="px-3 py-1.5 rounded-lg text-[13px] hover:bg-white/10" style={{ color: MUTED }}>
          Dispensar
        </button>
      </div>
    </div>
  )
}
