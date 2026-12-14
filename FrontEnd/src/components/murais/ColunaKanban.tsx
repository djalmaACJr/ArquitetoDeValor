import { useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, MoreVertical, Plus } from 'lucide-react'
import { NotaCard } from './NotaCard'
import { arrastarPonteiro } from '../../lib/arrastarPonteiro'
import type { MuralColuna, MuralNota } from '../../types'
import type { EditarNotaInput } from '../../hooks/useMurais'

export const LARGURA_COLUNA = 280
const LARGURA_COLUNA_MIN = 220, LARGURA_COLUNA_MAX = 2000

export function ColunaKanban({
  coluna,
  notas,
  notaRecemCriadaId,
  largura,
  onRedimensionar,
  onNovaNota,
  onSalvarNota,
  onExcluirNota,
  onEditarColuna,
  onExcluirColuna,
  onSelecionarTextoNota,
  onRegistrarNotaAtiva,
}: {
  coluna: MuralColuna
  notas: MuralNota[]
  notaRecemCriadaId: string | null
  /** Largura escolhida arrastando a borda; as notas que couberem ficam lado a lado. */
  largura: number
  onRedimensionar: (largura: number) => void
  onNovaNota: () => void
  onSalvarNota: (notaId: string, payload: EditarNotaInput) => Promise<{ ok: boolean; erro: string | null }>
  onExcluirNota: (nota: MuralNota) => void
  onEditarColuna: () => void
  onExcluirColuna: () => void
  onSelecionarTextoNota?: (texto: string) => void
  onRegistrarNotaAtiva?: (handle: import('../../lib/notaAtiva').NotaAtivaHandle | null) => void
}) {
  // A própria coluna é um item arrastável (reordena o mural) — id próprio,
  // `data.type: 'coluna'` pro handleDragEnd (MuralDetalhePage) saber com
  // certeza o que está sendo arrastado/sobre o que, mesmo quando o `over`
  // detectado pelo dnd-kit cai numa nota de outra coluna.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: coluna.id, data: { type: 'coluna' } })

  // Dropzone PRÓPRIA pra "soltar a nota no espaço vazio da coluna" — id
  // diferente do da coluna (o id da coluna já está ocupado pelo
  // useSortable acima, que serve só pra reordenar colunas entre si; usar o
  // mesmo id pros dois papéis fazia a nota arrastada nunca conseguir sair
  // da própria coluna, porque o `over` resolvido virava sempre o registro
  // de reordenação de coluna, não um alvo de nota).
  const { setNodeRef: setDropRef } = useDroppable({
    id: `${coluna.id}__drop`,
    data: { type: 'coluna-drop', colunaId: coluna.id },
  })

  const [menuAberto, setMenuAberto] = useState(false)

  // Largura durante o arrasto da borda; só é salva ao soltar.
  const [arrasto, setArrasto] = useState<number | null>(null)

  function iniciarRedimensionamento(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    e.stopPropagation()
    const inicioX = e.clientX
    // Parte da largura na tela (no celular ela é limitada pelo quadro).
    const inicio = e.currentTarget.parentElement?.offsetWidth ?? largura
    let atual: number | null = null
    arrastarPonteiro(
      ev => {
        atual = Math.round(Math.min(LARGURA_COLUNA_MAX, Math.max(LARGURA_COLUNA_MIN, inicio + ev.clientX - inicioX)))
        setArrasto(atual)
      },
      () => {
        setArrasto(null)
        if (atual !== null) onRedimensionar(atual)
      },
    )
  }

  const style = {
    width: arrasto ?? largura,
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 30 : undefined,
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.1)',
    boxShadow: '0 6px 16px rgba(0,0,0,0.25)',
  }

  return (
    <div ref={setNodeRef} style={style} data-mural="coluna" className="relative flex flex-col max-w-full max-h-[75vh] flex-shrink-0 rounded-xl">

      {/* Fita adesiva — "prende" a coluna no mural, cor do acento quando tem */}
      <div data-mural="fita" className="absolute -top-2 left-7 w-14 h-5 rounded-sm shadow-sm -rotate-6 pointer-events-none"
        style={{ background: coluna.cor ? `${coluna.cor}cc` : 'rgba(232,220,180,0.75)' }} />

      <div className="flex items-center justify-between gap-1.5 px-2.5 pt-4 pb-2.5">
        {/* Alça de arrasto: ícone, nome e contagem. Só com o mouse. */}
        <div title="Arrastar coluna" {...attributes}
          onPointerDown={e => { if (e.pointerType === 'mouse') listeners?.onPointerDown(e) }}
          className="flex flex-1 items-center gap-1.5 min-w-0 cursor-grab active:cursor-grabbing select-none">
          <span className="w-6 h-6 flex-shrink-0 flex items-center justify-center" style={{ color: '#8b92a8' }}>
            <GripVertical size={14} />
          </span>
          <p className="text-[15px] font-semibold truncate" style={{ color: '#e8eaf0' }}>{coluna.nome}</p>
          <span className="text-[12px] flex-shrink-0 px-1.5 py-0.5 rounded-full" style={{ color: '#8b92a8', background: 'rgba(255,255,255,0.07)' }}>
            {notas.length}
          </span>
        </div>
        <div className="relative flex-shrink-0">
          <button type="button" onClick={() => setMenuAberto(v => !v)} aria-label="Opções da coluna"
            className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10" style={{ color: '#8b92a8' }}>
            <MoreVertical size={14} />
          </button>
          {menuAberto && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuAberto(false)} />
              <div className="absolute right-0 top-7 z-20 min-w-[170px] bg-[#1a1f2e] border border-white/10 rounded-lg shadow-xl overflow-hidden">
                <button type="button" onClick={() => { setMenuAberto(false); onEditarColuna() }}
                  className="w-full text-left px-3 py-2 text-[14px] hover:bg-white/5" style={{ color: '#e8eaf0' }}>
                  Editar coluna
                </button>
                <button type="button" onClick={() => { setMenuAberto(false); onExcluirColuna() }}
                  className="w-full text-left px-3 py-2 text-[14px] hover:bg-white/5 text-red-400">
                  Excluir coluna
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div ref={setDropRef} className="flex-1 min-h-[80px] p-2.5 overflow-y-auto overflow-x-visible flex flex-wrap items-start content-start gap-3">
        <SortableContext items={notas.map(n => n.id)} strategy={rectSortingStrategy}>
          {notas.map(nota => (
            <NotaCard
              key={nota.id}
              nota={nota}
              autoEditar={nota.id === notaRecemCriadaId}
              onSalvar={payload => onSalvarNota(nota.id, payload)}
              onExcluir={() => onExcluirNota(nota)}
              onSelecionarTexto={onSelecionarTextoNota}
              onRegistrarAtivo={onRegistrarNotaAtiva}
            />
          ))}
        </SortableContext>
      </div>

      <button type="button" onClick={onNovaNota}
        className="flex items-center justify-center gap-1.5 px-3 py-2.5 text-[13px] font-medium border-t border-white/10 hover:bg-white/5 transition-colors rounded-b-xl"
        style={{ color: '#8b92a8' }}>
        <Plus size={14} /> Nova nota
      </button>

      <div onPointerDown={iniciarRedimensionamento} onDoubleClick={() => onRedimensionar(LARGURA_COLUNA)}
        title="Arraste para ajustar a largura (duplo clique volta ao padrão)"
        className="absolute top-3 bottom-3 -right-1.5 z-10 w-3 rounded-full cursor-col-resize touch-none hover:bg-white/20" />
    </div>
  )
}
