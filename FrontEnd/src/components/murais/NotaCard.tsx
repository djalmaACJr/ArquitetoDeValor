import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CalendarClock, Check, FileSearch, Link2, Palette, Pencil, Target, TrendingUp, Trash2, X } from 'lucide-react'
import { useLancamentos } from '../../hooks/useLancamentos'
import { useObjetivos } from '../../hooks/useObjetivos'
import { useInvestimentosAtivos } from '../../hooks/useInvestimentosAtivos'
import { MonthPicker } from '../ui/MonthPicker'
import { SearchableSelect } from '../ui/shared'
import { mesAtual, formatBRL, hojeLocal } from '../../lib/utils'
import { CORES_NOTA } from '../../lib/constants'
import type { MuralNota } from '../../types'
import type { EditarNotaInput } from '../../hooks/useMurais'

// Preto ou branco conforme o brilho da cor de fundo — mesma heurística
// (luminância perceptual) usada para decidir a cor do texto sobre a cor da
// categoria em outras telas do app.
function corTexto(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminancia > 0.6 ? '#1a1f2e' : '#ffffff'
}

function prazoFormatado(prazo: string): { texto: string; vencido: boolean } {
  const hoje = hojeLocal()
  const [ano, mes, dia] = prazo.split('-')
  return { texto: `${dia}/${mes}/${ano}`, vencido: prazo < hoje }
}

// "Desalinho" de post-it de verdade — leve rotação e cor do pino, ambos
// determinísticos pelo id (não pulam a cada re-render, cada nota sempre
// pende pro mesmo lado).
const CORES_PINO = ['#ef4444', '#3b82f6', '#eab308', '#22c55e', '#a855f7']
function hash(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return h
}
function angulo(id: string): number { return (hash(id) % 7) - 3 } // -3..+3 graus
function corPino(id: string): string { return CORES_PINO[hash(id) % CORES_PINO.length] }

type Popover = 'cor' | 'prazo' | 'transacao' | 'objetivo' | null

// Faixa de tamanho — espelha a constraint CHECK em murais_notas e a
// validação da Edge Function.
const LARGURA_MIN = 160, LARGURA_MAX = 360, LARGURA_PADRAO = 252
const ALTURA_MIN  = 100, ALTURA_MAX  = 480, ALTURA_PADRAO  = 150
function clamp(v: number, min: number, max: number) { return Math.min(max, Math.max(min, v)) }

