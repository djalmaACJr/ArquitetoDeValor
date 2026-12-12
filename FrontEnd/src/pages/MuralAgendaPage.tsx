import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Bell, Building2, Check, Coins, Pencil, Plus, Trash2 } from 'lucide-react'
import { useLembretes } from '../hooks/useLembretes'
import { useDividendos } from '../hooks/useDividendos'
import { useAssembleiasFii } from '../hooks/useAssembleiasFii'
import { usePrazosAcao } from '../hooks/usePrazosAcao'
import ModalLembrete from '../components/ui/ModalLembrete'
import { ModalExcluir, Toast } from '../components/ui/shared'
import { hojeLocal } from '../lib/utils'
import { FUNDO_MURAL } from '../lib/muralEstilo'
import type { Lembrete } from '../types'

// Mural automático: não existe linha em `murais`/`murais_notas` por trás —
// é só uma leitura de `lembretes` (a "agenda" do app, hoje mostrada no
// calendário do Dashboard) desenhada no mesmo estilo visual de mural/post-it
// dos murais manuais. Sempre em dia sozinho (edita/exclui/cria lembrete de
// verdade via useLembretes, igual ao Dashboard) — por isso não precisa de
// migration nem de endpoint novo.
type ColunaId = 'atrasados' | 'hoje' | 'proximos' | 'concluidos'

const COLUNAS: { id: ColunaId; nome: string; cor: string }[] = [
  { id: 'atrasados',  nome: 'Atrasados',  cor: '#fca5a5' },
  { id: 'hoje',       nome: 'Hoje',       cor: '#fdba74' },
  { id: 'proximos',   nome: 'Próximos',   cor: '#fef08a' },
  { id: 'concluidos', nome: 'Concluídos', cor: '#86efac' },
]

function classificar(l: Lembrete, hoje: string): ColunaId {
  if (l.status === 'CONCLUIDO') return 'concluidos'
  if (l.data < hoje) return 'atrasados'
  if (l.data === hoje) return 'hoje'
  return 'proximos'
}

// Lembrete-resumo criado pelo cron de proventos (dividendos.ts,
// `persistirAvisosENovidades` — labelFonte "Proventos B3" / "Cupom Tesouro
// Direto" / "Proventos (anúncio CVM)"), sempre com essa descrição e status
// CONCLUIDO. Não é um lembrete do usuário: sai da classificação por
// status/data e ganha coluna própria, senão sempre caía junto com os
// "Concluídos" de verdade.
function ehAvisoProvento(l: Lembrete): boolean {
  return l.descricao.includes('(busca automática):')
}

function dataFormatada(data: string): string {
  const [ano, mes, dia] = data.split('-')
  return `${dia}/${mes}/${ano}`
}

// Mesmo "desalinho" determinístico dos post-its manuais (NotaCard) — cada
// lembrete sempre pende pro mesmo lado, não pula a cada re-render.
function hash(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h
}
function angulo(id: string): number { return (hash(id) % 7) - 3 }

// Eventos do mercado (B3) relevantes pra carteira do usuário — Data COM dos
// proventos projetados, assembleias convocadas e prazos de ação (ex.: opção
// de custo médio/preferência). Puramente informativo: sem edição/exclusão
// aqui, cada um já tem sua própria tela no módulo de Investimentos.
interface EventoB3 { id: string; data: string; ticker: string; titulo: string }

