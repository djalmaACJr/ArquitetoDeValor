import { ExternalLink } from 'lucide-react'
import { useAnunciosProventosLista, type AnuncioProvento } from '../../hooks/useAnunciosProventos'
import { formatData, formatMoeda } from '../../lib/utils'

const MUTED = '#8b92a8'

// Aba "Proventos" de Relatórios: anúncios de remuneração (Fato Relevante, Aviso aos
// Acionistas, Comunicado ao Mercado — CVM) das ações da carteira. Quando valor e datas
// foram extraídos com certeza, o sistema já lançou a projeção no extrato; senão fica só o link.
export default function QuadroAnunciosProventos({ filtro }: { filtro?: (a: AnuncioProvento) => boolean }) {
  const { anuncios, loading } = useAnunciosProventosLista()
  const lista = filtro ? anuncios.filter(filtro) : anuncios

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-white text-[22px] font-semibold">Anúncios de proventos</h1>
        <p className="text-[13px] mt-1" style={{ color: MUTED }}>
          Comunicados da CVM sobre dividendos e JCP das suas ações, lidos todo dia de manhã. Quando o valor e as datas ficam claros no texto,
          a projeção é lançada no Extrato automaticamente; nos demais, confira o documento.
        </p>
      </div>

      {loading ? (
        <p className="text-[13px]" style={{ color: MUTED }}>Carregando…</p>
      ) : lista.length === 0 ? (
        <p className="text-[13px] text-center py-8" style={{ color: MUTED }}>Nenhum anúncio de provento encontrado para as suas ações.</p>
      ) : lista.map((a) => {
        const extraido = a.valor_por_acao != null && a.data_pagamento != null && a.tipo != null
        return (
          <div key={a.protocolo} className="rounded-xl border border-white/10 p-4 space-y-1.5" style={{ background: 'rgba(255,255,255,0.02)' }}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-white text-[14px] font-semibold">{a.tickers.join(', ')}</span>
              <span className="text-[12px]" style={{ color: MUTED }}>{a.companhia} · {a.categoria} · {formatData(a.data_entrega)}</span>
              {a.extraordinario && <span className="text-[11px] px-1.5 py-0.5 rounded" style={{ background: 'rgba(251,146,60,0.18)', color: '#fb923c' }}>Extraordinário</span>}
              <span className="text-[11px] px-1.5 py-0.5 rounded" style={extraido
                ? { background: 'rgba(34,197,94,0.15)', color: '#4ade80' }
                : { background: 'rgba(234,179,8,0.15)', color: '#eab308' }}>
                {extraido ? 'Lançado no Extrato' : 'Conferir documento'}
              </span>
            </div>
            <p className="text-[13px] text-white/85">
              {a.tipo ?? 'Provento'}
              {a.valor_por_acao != null && <> · {formatMoeda(Number(a.valor_por_acao))} por ação</>}
              {a.data_com && <> · COM {formatData(a.data_com)}</>}
              {a.data_pagamento && <> · pagamento {formatData(a.data_pagamento)}</>}
            </p>
            <a href={a.url_documento} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-start gap-1 text-[12px] hover:underline" style={{ color: '#fb923c' }}>
              <span>{a.assunto}</span><ExternalLink size={11} className="mt-0.5 shrink-0" />
            </a>
          </div>
        )
      })}
    </div>
  )
}
