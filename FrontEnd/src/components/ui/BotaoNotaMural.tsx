import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { StickyNote, X } from 'lucide-react'
import { usePainelFlutuante } from '../../hooks/usePainelFlutuante'
import { useAnexarNotaEmMural } from '../../hooks/useMurais'

interface Props {
  /** Nome do mural de destino (encontrado ou criado na hora) — ex.: "B3", "Objetivos". */
  muralNome: string
  /** Descrição usada só se o mural ainda não existir e precisar ser criado. */
  muralDescricao: string
  /** Ativo (ticker) ao qual a nota se refere — DetalheInvestimentoPage. */
  ativoId?: string
  /** Relatório de FII (inv_relatorios_fii) ao qual a nota se refere — CartaoAnaliseRelatorio. */
  relatorioId?: number
  /** Objetivo ao qual a nota se refere — ObjetivoDetalhe. */
  objetivoId?: string
  /** Legenda do popover, ex.: "Nota sobre MXRF11". */
  titulo?: string
  /** Rótulo do botão — padrão "Nota". */
  label?: string
  className?: string
}

// Botão pequeno que anexa uma nota a um mural "de destino" (encontrado ou
// criado na hora, ver useAnexarNotaEmMural), vinculada ao ativo, relatório
// e/ou objetivo da tela onde foi aberto. Usado na página do ativo, nos
// cartões de relatório e na página de detalhe de um objetivo — nunca no
// espaço de um agregado (murais é módulo 100% pessoal).
export default function BotaoNotaMural({
  muralNome, muralDescricao, ativoId, relatorioId, objetivoId, titulo, label = 'Notas', className,
}: Props) {
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const botaoRef = useRef<HTMLButtonElement>(null)
  const { painelRef, estiloPainel } = usePainelFlutuante(aberto, botaoRef)
  const { anexar } = useAnexarNotaEmMural()

  useEffect(() => {
    if (!aberto) return
    function aoClicarFora(e: MouseEvent) {
      const alvo = e.target as Node
      if (painelRef.current?.contains(alvo) || botaoRef.current?.contains(alvo)) return
      setAberto(false)
    }
    function aoTeclar(e: KeyboardEvent) { if (e.key === 'Escape') setAberto(false) }
    window.addEventListener('mousedown', aoClicarFora, true)
    window.addEventListener('keydown', aoTeclar)
    return () => {
      window.removeEventListener('mousedown', aoClicarFora, true)
      window.removeEventListener('keydown', aoTeclar)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto])

  async function salvar() {
    const t = texto.trim()
    if (!t) return
    setSalvando(true)
    setErro(null)
    const res = await anexar({
      muralNome, muralDescricao, texto: t,
      ativo_id: ativoId ?? null, relatorio_id: relatorioId ?? null, objetivo_id: objetivoId ?? null,
    })
    setSalvando(false)
    if (res.ok) { setTexto(''); setAberto(false) }
    else setErro(res.erro ?? 'Erro ao salvar a nota')
  }

  return (
    <>
      <button ref={botaoRef} type="button" onClick={() => setAberto(a => !a)}
        title={`Anexar nota ao mural "${muralNome}"`}
        className={className ?? 'flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 text-[13px] text-white hover:border-white/25'}>
        <StickyNote size={14} style={{ color: '#f0cf5a' }} /> {label}
      </button>

      {aberto && createPortal(
        <div ref={painelRef} className="fixed z-50 w-[270px] rounded-2xl border border-white/10 shadow-xl p-3"
          style={{ ...estiloPainel, background: '#141b2e' }}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12.5px] font-semibold flex items-center gap-1.5" style={{ color: '#e8eaf0' }}>
              <StickyNote size={13} style={{ color: '#f0cf5a' }} /> {titulo ?? 'Nova nota'}
            </span>
            <button type="button" onClick={() => setAberto(false)}
              className="w-5 h-5 rounded-md flex items-center justify-center hover:bg-white/10" style={{ color: '#8b92a8' }}>
              <X size={12} />
            </button>
          </div>
          <textarea autoFocus value={texto} onChange={e => setTexto(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void salvar() } }}
            placeholder="Escreva a nota..." maxLength={2000} rows={3}
            className="w-full bg-[#1a1f2e] border border-white/10 rounded-lg px-2 py-1.5 text-[13px] outline-none focus:border-av-green resize-none"
            style={{ color: '#e8eaf0' }} />
          {erro && <p className="text-[11.5px] mt-1" style={{ color: '#ff5c7a' }}>{erro}</p>}
          <button type="button" disabled={!texto.trim() || salvando} onClick={() => void salvar()}
            className="mt-1.5 w-full rounded-lg text-[13px] font-medium py-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#28354d]"
            style={{ background: '#1e2940', color: '#60a5fa', border: '1px solid rgba(255,255,255,0.08)' }}>
            {salvando ? 'Salvando…' : `Salvar no mural "${muralNome}"`}
          </button>
        </div>,
        document.body,
      )}
    </>
  )
}