// Post-it editado nele mesmo: o texto vira textarea ao tocar/clicar, e as
// opções (cor, prazo, vínculos, excluir) são ícones dentro do próprio card —
// sem drawer/modal pra nenhuma dessas ações.
export function NotaCard({
  nota,
  autoEditar,
  onSalvar,
  onExcluir,
  onSelecionarTexto,
  onRegistrarAtivo,
}: {
  nota:        MuralNota
  autoEditar?: boolean
  onSalvar:    (payload: EditarNotaInput) => Promise<{ ok: boolean; erro: string | null }>
  onExcluir:   () => void
  /** Texto selecionado na textarea desta nota — alimenta a calculadora flutuante. */
  onSelecionarTexto?: (texto: string) => void
  /** Enquanto a nota está em edição, registra um `inserir(texto)` que a calculadora
      flutuante usa pra devolver o cálculo pro ponto onde o cursor estava. */
  onRegistrarAtivo?: (handle: { inserir: (texto: string) => void } | null) => void
}) {
  // `data.type` deixa o handleDragEnd (MuralDetalhePage) distinguir arrastar
  // uma nota de arrastar a coluna inteira, mesmo quando o alvo detectado
  // pelo dnd-kit (`over`) é o elemento de uma nota dentro da coluna destino.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: nota.id, data: { type: 'nota' } })
  const cardRef = useRef<HTMLDivElement | null>(null)

  const [editando, setEditando] = useState(() => !!autoEditar)
  const [texto,    setTexto]    = useState(nota.texto)
  const [popover,  setPopover]  = useState<Popover>(null)
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null)
  const [tamanho,  setTamanho]  = useState({
    largura: nota.largura ?? LARGURA_PADRAO,
    altura:  nota.altura  ?? ALTURA_PADRAO,
  })
  const [redimensionando, setRedimensionando] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Resolve o ticker/nome do objetivo pra exibir no badge — só o id fica salvo na nota.
  const { ativos } = useInvestimentosAtivos()
  const tickerAtivo = nota.ativo_id ? ativos.find(a => a.id === nota.ativo_id)?.ticker ?? null : null
  const { objetivos } = useObjetivos()
  const nomeObjetivo = nota.objetivo_id ? objetivos.find(o => o.id === nota.objetivo_id)?.nome ?? null : null

  useEffect(() => {
    if (editando) { textareaRef.current?.focus(); textareaRef.current?.select() }
  }, [editando])

  // Enquanto a nota estiver em edição, é "a nota ativa" pra calculadora
  // flutuante do mural — ela registra aqui como inserir o resultado (no
  // ponto do cursor/seleção) e desregistra ao fechar a edição ou desmontar.
  useEffect(() => {
    if (!editando) { onRegistrarAtivo?.(null); return }
    onRegistrarAtivo?.({
      inserir: (texto: string) => {
        const el = textareaRef.current
        if (!el) { setTexto(t => t + texto); return }
        const inicio = el.selectionStart ?? el.value.length
        const fim = el.selectionEnd ?? inicio
        setTexto(t => t.slice(0, inicio) + texto + t.slice(fim))
        requestAnimationFrame(() => {
          el.focus()
          const pos = inicio + texto.length
          el.setSelectionRange(pos, pos)
        })
      },
    })
    return () => onRegistrarAtivo?.(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando])

  function handleSelecaoTexto() {
    const el = textareaRef.current
    if (!el) return
    const selecionado = el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
    if (selecionado) onSelecionarTexto?.(selecionado)
  }

  // Sincroniza com o servidor (ex.: outra aba redimensionou) sem brigar com
  // o arrasto em andamento, que já atualiza `tamanho` localmente sozinho.
  useEffect(() => {
    if (redimensionando) return
    setTamanho({ largura: nota.largura ?? LARGURA_PADRAO, altura: nota.altura ?? ALTURA_PADRAO })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nota.largura, nota.altura])

  const rot = angulo(nota.id)
  const style = {
    transform: [CSS.Transform.toString(transform), `rotate(${rot}deg)`].filter(Boolean).join(' '),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging || redimensionando ? 20 : undefined,
    width:  tamanho.largura,
    height: tamanho.altura,
  }

  // Redimensiona arrastando a alça no canto — não usa o `resize` nativo do
  // CSS (o grip embutido do navegador dispara no mesmo elemento que recebe
  // os listeners de drag do dnd-kit, e os dois gestos entrariam em conflito).
  // Salva só ao soltar (não a cada pixel), igual ao espírito do drag-and-drop.
  function iniciarRedimensionamento(e: React.PointerEvent) {
    e.stopPropagation()
    e.preventDefault()
    setRedimensionando(true)
    const inicioX = e.clientX, inicioY = e.clientY
    const inicioLargura = tamanho.largura, inicioAltura = tamanho.altura
    let largura = inicioLargura, altura = inicioAltura

    function mover(ev: PointerEvent) {
      // Arredonda: `clientX`/`clientY` podem vir fracionários (zoom do
      // navegador, escala de tela), e o backend exige largura/altura
      // inteiras — sem isso, o salvamento ao soltar era rejeitado (400) e a
      // nota ficava mostrando o tamanho arrastado sem nunca persistir.
      largura = Math.round(clamp(inicioLargura + (ev.clientX - inicioX), LARGURA_MIN, LARGURA_MAX))
      altura  = Math.round(clamp(inicioAltura  + (ev.clientY - inicioY), ALTURA_MIN,  ALTURA_MAX))
      setTamanho({ largura, altura })
    }
    function soltar() {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      setRedimensionando(false)
      if (largura !== nota.largura || altura !== nota.altura) void onSalvar({ largura, altura })
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  }

  const cor = corTexto(nota.cor)
  const prazo = nota.prazo ? prazoFormatado(nota.prazo) : null

  async function salvarTexto() {
    const t = texto.trim()
    setEditando(false)
    if (!t || t === nota.texto) { setTexto(nota.texto); return }
    const res = await onSalvar({ texto: t })
    if (!res.ok) setTexto(nota.texto)
  }

  function cancelarTexto() {
    setTexto(nota.texto)
    setEditando(false)
  }

  async function salvarCampo(payload: EditarNotaInput) {
    setPopover(null)
    await onSalvar(payload)
  }

  // O popover é renderizado via portal no <body> (abaixo) pra escapar do
  // `overflow-y-auto`/clipping da lista de notas da coluna e de ficar
  // pintado atrás da próxima nota — por isso a posição é calculada aqui a
  // partir do card, em vez de só `position: absolute` dentro dele.
  function abrirPopover(tipo: Exclude<Popover, null>) {
    setPopover(p => {
      if (p === tipo) return null
      const rect = cardRef.current?.getBoundingClientRect()
      if (rect) {
        const left = Math.min(rect.left, window.innerWidth - 216 - 16)
        setPopoverPos({ top: rect.bottom + 8, left: Math.max(8, left) })
      }
      return tipo
    })
  }

  return (
    <div ref={node => { setNodeRef(node); cardRef.current = node }} style={{ ...style, background: nota.cor }}
      className="group relative rounded-sm shadow-lg select-none flex flex-col"
      {...attributes} {...(editando ? {} : listeners)}>

      {/* Pino — só decoração */}
      <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full shadow-md pointer-events-none"
        style={{ background: `radial-gradient(circle at 30% 30%, #fff, ${corPino(nota.id)})` }} />

      {/* Conteúdo — tamanho do card é fixo (`tamanho`), então o texto rola
          aqui dentro em vez de forçar o post-it a crescer/encolher ao
          entrar em edição ou passar do espaço disponível. */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 pt-4">
        {editando ? (
          <textarea
            ref={textareaRef}
            value={texto}
            onChange={e => setTexto(e.target.value)}
            onSelect={handleSelecaoTexto}
            onPointerDown={e => e.stopPropagation()}
            onKeyDown={e => {
              if (e.key === 'Escape') { e.preventDefault(); cancelarTexto() }
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void salvarTexto() }
            }}
            onBlur={() => void salvarTexto()}
            maxLength={2000}
            className="w-full h-full bg-transparent resize-none outline-none text-[14px] leading-snug"
            style={{ color: cor }}
          />
        ) : (
          <p
            onDoubleClick={() => setEditando(true)}
            onPointerDown={e => e.stopPropagation()}
            title="Clique duas vezes para editar"
            className="text-[14px] leading-snug whitespace-pre-wrap break-words cursor-text min-h-[20px]"
            style={{ color: cor }}>
            {nota.texto}
          </p>
        )}

        {(prazo || nota.transacao_id || nota.objetivo_id || nota.ativo_id || nota.relatorio_id) && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {prazo && (
              <button type="button" onPointerDown={e => e.stopPropagation()} onClick={() => abrirPopover('prazo')}
                className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md"
                style={{ background: prazo.vencido ? 'rgba(220,38,38,0.85)' : 'rgba(0,0,0,0.15)', color: prazo.vencido ? '#fff' : cor }}>
                <CalendarClock size={11} /> {prazo.texto}
              </button>
            )}
            {nota.transacao_id && (
              <button type="button" onPointerDown={e => e.stopPropagation()} onClick={() => abrirPopover('transacao')}
                className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.15)', color: cor }}>
                <Link2 size={11} /> Lançamento
              </button>
            )}
            {nota.objetivo_id && (
              <button type="button" onPointerDown={e => e.stopPropagation()} onClick={() => abrirPopover('objetivo')}
                className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.15)', color: cor }}>
                <Target size={11} /> {nomeObjetivo ?? 'Objetivo'}
              </button>
            )}
            {nota.ativo_id && (
              <Link to={`/investimentos/ativos/${nota.ativo_id}`} onPointerDown={e => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.15)', color: cor }}>
                <TrendingUp size={11} /> {tickerAtivo ?? 'Ativo'}
              </Link>
            )}
            {nota.relatorio_id != null && (
              <Link to="/investimentos/relatorios" onPointerDown={e => e.stopPropagation()}
                className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.15)', color: cor }}>
                <FileSearch size={11} /> Relatório
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Opções — sempre ícones dentro do próprio post-it, reveladas ao passar o mouse (ou com foco, no toque) */}
      <div className="flex items-center gap-0.5 px-2 pb-1.5 pr-5 flex-shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
        onPointerDown={e => e.stopPropagation()}>
        <button type="button" title="Editar texto" onClick={() => setEditando(true)}
          className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10" style={{ color: cor }}>
          <Pencil size={13} />
        </button>
        <button type="button" title="Cor" onClick={() => abrirPopover('cor')}
          className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10" style={{ color: cor }}>
          <Palette size={13} />
        </button>
        {!prazo && (
          <button type="button" title="Prazo" onClick={() => abrirPopover('prazo')}
            className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10" style={{ color: cor }}>
            <CalendarClock size={13} />
          </button>
        )}
        {!nota.transacao_id && (
          <button type="button" title="Vincular lançamento" onClick={() => abrirPopover('transacao')}
            className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10" style={{ color: cor }}>
            <Link2 size={13} />
          </button>
        )}
        {!nota.objetivo_id && (
          <button type="button" title="Vincular objetivo" onClick={() => abrirPopover('objetivo')}
            className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10" style={{ color: cor }}>
            <Target size={13} />
          </button>
        )}
        <button type="button" title="Excluir nota" onClick={onExcluir}
          className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10 ml-auto" style={{ color: cor }}>
          <Trash2 size={13} />
        </button>
      </div>

      {/* Alça de redimensionar — canto inferior direito, listener próprio
          (não é o resize nativo do CSS, que conflitaria com o drag).
          Escondida durante o arrasto (o clone flutuante NotaCardPreview,
          renderizado pelo DragOverlay, é quem mostra o canto curvado). */}
      {!isDragging && (
        <div onPointerDown={iniciarRedimensionamento} title="Arrastar para redimensionar"
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize opacity-30 group-hover:opacity-70 hover:!opacity-100 transition-opacity"
          style={{
            background: `repeating-linear-gradient(135deg, ${cor} 0 1.5px, transparent 1.5px 4px)`,
            clipPath: 'polygon(100% 0, 100% 100%, 0 100%)',
          }} />
      )}

      {popover && popoverPos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPopover(null)} onPointerDown={e => e.stopPropagation()} />
          <div className="fixed z-50 w-[216px] bg-[#1a1f2e] border border-white/10 rounded-lg shadow-xl p-3"
            style={{ top: popoverPos.top, left: popoverPos.left }}
            onPointerDown={e => e.stopPropagation()}>
            {popover === 'cor' && (
              <div className="flex flex-wrap gap-1.5">
                {CORES_NOTA.map(c => (
                  <button key={c} type="button" onClick={() => void salvarCampo({ cor: c })} title={c}
                    style={{ background: c, borderColor: c.toLowerCase() === nota.cor.toLowerCase() ? '#fff' : 'transparent' }}
                    className="w-7 h-7 rounded-md border-2 flex items-center justify-center hover:scale-110 transition-transform">
                    {c.toLowerCase() === nota.cor.toLowerCase() && <Check size={12} className="text-black/70" />}
                  </button>
                ))}
              </div>
            )}
            {popover === 'prazo' && (
              <div className="space-y-2">
                <input type="date" autoFocus defaultValue={nota.prazo ?? ''}
                  onChange={e => void salvarCampo({ prazo: e.target.value || null })}
                  className="w-full bg-[#252d42] border border-white/10 rounded-lg px-2 py-1.5 text-[14px] outline-none focus:border-av-green"
                  style={{ color: '#e8eaf0', colorScheme: 'dark' }} />
                {nota.prazo && (
                  <button type="button" onClick={() => void salvarCampo({ prazo: null })} className="text-[12px] flex items-center gap-1" style={{ color: '#8b92a8' }}>
                    <X size={11} /> Remover prazo
                  </button>
                )}
              </div>
            )}
            {popover === 'transacao' && (
              <PopoverTransacao valorAtual={nota.transacao_id} onEscolher={id => void salvarCampo({ transacao_id: id || null })} />
            )}
            {popover === 'objetivo' && (
              <PopoverObjetivo valorAtual={nota.objetivo_id} onEscolher={id => void salvarCampo({ objetivo_id: id || null })} />
            )}
          </div>
        </>,
        document.body,
      )}
    </div>
  )
}

