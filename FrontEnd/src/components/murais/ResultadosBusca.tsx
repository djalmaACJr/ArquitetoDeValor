import { useNavigate } from 'react-router-dom'
import { useBuscaNotas, type NotaEncontrada } from '../../hooks/useMurais'
import { useNotasRapidas } from '../../hooks/useNotasRapidas'
import { abrirNotas } from '../../lib/notasPainel'
import { notaContem } from '../../lib/tabelaNota'
import { corTexto } from '../../lib/muralEstilo'
import TextoNota from './TextoNota'
import type { Mural } from '../../types'

/** Notas de todos os murais e notas soltas que contêm o termo. */
export default function ResultadosBusca({ termo, murais }: { termo: string; murais: Mural[] }) {
  const navigate = useNavigate()
  const doMural = useBuscaNotas(termo, murais)
  const soltas = useNotasRapidas()
  const resultados: (Omit<NotaEncontrada, 'muralId'> & { muralId: string | null })[] = [
    ...doMural.notas,
    ...soltas.notas.filter(n => notaContem(n.texto, termo))
      .map(n => ({ id: n.id, texto: n.texto, cor: n.cor, onde: 'Nota solta', muralId: null })),
  ]
  const carregando = doMural.loading || soltas.loading
  const falhou = doMural.falhou || !!soltas.error

  return (
    <div>
      <p className="text-[13px] mb-3" style={{ color: '#8b92a8' }} role="status">
        {carregando ? 'Buscando…'
          : resultados.length === 0 ? 'Nenhuma nota encontrada.'
          : resultados.length === 1 ? '1 nota encontrada' : `${resultados.length} notas encontradas`}
        {falhou && ' (parte das notas não pôde ser carregada)'}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {resultados.map(r => (
          <div key={r.id} role="button" tabIndex={0}
            title={r.muralId ? 'Abrir o mural' : 'Abrir a nota'}
            onClick={e => r.muralId
              ? navigate(`/murais/${r.muralId}`, { state: { busca: termo } })
              : abrirNotas('lista', e.currentTarget, r.id)}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.click() }}
            className="rounded-sm shadow-lg p-3 flex flex-col gap-2 cursor-pointer hover:-translate-y-0.5 transition-transform"
            style={{ background: r.cor }}>
            <p className="text-[11px] font-semibold uppercase tracking-wide truncate opacity-70" style={{ color: corTexto(r.cor) }}>
              {r.onde}
            </p>
            <div className="max-h-40 overflow-hidden">
              <TextoNota texto={r.texto} cor={corTexto(r.cor)} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
