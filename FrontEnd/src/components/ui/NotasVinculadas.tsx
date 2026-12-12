import { useState } from 'react'
import { StickyNote, Trash2 } from 'lucide-react'
import { useNotasVinculadas, type FiltroNotasVinculadas, type EditarNotaInput } from '../../hooks/useMurais'
import type { MuralNota } from '../../types'

// Preto ou branco conforme o brilho da cor de fundo — mesma heurística já
// usada em NotaCard.tsx/NotasRapidasFlutuante.tsx.
function corTexto(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminancia > 0.6 ? '#1a1f2e' : '#ffffff'
}

function ItemNota({ nota, onSalvar, onExcluir }: {
  nota: MuralNota
  onSalvar: (payload: EditarNotaInput) => Promise<unknown>
  onExcluir: () => void
}) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(nota.texto)
  const cor = corTexto(nota.cor)

  async function salvar() {
    setEditando(false)
    const t = texto.trim()
    if (!t || t === nota.texto) { setTexto(nota.texto); return }
    const res = await onSalvar({ texto: t })
    if (!(res as { ok: boolean }).ok) setTexto(nota.texto)
  }
  function cancelar() { setTexto(nota.texto); setEditando(false) }

  return (
    <div className="relative rounded-lg shadow-sm select-none" style={{ background: nota.cor }}>
      <div className="p-2.5">
        {editando ? (
          <textarea
            autoFocus
            value={texto}
            onChange={e => setTexto(e.target.value)}
            onFocus={e => e.target.select()}
            onKeyDown={e => {
              if (e.key === 'Escape') { e.preventDefault(); cancelar() }
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void salvar() }
            }}
            onBlur={() => void salvar()}
            maxLength={2000}
            rows={3}
            className="w-full bg-transparent resize-none outline-none text-[13px] leading-snug"
            style={{ color: cor }}
          />
        ) : (
          <p
            onClick={() => setEditando(true)}
            title="Clique para editar"
            className="text-[13px] leading-snug whitespace-pre-wrap break-words cursor-text min-h-[20px]"
            style={{ color: cor }}>
            {nota.texto}
          </p>
        )}
      </div>
      <div className="flex items-center justify-end px-1.5 pb-1.5">
        <button type="button" title="Excluir nota" tabIndex={-1}
          onMouseDown={e => { e.preventDefault(); onExcluir() }}
          className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10">
          <Trash2 size={13} style={{ color: cor }} />
        </button>
      </div>
    </div>
  )
}

interface Props extends FiltroNotasVinculadas {
  titulo?: string
  className?: string
}

// Lista as notas já salvas (via BotaoNotaMural) direto na página do
// ativo/objetivo, sem precisar abrir o mural "B3"/"Objetivos" — some
// sozinho quando não há nenhuma nota ainda.
export default function NotasVinculadas({ titulo = 'Notas', className, ...filtro }: Props) {
  const { notas, loading, editar, excluir } = useNotasVinculadas(filtro)

  if (loading || notas.length === 0) return null

  return (
    <div className={className ?? 'space-y-2'}>
      <div className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: '#8b92a8' }}>
        <StickyNote size={13} style={{ color: '#f0cf5a' }} /> {titulo}
      </div>
      <div className="space-y-2">
        {notas.map(nota => (
          <ItemNota
            key={nota.id}
            nota={nota}
            onSalvar={payload => editar(nota.id, payload)}
            onExcluir={() => void excluir(nota.id)}
          />
        ))}
      </div>
    </div>
  )
}
