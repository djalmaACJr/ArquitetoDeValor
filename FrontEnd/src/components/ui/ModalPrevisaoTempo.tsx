import { useEffect, useState } from 'react'
import { X, CloudSun, Search } from 'lucide-react'
import type { LocalTempo } from '../../lib/previsaoTempo'
import { buscarCidades } from '../../lib/previsaoTempoRede'

interface Props {
  aberto: boolean
  atual: LocalTempo | null
  onEscolher: (l: LocalTempo | null) => void
  onFechar: () => void
}

// Escolha da cidade da previsão do tempo (Open-Meteo). Fica só neste aparelho.
export default function ModalPrevisaoTempo({ aberto, atual, onEscolher, onFechar }: Props) {
  const [busca, setBusca] = useState('')
  const [achadas, setAchadas] = useState<LocalTempo[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!aberto) return
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [aberto, onFechar])

  if (!aberto) return null

  async function procurar(e: React.FormEvent) {
    e.preventDefault()
    if (busca.trim().length < 2) { setErro('Digite pelo menos 2 letras.'); return }
    setBuscando(true); setErro(null)
    try { setAchadas(await buscarCidades(busca)) }
    catch (err) { setErro(err instanceof Error ? err.message : 'Erro na busca.'); setAchadas(null) }
    finally { setBuscando(false) }
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-[200]" onClick={onFechar} />
      <div role="dialog" aria-modal="true" aria-label="Previsão do tempo"
        className="fixed z-[201] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(460px,calc(100vw-32px))] max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <CloudSun size={16} style={{ color: 'var(--skin-acento, var(--av-green))' }} />
            <h2 className="text-[18px] font-semibold">Previsão do tempo</h2>
          </div>
          <button onClick={onFechar} aria-label="Fechar"
            className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center hover:border-[var(--text-muted)]">
            <X size={14} />
          </button>
        </div>
        <div className="p-5 flex flex-col gap-4">
          <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>
            Mostra na Agenda a previsão dos próximos 16 dias para a cidade escolhida. Só a localização da cidade é consultada (Open-Meteo); nada seu é enviado.
          </p>
          {atual && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] px-3 py-2">
              <span className="text-[15px]">Cidade atual: <b>{atual.nome}</b></span>
              <button type="button" onClick={() => { onEscolher(null); onFechar() }}
                className="text-[13px] underline-offset-2 hover:underline" style={{ color: 'var(--text-muted)' }}>Remover</button>
            </div>
          )}
          <form onSubmit={procurar} className="flex gap-2">
            <input value={busca} onChange={e => setBusca(e.target.value)} maxLength={80} autoFocus placeholder="Buscar cidade (ex.: Salvador)"
              aria-label="Cidade" className="flex-1 min-w-0 bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-[15px] outline-none focus:border-[var(--text-muted)]" />
            <button type="submit" disabled={buscando}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-[15px] font-semibold bg-av-green text-[#0a0f1a] disabled:opacity-60">
              <Search size={15} /> {buscando ? 'Buscando…' : 'Buscar'}
            </button>
          </form>
          {erro && <p role="alert" className="text-[14px] text-red-400">{erro}</p>}
          {achadas && achadas.length === 0 && <p className="text-[14px]" style={{ color: 'var(--text-muted)' }}>Nenhuma cidade encontrada. Confira o nome.</p>}
          {achadas && achadas.length > 0 && (
            <ul className="flex flex-col gap-1">
              {achadas.map(c => (
                <li key={`${c.lat},${c.lon}`}>
                  <button type="button" onClick={() => { onEscolher(c); onFechar() }}
                    className="w-full text-left px-3 py-2 rounded-lg text-[15px] hover:bg-[var(--tint-1)]">{c.nome}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  )
}