export default function MuralAgendaPage() {
  const navigate = useNavigate()
  const { lembretes, loading, editar, excluir } = useLembretes()
  const { dividendos, loading: loadingDividendos } = useDividendos({})
  const { assembleias, loading: loadingAssembleias } = useAssembleiasFii()
  const { prazos } = usePrazosAcao()
  const loadingB3 = loadingDividendos || loadingAssembleias
  const hoje = hojeLocal()

  const porAtivo = new Map<string, EventoB3>()
  for (const d of dividendos) {
    if (d.transacoes?.status !== 'PROJECAO') continue
    const ticker = d.inv_ativos?.ticker
    if (!ticker) continue
    // Data COM (último dia com direito ao provento) — só existe quando
    // capturada via B3 (cron de dividendos); renda fixa/tesouro/cripto não
    // têm esse campo, só a data de pagamento abaixo.
    if (d.data_com && d.data_com >= hoje) {
      const chave = `dc-${d.ativo_id}`
      const atual = porAtivo.get(chave)
      if (!atual || d.data_com < atual.data) porAtivo.set(chave, { id: chave, data: d.data_com, ticker, titulo: 'Data COM' })
    }
    // Provento (data em que o pagamento é esperado) — todo tipo de ativo tem.
    if (d.data_pagamento && d.data_pagamento >= hoje) {
      const chave = `pv-${d.ativo_id}`
      const atual = porAtivo.get(chave)
      if (!atual || d.data_pagamento < atual.data) porAtivo.set(chave, { id: chave, data: d.data_pagamento, ticker, titulo: 'Provento' })
    }
  }
  const eventosB3: EventoB3[] = [...porAtivo.values()]
  for (const a of assembleias) {
    const data = a.data_evento?.slice(0, 10)
    if (!data || data < hoje) continue
    eventosB3.push({ id: `asm-${a.id}`, data, ticker: a.inv_ativos?.ticker ?? '', titulo: 'Assembleia' })
  }
  for (const p of prazos) {
    if (p.prazo < hoje) continue
    eventosB3.push({ id: `pz-${p.chave}`, data: p.prazo, ticker: p.ticker, titulo: p.titulo })
  }
  eventosB3.sort((a, b) => a.data.localeCompare(b.data))

  const [modalAberto, setModalAberto] = useState(false)
  const [lembreteEditando, setLembreteEditando] = useState<Lembrete | null>(null)
  const [lembreteExcluindo, setLembreteExcluindo] = useState<Lembrete | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  async function confirmarExclusao() {
    if (!lembreteExcluindo) return
    setExcluindo(true)
    const res = await excluir(lembreteExcluindo.id)
    setExcluindo(false)
    setLembreteExcluindo(null)
    if (!res.ok) showToast(res.erro ?? 'Erro ao excluir lembrete')
  }

  const porColuna: Record<ColunaId, Lembrete[]> = { atrasados: [], hoje: [], proximos: [], concluidos: [] }
  const avisosProventos: Lembrete[] = []
  for (const l of lembretes) {
    if (ehAvisoProvento(l)) avisosProventos.push(l)
    else porColuna[classificar(l, hoje)].push(l)
  }
  for (const col of COLUNAS) porColuna[col.id].sort((a, b) => a.data.localeCompare(b.data))
  avisosProventos.sort((a, b) => b.data.localeCompare(a.data))

  return (
    <div className="p-5 flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={() => navigate('/murais')} title="Voltar"
            className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center hover:border-white/25 flex-shrink-0">
            <ArrowLeft size={15} style={{ color: '#8b92a8' }} />
          </button>
          <div className="min-w-0 flex items-center gap-2">
            <Bell size={16} style={{ color: '#f0b429' }} />
            <h1 className="text-[20px] font-bold text-white truncate">Agenda</h1>
            <span className="text-[12px] font-medium px-2 py-0.5 rounded-full flex-shrink-0"
              style={{ color: '#8b92a8', background: 'rgba(255,255,255,0.07)' }}>
              Automático
            </span>
          </div>
        </div>
        <button onClick={() => { setLembreteEditando(null); setModalAberto(true) }}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[14px] font-medium
            bg-av-green/15 border border-av-green/30 text-av-green hover:bg-av-green/25 transition-all flex-shrink-0">
          <Plus size={15} /> Novo lembrete
        </button>
      </div>

      <Toast msg={toast} />

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden rounded-2xl p-4" style={FUNDO_MURAL}>
        <div className="flex flex-wrap items-start gap-4 pb-2">
          {COLUNAS.map(col => (
            <div key={col.id} className="relative flex flex-col w-[280px] max-h-[75vh] flex-shrink-0 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 6px 16px rgba(0,0,0,0.25)' }}>

              <div className="absolute -top-2 left-7 w-14 h-5 rounded-sm shadow-sm -rotate-6 pointer-events-none"
                style={{ background: `${col.cor}cc` }} />

              <div className="flex items-center gap-1.5 px-2.5 pt-4 pb-2.5">
                <p className="text-[15px] font-semibold truncate" style={{ color: '#e8eaf0' }}>{col.nome}</p>
                <span className="text-[12px] flex-shrink-0 px-1.5 py-0.5 rounded-full" style={{ color: '#8b92a8', background: 'rgba(255,255,255,0.07)' }}>
                  {porColuna[col.id].length}
                </span>
              </div>

              <div className="flex-1 min-h-[80px] p-2.5 space-y-3 overflow-y-auto">
                {!loading && porColuna[col.id].length === 0 && (
                  <p className="text-[13px] px-1" style={{ color: '#6b7280' }}>Nada aqui.</p>
                )}
                {porColuna[col.id].map(l => (
                  <div key={l.id}
                    className="group relative rounded-sm shadow-lg select-none flex flex-col p-3 pt-4"
                    style={{ background: col.cor, transform: `rotate(${angulo(l.id)}deg)` }}>

                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full shadow-md pointer-events-none"
                      style={{ background: 'radial-gradient(circle at 30% 30%, #fff, #ef4444)' }} />

                    <p className="text-[14px] leading-snug whitespace-pre-wrap break-words" style={{ color: '#1a1f2e' }}>
                      {l.descricao}
                    </p>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium mt-2 w-fit px-1.5 py-0.5 rounded-md"
                      style={{ background: 'rgba(0,0,0,0.15)', color: '#1a1f2e' }}>
                      {dataFormatada(l.data)}
                    </span>

                    <div className="flex items-center gap-0.5 mt-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button type="button" title={l.status === 'CONCLUIDO' ? 'Marcar como pendente' : 'Marcar como concluído'}
                        onClick={() => void editar(l.id, { status: l.status === 'CONCLUIDO' ? 'PENDENTE' : 'CONCLUIDO' })}
                        className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10" style={{ color: '#1a1f2e' }}>
                        <Check size={13} />
                      </button>
                      <button type="button" title="Editar lembrete"
                        onClick={() => { setLembreteEditando(l); setModalAberto(true) }}
                        className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10" style={{ color: '#1a1f2e' }}>
                        <Pencil size={13} />
                      </button>
                      <button type="button" title="Excluir lembrete" onClick={() => setLembreteExcluindo(l)}
                        className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10 ml-auto" style={{ color: '#1a1f2e' }}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="relative flex flex-col w-[280px] max-h-[75vh] flex-shrink-0 rounded-xl"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 6px 16px rgba(0,0,0,0.25)' }}>

            <div className="absolute -top-2 left-7 w-14 h-5 rounded-sm shadow-sm -rotate-6 pointer-events-none"
              style={{ background: '#d8b4fecc' }} />

            <div className="flex items-center gap-1.5 px-2.5 pt-4 pb-2.5">
              <Coins size={13} style={{ color: '#d8b4fe' }} />
              <p className="text-[15px] font-semibold truncate" style={{ color: '#e8eaf0' }}>Avisos de proventos</p>
              <span className="text-[12px] flex-shrink-0 px-1.5 py-0.5 rounded-full" style={{ color: '#8b92a8', background: 'rgba(255,255,255,0.07)' }}>
                {avisosProventos.length}
              </span>
            </div>

            <div className="flex-1 min-h-[80px] p-2.5 space-y-3 overflow-y-auto">
              {avisosProventos.length === 0 && (
                <p className="text-[13px] px-1" style={{ color: '#6b7280' }}>Nada aqui.</p>
              )}
              {avisosProventos.map(l => (
                <div key={l.id} className="group relative rounded-sm shadow-lg select-none flex flex-col p-3 pt-4"
                  style={{ background: '#d8b4fe', transform: `rotate(${angulo(l.id)}deg)` }}>

                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full shadow-md pointer-events-none"
                    style={{ background: 'radial-gradient(circle at 30% 30%, #fff, #a855f7)' }} />

                  <p className="text-[13px] leading-snug whitespace-pre-wrap break-words" style={{ color: '#1a1f2e' }}>
                    {l.descricao}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium mt-2 w-fit px-1.5 py-0.5 rounded-md"
                    style={{ background: 'rgba(0,0,0,0.15)', color: '#1a1f2e' }}>
                    {dataFormatada(l.data)}
                  </span>

                  <button type="button" title="Excluir aviso" onClick={() => setLembreteExcluindo(l)}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ color: '#1a1f2e' }}>
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="relative flex flex-col w-[280px] max-h-[75vh] flex-shrink-0 rounded-xl"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 6px 16px rgba(0,0,0,0.25)' }}>

            <div className="absolute -top-2 left-7 w-14 h-5 rounded-sm shadow-sm -rotate-6 pointer-events-none"
              style={{ background: '#93c5fdcc' }} />

            <div className="flex items-center gap-1.5 px-2.5 pt-4 pb-2.5">
              <Building2 size={13} style={{ color: '#93c5fd' }} />
              <p className="text-[15px] font-semibold truncate" style={{ color: '#e8eaf0' }}>Eventos B3</p>
              <span className="text-[12px] flex-shrink-0 px-1.5 py-0.5 rounded-full" style={{ color: '#8b92a8', background: 'rgba(255,255,255,0.07)' }}>
                {eventosB3.length}
              </span>
            </div>

            <div className="flex-1 min-h-[80px] p-2.5 space-y-3 overflow-y-auto">
              {!loadingB3 && eventosB3.length === 0 && (
                <p className="text-[13px] px-1" style={{ color: '#6b7280' }}>Nada aqui.</p>
              )}
              {eventosB3.map(ev => (
                <div key={ev.id}
                  className="relative rounded-sm shadow-lg select-none flex flex-col p-3 pt-4"
                  style={{ background: '#93c5fd', transform: `rotate(${angulo(ev.id)}deg)` }}>

                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full shadow-md pointer-events-none"
                    style={{ background: 'radial-gradient(circle at 30% 30%, #fff, #3b82f6)' }} />

                  {ev.ticker && (
                    <p className="text-[12px] font-bold uppercase tracking-wide" style={{ color: '#1a1f2e' }}>{ev.ticker}</p>
                  )}
                  <p className="text-[14px] leading-snug" style={{ color: '#1a1f2e' }}>{ev.titulo}</p>
                  <span className="inline-flex items-center gap-1 text-[12px] font-medium mt-2 w-fit px-1.5 py-0.5 rounded-md"
                    style={{ background: 'rgba(0,0,0,0.15)', color: '#1a1f2e' }}>
                    {dataFormatada(ev.data)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ModalLembrete aberto={modalAberto} lembrete={lembreteEditando} onFechar={() => setModalAberto(false)} />

      {lembreteExcluindo && (
        <ModalExcluir
          nome={lembreteExcluindo.descricao}
          salvando={excluindo}
          onCancelar={() => setLembreteExcluindo(null)}
          onConfirmar={confirmarExclusao}
        />
      )}
    </div>
  )
}
