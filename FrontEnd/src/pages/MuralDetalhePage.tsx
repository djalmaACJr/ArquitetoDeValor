import { useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors, type DragStartEvent, type DragEndEvent, closestCenter, rectIntersection, type CollisionDetection } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { useMuralDetalhe } from '../hooks/useMurais'
import { usePreferenciasOrdemQuadros } from '../hooks/usePreferenciasOrdemQuadros'
import { ColunaKanban, LARGURA_COLUNA } from '../components/murais/ColunaKanban'
import { NotaCardPreview } from '../components/murais/NotaCard'
import { DrawerMural } from '../components/murais/DrawerMural'
import { DrawerColuna } from '../components/murais/DrawerColuna'
import CampoBusca from '../components/murais/CampoBusca'
import { notaContem } from '../lib/tabelaNota'
import CalculadoraFlutuante from '../components/murais/CalculadoraFlutuante'
import { Toast, ModalExcluir } from '../components/ui/shared'
import LoadingMascote from '../components/ui/LoadingMascote'
import { FUNDO_MURAL } from '../lib/muralEstilo'
import type { NotaAtivaHandle } from '../lib/notaAtiva'
import type { MuralColuna, MuralDetalhe, MuralNota } from '../types'
import type { EditarNotaInput } from '../hooks/useMurais'

function colunaDaNota(mural: MuralDetalhe, notaId: string) {
  return mural.colunas.find(c => c.notas.some(n => n.id === notaId))
}

/** Começo do texto, em uma linha, para identificar a nota na confirmação. */
function resumoNota(texto: string): string {
  const linha = texto.replace(/~\d+|[|\s]+/g, ' ').replace(/\s+/g, ' ').trim()
  return linha.length > 40 ? `${linha.slice(0, 40).trimEnd()}…` : linha
}

// Arrastando uma coluna, só outras colunas são alvo. Sem o filtro, o alvo
// detectado era uma nota ou a área de notas (inclusive a da própria coluna
// arrastada), e a coluna voltava pro lugar.
const detectarAlvo: CollisionDetection = args =>
  args.active.data.current?.type === 'coluna'
    ? closestCenter({ ...args, droppableContainers: args.droppableContainers.filter(c => c.data.current?.type === 'coluna') })
    : rectIntersection(args)

