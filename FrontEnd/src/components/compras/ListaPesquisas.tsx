import { lazy, Suspense, useState } from 'react'
import { ChevronDown, ChevronRight, RefreshCw, Trash2, ExternalLink, Loader2, ImageOff, LineChart } from 'lucide-react'
import type { PesquisaCompra, ResultadoCompra, EnderecoEntrega } from '../../types'
import { brl, cartaoCompras } from './formatos'
import { FILTROS_VAZIOS, filtrarOfertas, type FiltrosOfertas } from '../../lib/filtrosOfertas'
import FiltrosOfertasBarra from './FiltrosOfertas'

// O gráfico (Chart.js) só é baixado quando o usuário pede.
const GraficoPrecos = lazy(() => import('./GraficoPrecos'))

const ROTULO_PRIORIDADE = { PRECO: 'menor preço', PRAZO: 'entrega rápida', EQUILIBRIO: 'preço e prazo' } as const

function hostDe(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
}

function Foto({ url, titulo }: { url: string | null; titulo: string }) {
  const [falhou, setFalhou] = useState(false)
  if (!url || falhou) {
    return <div className="w-full aspect-[4/3] rounded-md flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.04)', color: '#8b92a8' }} aria-hidden="true"><ImageOff size={24} /></div>
  }
  // Foto vem da loja (não do nosso servidor): sem referrer, carregamento preguiçoso e esconde se quebrar.
  return <img src={url} alt={titulo} loading="lazy" referrerPolicy="no-referrer" onError={() => setFalhou(true)}
    className="w-full aspect-[4/3] rounded-md object-contain bg-white" />
}

const MOTIVO = { PRECO: 'menor preço com frete', PRAZO: 'chega mais rápido', EQUILIBRIO: 'melhor equilíbrio entre preço e prazo' } as const

// Quadro pequeno por oferta: foto, título, preço e botão. Vários por linha (ver a grade em ListaPesquisas).
function Oferta({ r, melhor, motivo }: { r: ResultadoCompra; melhor: boolean; motivo: keyof typeof MOTIVO }) {
  const total = r.preco == null ? null : r.preco + (r.frete ?? 0)
  const parceiro = !!r.url_afiliado
  const frete = r.frete == null ? 'frete a consultar' : r.frete === 0 ? 'frete grátis' : `frete ${brl(r.frete)}`
  const prazo = r.prazo_dias == null ? null : `chega em ${r.prazo_dias} ${r.prazo_dias === 1 ? 'dia' : 'dias'}`
  return (
    <li className="rounded-lg border p-2.5 flex flex-col gap-2"
      style={melhor ? { borderColor: 'rgba(0,200,150,0.55)', background: 'rgba(0,200,150,0.05)' } : { borderColor: 'rgba(255,255,255,0.08)' }}>
      {melhor && (
        <p className="text-[13px] font-semibold" style={{ color: '#00c896' }} title={MOTIVO[motivo]}>
          Melhor opção <span className="font-normal" style={{ color: '#8b92a8' }}>— {MOTIVO[motivo]}</span>
        </p>
      )}
      <Foto url={r.imagem_url} titulo={r.titulo} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] leading-snug line-clamp-3" style={{ color: '#e8eaf0' }} title={r.titulo}>{r.titulo}</p>
        <p className="text-[12px] mt-0.5" style={{ color: '#8b92a8' }}>
          {r.loja ?? hostDe(r.url_original)}
          {(r.marca || r.modelo) && ` — ${[r.marca, r.modelo].filter(Boolean).join(' ')}`}
        </p>
        {r.observacao && <p className="text-[12px] mt-0.5 line-clamp-2" style={{ color: '#aab1c5' }} title={r.observacao}>{r.observacao}</p>}
      </div>
      <div>
        <p className="text-[20px] leading-none font-semibold" style={{ color: '#e8eaf0' }}>{brl(r.preco)}</p>
        <p className="text-[12px] mt-1" style={{ color: '#8b92a8' }}>
          {frete}{prazo && `, ${prazo}`}{total != null && r.frete != null && r.frete > 0 && ` · total ${brl(total)}`}
        </p>
      </div>
      <a href={r.url_afiliado ?? r.url_original} target="_blank" rel="noopener noreferrer sponsored nofollow"
        className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold"
        style={parceiro ? { background: '#00c896', color: '#0a0f1a' } : { color: '#e8eaf0', border: '1px solid rgba(255,255,255,0.15)' }}>
        {parceiro ? 'Comprar' : 'Ver na loja'} <ExternalLink size={12} />
      </a>
      {parceiro && <span className="text-[11px] text-center -mt-1" style={{ color: '#8b92a8' }}>link de parceiro</span>}
    </li>
  )
}

interface Props {
  pesquisas: PesquisaCompra[]
  enderecos: EnderecoEntrega[]
  executandoId: string | null
  onRepetir: (id: string) => void
  onExcluir: (id: string) => void
}

