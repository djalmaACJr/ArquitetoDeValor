import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMurais } from '../hooks/useMurais'
import { useOrdemReordenavel } from '../hooks/useOrdemReordenavel'
import { usePreferenciasOrdemQuadros } from '../hooks/usePreferenciasOrdemQuadros'
import { DrawerMural } from '../components/murais/DrawerMural'
import CampoBusca from '../components/murais/CampoBusca'
import ResultadosBusca from '../components/murais/ResultadosBusca'
import { Toast, ModalExcluir } from '../components/ui/shared'
import LoadingMascote from '../components/ui/LoadingMascote'
import { hashId } from '../lib/muralEstilo'
import type { Mural } from '../types'

const CORES_MINI = ['#fef08a', '#86efac', '#93c5fd', '#fca5a5', '#fdba74', '#d8b4fe', '#f9a8d4']

// Pré-visualização gráfica do board (colunas + post-its em miniatura) — o
// card da lista passa a parecer de fato um mural, não um card genérico de
// texto. 3 colunas, 1-2 notas por coluna, cor/altura determinísticas pelo
// id do mural.
function MiniMural({ id }: { id: string }) {
  const h = hashId(id)
  return (
    <div data-mural="mini" className="flex items-end gap-1 h-9 mb-3">
      {[0, 1, 2].map(c => {
        const notas = 1 + ((h >> (c * 4)) % 2)
        return (
          <div key={c} data-mural="mini-coluna" className="flex-1 h-full rounded-md border border-white/5 bg-white/[0.04] flex flex-col items-center justify-end gap-[3px] p-[3px]">
            {Array.from({ length: notas }, (_, n) => (
              <div key={n} className="w-full rounded-[2px] flex-shrink-0"
                style={{
                  height: 5 + ((h >> (c * 6 + n * 3)) % 3) * 2,
                  background: CORES_MINI[(h + c * 7 + n * 13) % CORES_MINI.length],
                }} />
            ))}
          </div>
        )
      })}
    </div>
  )
}

// Mesma ideia pro card fixo da Agenda — 4 colunas fixas (Atrasados/Hoje/
// Próximos/Concluídos), cores combinando com o significado de cada status
// (ver MuralAgendaPage), não aleatórias.
function MiniMuralAgenda() {
  const cores = ['#fca5a5', '#fdba74', '#93c5fd', '#86efac']
  return (
    <div data-mural="mini" className="flex items-end gap-1 h-9 mb-3">
      {cores.map((cor, i) => (
        <div key={i} data-mural="mini-coluna" className="flex-1 h-full rounded-md border border-white/5 bg-white/[0.04] flex items-end justify-center p-[3px]">
          <div className="w-full rounded-[2px]" style={{ height: i % 2 === 0 ? 9 : 15, background: cor }} />
        </div>
      ))}
    </div>
  )
}