export default function MuralDetalhePage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const {
    mural, loading,
    editarMural,
    criarColuna, editarColuna, excluirColuna,
    criarNota, editarNota, excluirNota,
    moverNota, reordenarColunas,
  } = useMuralDetalhe(id ?? null)

  // Busca só neste mural. Vindo da busca geral, já chega preenchida.
  const estado = useLocation().state as { busca?: string } | null
  const [busca, setBusca] = useState(estado?.busca ?? '')
  const buscando = busca.trim() !== ''

  // Largura de cada coluna ("id:px"), preferência de tela junto das demais em ordem_quadros.
  const { blob: preferencias, salvar: salvarPreferencia } = usePreferenciasOrdemQuadros()
  const largurasColunas = new Map((preferencias['mural-largura-colunas'] ?? []).map(item => {
    const [colunaId, px] = item.split(':')
    return [colunaId, Number(px)] as const
  }))
  function redimensionarColuna(colunaId: string, px: number) {
    const novas = new Map(largurasColunas).set(colunaId, px)
    salvarPreferencia('mural-largura-colunas', [...novas].map(([i, l]) => `${i}:${l}`))
  }

  // Mural (editar nome/descrição)
  const [drawerMuralAberto, setDrawerMuralAberto] = useState(false)

  // Coluna
  const [drawerColunaAberto, setDrawerColunaAberto] = useState(false)
  const [colunaEditando, setColunaEditando] = useState<MuralColuna | null>(null)
  const [colunaExcluindo, setColunaExcluindo] = useState<MuralColuna | null>(null)

  // Nota — sem drawer: criada já no board, em edição; demais campos são
  // ícones de opção dentro do próprio post-it (ver NotaCard).
  const [notaRecemCriadaId, setNotaRecemCriadaId] = useState<string | null>(null)
  const [notaExcluindo, setNotaExcluindo] = useState<MuralNota | null>(null)

  const [salvandoExclusao, setSalvandoExclusao] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const [notaArrastada, setNotaArrastada] = useState<MuralNota | null>(null)

  // Calculadora flutuante: a nota em edição se registra aqui (via
  // ColunaKanban → NotaCard) pra receber de volta o cálculo+resultado; a
  // seleção de texto dentro de uma nota alimenta a calculadora.
  const notaAtivaRef = useRef<NotaAtivaHandle | null>(null)
  const [temNotaAtiva, setTemNotaAtiva] = useState(false)
  const [expressaoRecebida, setExpressaoRecebida] = useState<{ texto: string } | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  )

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  function handleEnviarParaNota(texto: string) {
    if (!notaAtivaRef.current) { showToast('Abra uma nota para enviar o cálculo.'); return }
    notaAtivaRef.current.inserir(texto)
  }

  function handleDragStart(event: DragStartEvent) {
    if (event.active.data.current?.type !== 'nota') return
    const notaId = String(event.active.id)
    for (const col of mural?.colunas ?? []) {
      const achada = col.notas.find(n => n.id === notaId)
      if (achada) { setNotaArrastada(achada); return }
    }
  }

  async function onSalvarMural(payload: { nome: string; descricao: string | null }) {
    const res = await editarMural(payload)
    if (res.ok) showToast('Mural atualizado!')
    return { ok: res.ok, erro: res.erro }
  }

  function abrirNovaColuna() { setColunaEditando(null); setDrawerColunaAberto(true) }
  function abrirEditarColuna(c: MuralColuna) { setColunaEditando(c); setDrawerColunaAberto(true) }
  async function onSalvarColuna(payload: { nome: string; cor: string | null }, colunaId?: string) {
    const res = colunaId ? await editarColuna(colunaId, payload) : await criarColuna(payload.nome, payload.cor)
    if (res.ok) showToast(colunaId ? 'Coluna atualizada!' : 'Coluna criada!')
    return { ok: res.ok, erro: res.erro }
  }
  async function confirmarExclusaoColuna() {
    if (!colunaExcluindo) return
    setSalvandoExclusao(true)
    const res = await excluirColuna(colunaExcluindo.id)
    setSalvandoExclusao(false)
    if (res.ok) showToast('Coluna excluída.')
    else showToast(res.erro ?? 'Erro ao excluir')
    setColunaExcluindo(null)
  }
  // Nota nova nasce direto no quadro, já em edição (sem modal) — o texto
  // placeholder some assim que o usuário começa a digitar.
  async function criarNovaNotaInline(colunaId: string) {
    setBusca('') // senão a nota nova sumiria do filtro ao ser salva
    const res = await criarNota(colunaId, { texto: 'Nova nota' })
    if (res.ok && res.dados) setNotaRecemCriadaId(res.dados.id)
    else showToast(res.erro ?? 'Erro ao criar nota')
  }
  async function onSalvarCampoNota(notaId: string, payload: EditarNotaInput) {
    const res = await editarNota(notaId, payload)
    if (!res.ok) showToast(res.erro ?? 'Erro ao salvar nota')
    return { ok: res.ok, erro: res.erro }
  }
  async function confirmarExclusaoNota() {
    if (!notaExcluindo) return
    setSalvandoExclusao(true)
    const res = await excluirNota(notaExcluindo.id)
    setSalvandoExclusao(false)
    if (res.ok) showToast('Nota excluída.')
    else showToast(res.erro ?? 'Erro ao excluir')
    setNotaExcluindo(null)
  }

  // Arrastar uma coluna inteira reordena o mural; arrastar uma nota move/
  // reordena ela entre colunas — mesmo DndContext, distinguidos por
  // `active.data.current.type`. Para coluna, `over` é sempre outra coluna
  // (ver `detectarAlvo`).
  async function handleDragEnd(event: DragEndEvent) {
    setNotaArrastada(null)
    const { active, over } = event
    if (!over || !mural || active.id === over.id) return

    if (active.data.current?.type === 'coluna') {
      const ordemAtual = [...mural.colunas].sort((a, b) => a.ordem - b.ordem).map(c => c.id)
      const de  = ordemAtual.indexOf(String(active.id))
      const para = ordemAtual.indexOf(String(over.id))
      if (de === -1 || para === -1 || de === para) return
      const res = await reordenarColunas(arrayMove(ordemAtual, de, para))
      if (!res.ok) showToast(res.erro ?? 'Erro ao reordenar colunas')
      return
    }

    const notaId = String(active.id)
    const origem = colunaDaNota(mural, notaId)
    if (!origem) return

    let destinoId: string
    let ordem: number

    if (over.data.current?.type === 'coluna-drop' || over.data.current?.type === 'coluna') {
      // Tipo 'coluna-drop' é a zona de notas da coluna; tipo 'coluna' é o
      // próprio registro de reordenação de colunas (over.id já É o id da
      // coluna nesse caso) — o dnd-kit pode resolver pra qualquer um dos
      // dois quando a nota está sendo solta sobre uma coluna sem passar
      // bem em cima de outra nota, então os dois contam como "soltar no
      // fim da coluna".
      destinoId = over.data.current.type === 'coluna-drop' ? String(over.data.current.colunaId) : String(over.id)
      const colunaAlvo = mural.colunas.find(c => c.id === destinoId)
      if (!colunaAlvo) return
      ordem = destinoId === origem.id ? colunaAlvo.notas.length - 1 : colunaAlvo.notas.length
    } else if (over.data.current?.type === 'nota') {
      const destino = colunaDaNota(mural, String(over.id))
      if (!destino) return
      destinoId = destino.id
      ordem = destino.notas.findIndex(n => n.id === over.id)
    } else {
      return
    }

    const ordemAtual = origem.notas.findIndex(n => n.id === notaId)
    if (destinoId === origem.id && ordem === ordemAtual) return

    const res = await moverNota(notaId, destinoId, Math.max(0, ordem))
    if (!res.ok) showToast(res.erro ?? 'Erro ao mover nota')
  }

  if (loading) return <LoadingMascote fullPage />
  if (!mural) return (
    <div className="p-5">
      <p className="text-[15px]" style={{ color: '#8b92a8' }}>Mural não encontrado.</p>
    </div>
  )

  const colunasOrdenadas = [...mural.colunas].sort((a, b) => a.ordem - b.ordem)

  return (
    <div className="p-5 flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={() => navigate('/murais')} title="Voltar"
            className="w-8 h-8 rounded-lg border border-white/10 flex items-center justify-center hover:border-white/25 flex-shrink-0">
            <ArrowLeft size={15} style={{ color: '#8b92a8' }} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[20px] font-bold text-white truncate">{mural.nome}</h1>
              <button onClick={() => setDrawerMuralAberto(true)} title="Editar mural"
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10 flex-shrink-0">
                <Pencil size={12} style={{ color: '#8b92a8' }} />
              </button>
            </div>
            {mural.descricao && (
              <p className="text-[13px] truncate" style={{ color: '#8b92a8' }}>{mural.descricao}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
        {buscando && (
          <span className="text-[13px]" style={{ color: '#8b92a8' }} role="status">
            {mural.colunas.reduce((s, c) => s + c.notas.filter(n => notaContem(n.texto, busca)).length, 0)} encontrada(s)
          </span>
        )}
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar neste mural…" />
        <button onClick={abrirNovaColuna}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[14px] font-medium
            bg-av-green/15 border border-av-green/30 text-av-green hover:bg-av-green/25 transition-all flex-shrink-0">
          <Plus size={15} /> Nova coluna
        </button>
        </div>
      </div>

      <Toast msg={toast} />

      {colunasOrdenadas.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center flex-1 rounded-2xl" style={FUNDO_MURAL} data-mural="quadro">
          <p className="text-[15px]" style={{ color: '#e8d9c3' }}>
            Nenhuma coluna ainda. Crie a primeira (ex.: "A fazer", "Em andamento", "Feito").
          </p>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={detectarAlvo} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={() => setNotaArrastada(null)}>
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden rounded-2xl p-4" style={FUNDO_MURAL} data-mural="quadro">
            <div className="flex flex-wrap items-start gap-4 pb-2">
              <SortableContext items={colunasOrdenadas.map(c => c.id)} strategy={rectSortingStrategy}>
                {colunasOrdenadas.map(coluna => (
                  <ColunaKanban
                    key={coluna.id}
                    coluna={coluna}
                    notas={buscando ? coluna.notas.filter(n => notaContem(n.texto, busca)) : coluna.notas}
                    notaRecemCriadaId={notaRecemCriadaId}
                    largura={largurasColunas.get(coluna.id) || LARGURA_COLUNA}
                    onRedimensionar={px => redimensionarColuna(coluna.id, px)}
                    onNovaNota={() => criarNovaNotaInline(coluna.id)}
                    onSalvarNota={onSalvarCampoNota}
                    onExcluirNota={setNotaExcluindo}
                    onEditarColuna={() => abrirEditarColuna(coluna)}
                    onExcluirColuna={() => setColunaExcluindo(coluna)}
                    onSelecionarTextoNota={texto => setExpressaoRecebida({ texto })}
                    onRegistrarNotaAtiva={handle => { notaAtivaRef.current = handle; setTemNotaAtiva(!!handle) }}
                  />
                ))}
              </SortableContext>
            </div>
          </div>
          <DragOverlay>
            {notaArrastada && <NotaCardPreview nota={notaArrastada} />}
          </DragOverlay>
        </DndContext>
      )}

      <DrawerMural open={drawerMuralAberto} mural={mural} onClose={() => setDrawerMuralAberto(false)} onSalvar={onSalvarMural} />
      <DrawerColuna open={drawerColunaAberto} coluna={colunaEditando} onClose={() => setDrawerColunaAberto(false)} onSalvar={onSalvarColuna} />

      {colunaExcluindo && (
        <ModalExcluir nome={colunaExcluindo.nome} mensagem="As notas dessa coluna também serão excluídas."
          onConfirmar={confirmarExclusaoColuna} onCancelar={() => setColunaExcluindo(null)} salvando={salvandoExclusao} />
      )}
      {notaExcluindo && (
        <ModalExcluir nome={resumoNota(notaExcluindo.texto)} mensagem="A nota será excluída. Esta ação não pode ser desfeita." onConfirmar={confirmarExclusaoNota} onCancelar={() => setNotaExcluindo(null)} salvando={salvandoExclusao} />
      )}

      <CalculadoraFlutuante expressaoRecebida={expressaoRecebida} temNotaAtiva={temNotaAtiva} onEnviarParaNota={handleEnviarParaNota} />
    </div>
  )
}