export function NotaCardPreview({ nota }: { nota: MuralNota }) {
  const rot = angulo(nota.id)
  const cor = corTexto(nota.cor)
  const prazo = nota.prazo ? prazoFormatado(nota.prazo) : null
  const largura = nota.largura ?? LARGURA_PADRAO
  const altura = nota.altura ?? ALTURA_PADRAO
  const { ativos } = useInvestimentosAtivos()
  const tickerAtivo = nota.ativo_id ? ativos.find(a => a.id === nota.ativo_id)?.ticker ?? null : null
  const { objetivos } = useObjetivos()
  const nomeObjetivo = nota.objetivo_id ? objetivos.find(o => o.id === nota.objetivo_id)?.nome ?? null : null

  return (
    <div
      className="relative rounded-sm shadow-2xl flex flex-col cursor-grabbing"
      style={{ background: nota.cor, width: largura, height: altura, transform: `rotate(${rot}deg)` }}>

      <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full shadow-md pointer-events-none"
        style={{ background: `radial-gradient(circle at 30% 30%, #fff, ${corPino(nota.id)})` }} />

      <div className="flex-1 min-h-0 overflow-hidden p-3 pt-4">
        <p className="text-[14px] leading-snug whitespace-pre-wrap break-words" style={{ color: cor }}>
          {nota.texto}
        </p>

        {(prazo || nota.transacao_id || nota.objetivo_id || nota.ativo_id || nota.relatorio_id) && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {prazo && (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md"
                style={{ background: prazo.vencido ? 'rgba(220,38,38,0.85)' : 'rgba(0,0,0,0.15)', color: prazo.vencido ? '#fff' : cor }}>
                <CalendarClock size={11} /> {prazo.texto}
              </span>
            )}
            {nota.transacao_id && (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.15)', color: cor }}>
                <Link2 size={11} /> Lançamento
              </span>
            )}
            {nota.objetivo_id && (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.15)', color: cor }}>
                <Target size={11} /> {nomeObjetivo ?? 'Objetivo'}
              </span>
            )}
            {nota.ativo_id && (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.15)', color: cor }}>
                <TrendingUp size={11} /> {tickerAtivo ?? 'Ativo'}
              </span>
            )}
            {nota.relatorio_id != null && (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium px-1.5 py-0.5 rounded-md" style={{ background: 'rgba(0,0,0,0.15)', color: cor }}>
                <FileSearch size={11} /> Relatório
              </span>
            )}
          </div>
        )}
      </div>

      <div className="absolute bottom-0 right-0 w-8 h-8 pointer-events-none rounded-br-sm"
        style={{
          background: `linear-gradient(225deg,
            rgba(0,0,0,0.32) 0%, rgba(0,0,0,0.32) 36%,
            rgba(255,255,255,0.55) 38%, rgba(255,255,255,0.15) 44%,
            transparent 46% 100%)`,
          clipPath: 'polygon(100% 100%, 100% 30%, 30% 100%)',
          filter: 'blur(0.2px)',
        }} />
    </div>
  )
}