export default function ListaPesquisas({ pesquisas, enderecos, executandoId, onRepetir, onExcluir }: Props) {
  const [abertas, setAbertas] = useState<Record<string, boolean>>({})
  const [aberturaInicial, setAberturaInicial] = useState(true)
  const [graficos, setGraficos] = useState<Record<string, boolean>>({})
  const [filtros, setFiltros] = useState<Record<string, FiltrosOfertas>>({})
  // A pesquisa mais recente já vem aberta.
  const estaAberta = (p: PesquisaCompra, i: number) => abertas[p.id] ?? (aberturaInicial && i === 0)
  const alternar = (p: PesquisaCompra, i: number) => { setAberturaInicial(false); setAbertas(a => ({ ...a, [p.id]: !estaAberta(p, i) })) }

  if (pesquisas.length === 0) {
    return <p className="text-[14px]" style={{ color: '#aab1c5' }}>Nenhuma pesquisa ainda. Responda às perguntas acima para começar.</p>
  }

  return (
    <div className="flex flex-col gap-3">
      {pesquisas.map((p, i) => {
        const rodando = p.status === 'EXECUTANDO' || executandoId === p.id
        const end = enderecos.find(e => e.id === p.endereco_id)
        return (
          <section key={p.id} className="rounded-xl border" style={cartaoCompras}>
            <div className="flex items-center gap-2 px-4 py-3">
              <button type="button" onClick={() => alternar(p, i)} aria-expanded={estaAberta(p, i)} className="flex items-center gap-2 flex-1 min-w-0 text-left">
                {estaAberta(p, i) ? <ChevronDown size={16} style={{ color: '#8b92a8' }} /> : <ChevronRight size={16} style={{ color: '#8b92a8' }} />}
                <span className="min-w-0">
                  <span className="block text-[16px] font-medium truncate" style={{ color: '#e8eaf0' }}>{p.titulo}</span>
                  <span className="block text-[12px] truncate" style={{ color: '#8b92a8' }}>
                    {ROTULO_PRIORIDADE[p.criterios.prioridade]}
                    {p.criterios.preco_max != null && ` · até ${brl(p.criterios.preco_max)}`}
                    {end && ` · ${end.apelido}`}
                    {p.executado_em && ` · ${new Date(p.executado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`}
                  </span>
                </span>
              </button>
              <span className="text-[12px] px-2 py-0.5 rounded-full shrink-0"
                style={rodando ? { background: 'rgba(96,165,250,0.12)', color: '#60a5fa' }
                  : p.status === 'CONCLUIDA' ? { background: 'rgba(0,200,150,0.12)', color: '#00c896' }
                  : p.status === 'ERRO' ? { background: 'rgba(248,113,113,0.12)', color: '#f87171' }
                  : { background: 'rgba(255,255,255,0.06)', color: '#8b92a8' }}>
                {rodando ? 'Pesquisando' : p.status === 'CONCLUIDA' ? `${p.resultados.length} oferta${p.resultados.length === 1 ? '' : 's'}` : p.status === 'ERRO' ? 'Erro' : 'Não executada'}
              </span>
              <button type="button" onClick={() => onRepetir(p.id)} disabled={rodando || !p.endereco_id} title={p.endereco_id ? 'Pesquisar de novo' : 'O endereço desta pesquisa foi excluído'} aria-label="Pesquisar de novo"
                className="p-1.5 rounded-lg hover:bg-white/5 disabled:opacity-40" style={{ color: '#8b92a8' }}>
                {rodando ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
              </button>
              <button type="button" onClick={() => onExcluir(p.id)} disabled={rodando} aria-label="Excluir pesquisa" className="p-1.5 rounded-lg hover:bg-white/5 disabled:opacity-40" style={{ color: '#f87171' }}><Trash2 size={15} /></button>
            </div>

            {estaAberta(p, i) && (
              <div className="px-4 pb-4 flex flex-col gap-3">
                {p.status === 'ERRO' && p.erro && <p role="alert" className="text-[14px]" style={{ color: '#f87171' }}>{p.erro}</p>}
                {p.resumo && <p className="text-[14px]" style={{ color: '#aab1c5' }}>{p.resumo}</p>}
                {p.executado_em && (
                  <div className="flex flex-col gap-2">
                    <button type="button" onClick={() => setGraficos(g => ({ ...g, [p.id]: !g[p.id] }))} aria-expanded={!!graficos[p.id]}
                      className="self-start flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] border hover:bg-white/5" style={{ color: '#e8eaf0', borderColor: 'rgba(255,255,255,0.12)' }}>
                      <LineChart size={14} /> {graficos[p.id] ? 'Esconder gráfico de preços' : 'Ver gráfico de preços'}
                    </button>
                    {graficos[p.id] && <Suspense fallback={<p className="text-[14px]" style={{ color: '#8b92a8' }}>Carregando o gráfico…</p>}><GraficoPrecos pesquisaId={p.id} /></Suspense>}
                  </div>
                )}
                {p.resultados.length > 0 && (() => {
                  const f = filtros[p.id] ?? FILTROS_VAZIOS
                  const visiveis = filtrarOfertas(p.resultados, f)
                  return (
                    <>
                      <FiltrosOfertasBarra ofertas={p.resultados} filtros={f} mostrando={visiveis.length} onChange={nf => setFiltros(a => ({ ...a, [p.id]: nf }))} />
                      {visiveis.length === 0
                        ? <p className="text-[14px]" style={{ color: '#aab1c5' }}>Nenhuma oferta com esses filtros. Tire algum para ver mais.</p>
                        : <ul className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(210px,1fr))]">{visiveis.map((r, k) => <Oferta key={r.id} r={r} melhor={k === 0 && visiveis.length > 1 && r.preco != null} motivo={p.criterios.prioridade} />)}</ul>}
                    </>
                  )
                })()}
                {p.resultados.length > 0 && (
                  <p className="text-[12px]" style={{ color: '#8b92a8' }}>
                    Preços e prazos vêm da internet no momento da pesquisa e podem mudar. Confirme na página da loja antes de comprar. Alguns links são de parceiros: você paga o mesmo e ajuda a manter o app.
                  </p>
                )}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