export default function MuraisPage() {
  const { murais, loading, criar, editar, excluir } = useMurais()
  const navigate = useNavigate()

  const [drawerAberto, setDrawerAberto] = useState(false)
  const [editando,     setEditando]     = useState<Mural | null>(null)
  const [excluindo,    setExcluindo]    = useState<Mural | null>(null)
  const [salvandoExclusao, setSalvandoExclusao] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const buscando = busca.trim() !== ''

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  function abrirNovo() { setEditando(null); setDrawerAberto(true) }
  function abrirEditar(m: Mural, e: React.MouseEvent) { e.stopPropagation(); setEditando(m); setDrawerAberto(true) }
  function abrirExcluir(m: Mural, e: React.MouseEvent) { e.stopPropagation(); setExcluindo(m) }

  async function onSalvar(payload: { nome: string; descricao: string | null }, id?: string) {
    const res = id ? await editar(id, payload) : await criar(payload.nome, payload.descricao)
    if (res.ok) showToast(id ? 'Mural atualizado!' : 'Mural criado!')
    return { ok: res.ok, erro: res.erro }
  }

  async function confirmarExclusao() {
    if (!excluindo) return
    setSalvandoExclusao(true)
    const res = await excluir(excluindo.id)
    setSalvandoExclusao(false)
    if (res.ok) showToast('Mural excluído.')
    else showToast(res.erro ?? 'Erro ao excluir')
    setExcluindo(null)
  }

  // Ordem dos cards (Agenda incluída) — arrastável pelo card inteiro, salva em
  // usuarios.ordem_quadros. Mural novo entra no fim.
  const { blob: ordemDb, salvar: salvarOrdem } = usePreferenciasOrdemQuadros()
  const { ordem, dragHandleProps, dropTargetProps, dropTargetOutlineClass } = useOrdemReordenavel(
    'arqvalor:murais', ['agenda', ...murais.map(m => m.id)],
    { valorRemoto: ordemDb.murais ?? null, aoMudar: nova => salvarOrdem('murais', nova) },
  )
  const arrasteCard = (chave: string) => ({
    'data-quadro-arrastavel': true, ...dragHandleProps(chave), ...dropTargetProps(chave),
  })

  if (loading) return <LoadingMascote fullPage />

  return (
    <div className="p-5">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div>
          <h1 className="text-[22px] font-bold text-white">Murais</h1>
          <p className="text-[14px] mt-0.5" style={{ color: '#8b92a8' }}>
            Notas estilo post-it organizadas em quadros kanban
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar nas notas…" />
          <button onClick={abrirNovo}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-av-green font-semibold text-[15px] hover:bg-av-green/90 transition-colors"
            style={{ color: '#0a0f1a' }}>
            <Plus size={15} /> Novo mural
          </button>
        </div>
      </div>

      <Toast msg={toast} />

      {buscando && <ResultadosBusca termo={busca.trim()} murais={murais} />}

      <div className={buscando ? 'hidden' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'}>
        {ordem.map(chave => {
          if (chave === 'agenda') return (
            <div key={chave} {...arrasteCard(chave)} onClick={() => navigate('/murais/agenda')}
              className={`group relative cursor-pointer rounded-xl border border-white/10 bg-white/[0.03] p-4
                hover:border-white/25 hover:-translate-y-0.5 transition-all ${dropTargetOutlineClass(chave)}`}>
              <div data-mural="fita" className="absolute -top-1.5 left-6 w-10 h-4 rounded-sm shadow-sm -rotate-6 pointer-events-none"
                style={{ background: 'rgba(240,180,41,0.55)' }} />
              <MiniMuralAgenda />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Bell size={14} style={{ color: '#f0b429' }} />
                    <p className="text-[16px] font-semibold truncate" style={{ color: '#e8eaf0' }}>Agenda</p>
                    <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full flex-shrink-0"
                      style={{ color: '#8b92a8', background: 'rgba(255,255,255,0.07)' }}>
                      Automático
                    </span>
                  </div>
                  <p className="text-[14px] mt-1" style={{ color: '#8b92a8' }}>
                    Lembretes da agenda, sempre em dia
                  </p>
                </div>
              </div>
            </div>
          )
          const m = murais.find(x => x.id === chave)
          return m && (
            <div key={m.id} {...arrasteCard(m.id)} onClick={() => navigate(`/murais/${m.id}`)}
              className={`group relative cursor-pointer rounded-xl border border-white/10 bg-white/[0.03] p-4
                hover:border-white/25 hover:-translate-y-0.5 transition-all ${dropTargetOutlineClass(m.id)}`}>
              {/* Fita adesiva — mesmo acento visual do board, aqui só decorativo */}
              <div data-mural="fita" className="absolute -top-1.5 left-6 w-10 h-4 rounded-sm shadow-sm -rotate-6 pointer-events-none"
                style={{ background: 'rgba(232,220,180,0.7)' }} />
              <MiniMural id={m.id} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold truncate" style={{ color: '#e8eaf0' }}>{m.nome}</p>
                  {m.descricao && (
                    <p className="text-[14px] mt-1 line-clamp-2" style={{ color: '#8b92a8' }}>{m.descricao}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                  <button onClick={e => abrirEditar(m, e)} title="Editar"
                    className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-white/10" style={{ color: '#8b92a8' }}>
                    <Pencil size={13} />
                  </button>
                  <button onClick={e => abrirExcluir(m, e)} title="Excluir"
                    className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-white/10 text-red-400">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {!buscando && murais.length === 0 && (
        <p className="text-[14px] mt-4" style={{ color: '#8b92a8' }}>
          Nenhum mural seu ainda. Crie o primeiro para organizar suas notas.
        </p>
      )}

      <DrawerMural open={drawerAberto} mural={editando} onClose={() => setDrawerAberto(false)} onSalvar={onSalvar} />

      {excluindo && (
        <ModalExcluir nome={excluindo.nome} mensagem="As colunas e notas desse mural também serão excluídas."
          onConfirmar={confirmarExclusao} onCancelar={() => setExcluindo(null)} salvando={salvandoExclusao} />
      )}
    </div>
  )
}