function PopoverTransacao({ valorAtual, onEscolher }: { valorAtual: string | null; onEscolher: (id: string) => void }) {
  const [mes, setMes] = useState(mesAtual())
  const { lancamentos } = useLancamentos({ mes })
  const opcoes = lancamentos.map(l => ({
    id: l.id, label: l.descricao,
    sublabel: `${l.tipo === 'RECEITA' ? '+' : '-'} ${formatBRL(l.valor)} · ${l.data.split('-').reverse().join('/')}`,
  }))
  return (
    <div className="space-y-2">
      <MonthPicker value={mes} onChange={setMes} />
      <SearchableSelect opcoes={opcoes} value={valorAtual ?? ''} onChange={onEscolher} placeholder="Buscar lançamento..." />
      {valorAtual && (
        <button type="button" onClick={() => onEscolher('')} className="text-[12px] flex items-center gap-1" style={{ color: '#8b92a8' }}>
          <X size={11} /> Remover vínculo
        </button>
      )}
    </div>
  )
}

function PopoverObjetivo({ valorAtual, onEscolher }: { valorAtual: string | null; onEscolher: (id: string) => void }) {
  const { objetivos } = useObjetivos()
  const opcoes = objetivos.map(o => ({ id: o.id, label: o.nome }))
  return (
    <div className="space-y-2">
      <SearchableSelect opcoes={opcoes} value={valorAtual ?? ''} onChange={onEscolher} placeholder="Buscar objetivo..." />
      {valorAtual && (
        <button type="button" onClick={() => onEscolher('')} className="text-[12px] flex items-center gap-1" style={{ color: '#8b92a8' }}>
          <X size={11} /> Remover vínculo
        </button>
      )}
    </div>
  )
}
