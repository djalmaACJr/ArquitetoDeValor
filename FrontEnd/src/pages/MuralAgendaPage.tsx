import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Bell, Building2, Check, Coins, Pencil, Plus, Trash2 } from 'lucide-react'
import { useLembretes } from '../hooks/useLembretes'
import { useDividendos } from '../hooks/useDividendos'
import { useAssembleiasFii } from '../hooks/useAssembleiasFii'
import { usePrazosAcao } from '../hooks/usePrazosAcao'
import ModalLembrete from '../components/ui/ModalLembrete'
import { ModalExcluir, Toast } from '../components/ui/shared'
import { hojeLocal, diaBR } from '../lib/utils'
import { AgendaColuna, PostItAgenda } from '../components/murais/AgendaColuna'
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
    const ticker = a.inv_ativos?.ticker ?? ''
    // Mesmas datas do calendário do Dashboard: a assembleia e o prazo do voto.
    for (const [prefixo, iso, titulo] of [['asm', a.data_evento, 'Assembleia'], ['voto', a.prazo_voto_em, 'Prazo de voto']] as const) {
      const data = diaBR(iso)
      if (data && data >= hoje) eventosB3.push({ id: `${prefixo}-${a.id}`, data, ticker, titulo })
    }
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

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden rounded-2xl p-4" style={FUNDO_MURAL} data-mural="quadro">
        <div className="flex flex-wrap items-start gap-4 pb-2">
          {COLUNAS.map(col => (
            <AgendaColuna key={col.id} nome={col.nome} cor={col.cor} total={porColuna[col.id].length} carregando={loading}>
              {porColuna[col.id].map(l => (
                <PostItAgenda key={l.id} id={l.id} cor={col.cor} pino="#ef4444" data={l.data}>
                  <p className="text-[14px] leading-snug whitespace-pre-wrap break-words">{l.descricao}</p>
                  <div className="order-2 flex items-center gap-0.5 mt-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button type="button" title={l.status === 'CONCLUIDO' ? 'Marcar como pendente' : 'Marcar como concluído'} onClick={() => void editar(l.id, { status: l.status === 'CONCLUIDO' ? 'PENDENTE' : 'CONCLUIDO' })}
                        className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10">
                        <Check size={13} />
                      </button>
                      <button type="button" title="Editar lembrete" onClick={() => { setLembreteEditando(l); setModalAberto(true) }}
                        className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10">
                        <Pencil size={13} />
                      </button>
                      <button type="button" title="Excluir lembrete" onClick={() => setLembreteExcluindo(l)}
                        className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10 ml-auto">
                        <Trash2 size={13} />
                      </button>
                  </div>
                </PostItAgenda>
              ))}
            </AgendaColuna>
          ))}

          <AgendaColuna nome="Avisos de proventos" cor="#d8b4fe" total={avisosProventos.length}
            icone={<Coins size={13} style={{ color: '#d8b4fe' }} />}>
            {avisosProventos.map(l => (
              <PostItAgenda key={l.id} id={l.id} cor="#d8b4fe" pino="#a855f7" data={l.data}>
                <p className="text-[13px] leading-snug whitespace-pre-wrap break-words">{l.descricao}</p>
                <button type="button" title="Excluir aviso" onClick={() => setLembreteExcluindo(l)}
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Trash2 size={13} />
                </button>
              </PostItAgenda>
            ))}
          </AgendaColuna>

          <AgendaColuna nome="Eventos B3" cor="#93c5fd" total={eventosB3.length} carregando={loadingB3}
            icone={<Building2 size={13} style={{ color: '#93c5fd' }} />}>
            {eventosB3.map(ev => (
              <PostItAgenda key={ev.id} id={ev.id} cor="#93c5fd" pino="#3b82f6" data={ev.data}>
                {ev.ticker && <p className="text-[12px] font-bold uppercase tracking-wide">{ev.ticker}</p>}
                <p className="text-[14px] leading-snug">{ev.titulo}</p>
              </PostItAgenda>
            ))}
          </AgendaColuna>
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
