import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, Palette, Plus, StickyNote, Trash2, X } from 'lucide-react'
import { usePainelFlutuante } from '../../hooks/usePainelFlutuante'
import { useNotasRapidas } from '../../hooks/useNotasRapidas'
import { useEmEspacoDeAgregado } from '../../hooks/useEspacoAtivo'
import CalculadoraFlutuante from '../murais/CalculadoraFlutuante'
import { CORES_NOTA } from '../../lib/constants'
import { corTexto } from '../../lib/muralEstilo'
import { inserirNoCursor, textoSelecionado, type NotaAtivaHandle } from '../../lib/notaAtiva'
import { arrastarPonteiro } from '../../lib/arrastarPonteiro'
import { fecharNotas, usePedidoNotas } from '../../lib/notasPainel'
import type { NotaRapida } from '../../types'

// Faixa de altura — espelha a constraint CHECK em notas_rapidas e a
// validação da Edge Function. Sem largura: o painel tem largura fixa
// (260px), diferente do board de Murais.
const ALTURA_MIN = 70, ALTURA_MAX = 320, ALTURA_PADRAO = 110
function clamp(v: number, min: number, max: number) { return Math.min(max, Math.max(min, v)) }

// Mesma técnica de CalculadoraFlutuante/Calculadora: `onMouseDown` com
// `preventDefault` + `tabIndex=-1` impede o botão de roubar o foco — sem
// isso, qualquer clique aqui fecharia/salvaria a edição de uma nota (de
// Murais, por exemplo) aberta em outra parte da página.
function IconBtn({ title, onClick, children }: { title: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" title={title} tabIndex={-1}
      onMouseDown={e => { e.preventDefault(); onClick() }}
      className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/10 flex-shrink-0">
      {children}
    </button>
  )
}

// Post-it individual da lista: texto clicável que vira textarea pra editar
// (mesmo padrão de NotaCard.tsx), swatches de cor, altura arrastável e
// exclusão direta — é um recado rápido, não um dado de longo prazo, então
// sem modal de confirmação pra excluir.
function ItemNota({ nota, onSalvar, onExcluir, onSelecionarTexto, onRegistrarAtivo }: {
  nota: NotaRapida
  onSalvar: (payload: { texto?: string; cor?: string; altura?: number | null }) => Promise<{ ok: boolean }>
  onExcluir: () => void
  /** Texto selecionado nesta nota — alimenta a calculadora flutuante. */
  onSelecionarTexto?: (texto: string) => void
  /** Enquanto esta nota está em edição, registra um `inserir(texto)` que a
      calculadora flutuante usa pra devolver o cálculo pro ponto do cursor. */
  onRegistrarAtivo?: (handle: NotaAtivaHandle | null) => void
}) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(nota.texto)
  const [paleta, setPaleta] = useState(false)
  const [altura, setAltura] = useState(nota.altura ?? ALTURA_PADRAO)
  const [redimensionando, setRedimensionando] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // O `.select()` do onFocus (abaixo) dispara um `onSelect` sintético com o
  // texto inteiro selecionado — sem este guard, SÓ CLICAR pra editar a nota
  // já alimentava a calculadora com o texto inteiro dela (e a abria sozinha
  // por cima), em vez de só quando o usuário seleciona algo de propósito.
  const ignorarProximaSelecaoRef = useRef(false)
  const cor = corTexto(nota.cor)

  useEffect(() => {
    if (editando) { textareaRef.current?.focus(); textareaRef.current?.select() }
  }, [editando])

  // Sincroniza com o servidor (ex.: outra aba redimensionou) sem brigar com
  // o arrasto em andamento, que já atualiza `altura` localmente sozinho.
  // Deliberadamente SEM `redimensionando` nas deps: ao soltar o arrasto,
  // `nota.altura` (prop, vinda do cache) ainda está com o valor ANTIGO por um
  // instante, até a mutação terminar e invalidar a query — incluir
  // `redimensionando` aqui fazia esse efeito disparar nesse instante e
  // "piscar" de volta pro tamanho antigo antes do servidor confirmar o novo.
  // Só precisa resincronizar quando `nota.altura` de fato muda.
  useEffect(() => {
    if (redimensionando) return
    setAltura(nota.altura ?? ALTURA_PADRAO)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nota.altura])

  // Enquanto esta nota estiver em edição, é "a nota ativa" pra calculadora
  // flutuante — mesmo mecanismo de NotaCard.tsx (módulo Murais).
  useEffect(() => {
    // Só quem se registrou desregistra: uma nota que monta fechada não pode
    // tirar o alvo da que está em edição.
    if (!editando) return
    onRegistrarAtivo?.({ inserir: trecho => inserirNoCursor(textareaRef, setTexto, trecho) })
    return () => onRegistrarAtivo?.(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando])

  function handleSelecaoTexto() {
    if (ignorarProximaSelecaoRef.current) { ignorarProximaSelecaoRef.current = false; return }
    const selecionado = textoSelecionado(textareaRef.current)
    if (selecionado) onSelecionarTexto?.(selecionado)
  }

  async function salvar() {
    setEditando(false)
    const t = texto.trim()
    if (!t || t === nota.texto) { setTexto(nota.texto); return }
    const res = await onSalvar({ texto: t })
    if (!res.ok) setTexto(nota.texto)
  }
  function cancelar() { setTexto(nota.texto); setEditando(false) }

  // Alça de redimensionar — só altura (a largura é fixa, a do painel). Não é
  // o `resize` nativo do CSS: aqui não haveria conflito com drag-and-drop
  // (não tem, diferente do board de Murais), mas o handle manual dá o mesmo
  // controle de clamp/persistência que o resto do app já usa. Salva só ao
  // soltar, não a cada pixel.
  function iniciarRedimensionamento(e: React.PointerEvent) {
    e.preventDefault()
    setRedimensionando(true)
    const inicioY = e.clientY
    const inicioAltura = altura
    let alturaFinal = inicioAltura
    function mover(ev: PointerEvent) {
      alturaFinal = Math.round(clamp(inicioAltura + (ev.clientY - inicioY), ALTURA_MIN, ALTURA_MAX))
      setAltura(alturaFinal)
    }
    arrastarPonteiro(mover, () => {
      setRedimensionando(false)
      if (alturaFinal !== nota.altura) void onSalvar({ altura: alturaFinal })
    })
  }

  return (
    <div className="relative rounded-lg shadow-md select-none flex flex-col" style={{ background: nota.cor, height: altura }}>
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
        {editando ? (
          <textarea
            ref={textareaRef}
            value={texto}
            onChange={e => setTexto(e.target.value)}
            onFocus={e => { ignorarProximaSelecaoRef.current = true; e.target.select() }}
            onSelect={handleSelecaoTexto}
            onKeyDown={e => {
              if (e.key === 'Escape') { e.preventDefault(); cancelar() }
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void salvar() }
            }}
            onBlur={() => void salvar()}
            maxLength={500}
            className="w-full h-full bg-transparent resize-none outline-none text-[13px] leading-snug"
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

      <div className="flex items-center gap-0.5 px-1.5 pb-1.5 flex-shrink-0">
        <IconBtn title="Cor" onClick={() => setPaleta(p => !p)}>
          <Palette size={13} style={{ color: cor }} />
        </IconBtn>
        <IconBtn title="Excluir nota" onClick={onExcluir}>
          <Trash2 size={13} style={{ color: cor }} />
        </IconBtn>
      </div>

      {paleta && (
        <div className="px-1.5 pb-2 flex flex-wrap gap-1 flex-shrink-0">
          {CORES_NOTA.map(c => (
            <button key={c} type="button" title={c} tabIndex={-1}
              onMouseDown={e => { e.preventDefault(); setPaleta(false); void onSalvar({ cor: c }) }}
              style={{ background: c, borderColor: c.toLowerCase() === nota.cor.toLowerCase() ? '#fff' : 'transparent' }}
              className="w-5 h-5 rounded-md border-2 flex items-center justify-center hover:scale-110 transition-transform flex-shrink-0">
              {c.toLowerCase() === nota.cor.toLowerCase() && <Check size={10} className="text-black/70" />}
            </button>
          ))}
        </div>
      )}

      {!redimensionando && (
        <div onPointerDown={iniciarRedimensionamento} title="Arrastar para redimensionar"
          className="absolute bottom-0 right-0 w-5 h-3 cursor-ns-resize opacity-40 hover:!opacity-100 transition-opacity"
          style={{
            background: `repeating-linear-gradient(135deg, ${cor} 0 1.5px, transparent 1.5px 4px)`,
            clipPath: 'polygon(100% 0, 100% 100%, 0 100%)',
          }} />
      )}
    </div>
  )
}

const SEM_ANCORA = { current: null }

// Painel de post-its soltos, sincronizados no banco (não localStorage), sem
// mural/coluna — independente do módulo Murais. Montado uma vez no AppLayout e
// aberto por `abrirNotas` (lib/notasPainel): 'ambos' (Dashboard) = caixa de
// adicionar + lista; 'nova' = só a caixa; 'lista' = só a lista. Fecha ao clicar
// fora, no X ou com Escape. Arrastável pelo cabeçalho.
export default function NotasRapidasFlutuante() {
  const pedido = usePedidoNotas()
  const aberto = !!pedido
  const modo = pedido?.modo ?? 'ambos'
  const ancoraRef = pedido?.ancora ?? SEM_ANCORA
  // Sai do app (logout) sem deixar o painel pendurado pra próxima sessão.
  useEffect(() => fecharNotas, [])
  const [novoTexto, setNovoTexto] = useState('')
  const { painelRef, estiloPainel } = usePainelFlutuante(aberto, ancoraRef, fecharNotas)
  const { notas, loading, criar, editar, excluir } = useNotasRapidas(aberto)
  const emEspacoDeAgregado = useEmEspacoDeAgregado()

  // Alvo atual da calculadora flutuante — ou a nota em edição (registrada
  // por ItemNota) ou a própria caixa de nova nota (registrada ao focar) —
  // mesmo mecanismo de NotaCard.tsx/MuralDetalhePage, adaptado pra também
  // aceitar uma nota ainda não criada.
  const notaAtivaRef = useRef<NotaAtivaHandle | null>(null)
  const [notaEmEdicao, setNotaEmEdicao] = useState(false)
  // Fora do modo 'lista' sempre há alvo: a própria caixa de nova nota.
  const temNotaAtiva = modo !== 'lista' || notaEmEdicao
  const [expressaoRecebida, setExpressaoRecebida] = useState<{ texto: string } | null>(null)
  const novoTextoRef = useRef<HTMLTextAreaElement>(null)

  function handleEnviarParaNota(texto: string) {
    notaAtivaRef.current?.inserir(texto)
  }
  // Alvo padrão: a caixa de nova nota, sempre que ela existir no modo atual
  // ('nova'/'ambos'). Deliberadamente registrado por um efeito (abaixo),
  // nunca por onFocus/onBlur do campo — depender de foco real é frágil (um
  // clique na própria calculadora, mesmo bem blindado com
  // onMouseDown+preventDefault, ou um remount qualquer, já zerava o alvo e
  // o botão "Enviar para a nota" parava de funcionar).
  function registrarNovoTextoAtivo() {
    notaAtivaRef.current = { inserir: trecho => inserirNoCursor(novoTextoRef, setNovoTexto, trecho) }
  }
  // Enquanto o painel estiver aberto nesses modos, a caixa de nova nota é o
  // alvo padrão da calculadora; editar uma nota da lista assume o controle
  // temporariamente (via `onRegistrarAtivo` no map abaixo) e devolve pra
  // esta caixa ao terminar.
  useEffect(() => {
    if (modo === 'lista') return
    registrarNovoTextoAtivo()
  }, [modo])
  function handleSelecaoNovoTexto() {
    const selecionado = textoSelecionado(novoTextoRef.current)
    if (selecionado) setExpressaoRecebida({ texto: selecionado })
  }

  // Posição manual (arrastar pelo cabeçalho) — sobrepõe a posição ancorada
  // enquanto o painel estiver aberto; zera ao fechar, pra reabrir sempre
  // ancorado de novo no botão que o abriu (nunca "lembra" de uma posição
  // arrastada da vez anterior).
  const [posArrasto, setPosArrasto] = useState<{ left: number; top: number } | null>(null)
  // Ajuste durante a renderização (padrão do React), sem efeito extra.
  if (!aberto && posArrasto) setPosArrasto(null)

  function iniciarArrasto(e: React.PointerEvent) {
    e.preventDefault()
    const painel = painelRef.current
    if (!painel) return
    const rect = painel.getBoundingClientRect()
    const offsetX = e.clientX - rect.left
    const offsetY = e.clientY - rect.top
    function mover(ev: PointerEvent) {
      const largura = painel!.offsetWidth, altura = painel!.offsetHeight
      const left = Math.min(Math.max(ev.clientX - offsetX, 8), window.innerWidth - largura - 8)
      const top  = Math.min(Math.max(ev.clientY - offsetY, 8), window.innerHeight - altura - 8)
      setPosArrasto({ left, top })
    }
    arrastarPonteiro(mover)
  }

  // Nunca no espaço de um agregado — mesmo critério "100% pessoal" do resto
  // do módulo (sem resolverContexto/policy de agregado no backend); quem
  // monta este componente também evita passar `onNota` nesse espaço, isto
  // aqui é defesa em profundidade.
  if (emEspacoDeAgregado || !aberto) return null

  async function adicionar() {
    const t = novoTexto.trim()
    if (!t) return
    const res = await criar(t)
    if (res.ok) setNovoTexto('')
  }

  const visiveis = pedido?.notaId ? notas.filter(n => n.id === pedido.notaId) : notas
  const titulo = pedido?.notaId ? 'Nota solta' : modo === 'nova' ? 'Nova nota' : modo === 'lista' ? 'Notas soltas' : 'Notas rápidas'
  // Enquanto arrastado, a posição manual vence a ancorada no botão — ambas
  // já vêm prontas como `position: fixed` + `left`/`top`.
  const estiloFinal = posArrasto ? { position: 'fixed' as const, left: posArrasto.left, top: posArrasto.top } : estiloPainel

  // z-[210]: acima do flyout do módulo Murais na sidebar recolhida (z-[200],
  // ver Sidebar.tsx) e da própria sidebar expandida (z-[60]) — sem isso, o
  // painel renderizava atrás de ambos quando ancorado a um botão dentro deles.
  return createPortal(
    <div ref={painelRef} className="fixed z-[210] w-[260px] max-h-[70vh] rounded-2xl border border-white/10 shadow-xl overflow-hidden flex flex-col"
      style={{ ...estiloFinal, background: '#141b2e' }}>
      {/* Cabeçalho arrastável — o painel nasce ancorado no botão que o abriu,
          mas não fica preso ali: arraste pra qualquer ponto da tela. */}
      <div onPointerDown={iniciarArrasto}
        className="flex items-center justify-between px-3 pt-2.5 pb-2 border-b border-white/10 flex-shrink-0 cursor-grab active:cursor-grabbing select-none">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: '#e8eaf0' }}>
          <StickyNote size={14} style={{ color: '#f0cf5a' }} /> {titulo}
        </span>
        <div className="flex items-center gap-1 flex-shrink-0">
          <CalculadoraFlutuante
            embutido
            expressaoRecebida={expressaoRecebida}
            temNotaAtiva={temNotaAtiva}
            onEnviarParaNota={handleEnviarParaNota}
          />
          <button type="button" title="Fechar" onPointerDown={e => e.stopPropagation()} onClick={fecharNotas}
            className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-white/10" style={{ color: '#8b92a8' }}>
            <X size={14} />
          </button>
        </div>
      </div>

      {modo !== 'lista' && (
        <div className="p-2.5 flex-shrink-0 border-b border-white/10">
          <textarea
            ref={novoTextoRef}
            autoFocus
            value={novoTexto}
            onChange={e => setNovoTexto(e.target.value)}
            onSelect={handleSelecaoNovoTexto}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void adicionar() } }}
            placeholder="Nova nota rápida..."
            maxLength={500}
            rows={2}
            className="w-full bg-[#1a1f2e] border border-white/10 rounded-lg px-2 py-1.5 text-[13px] outline-none focus:border-av-green resize-none"
            style={{ color: '#e8eaf0' }}
          />
          <button type="button" tabIndex={-1}
            onMouseDown={e => { e.preventDefault(); void adicionar() }}
            disabled={!novoTexto.trim()}
            className="mt-1.5 w-full flex items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium py-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#28354d]"
            style={{ background: '#1e2940', color: '#60a5fa', border: '1px solid rgba(255,255,255,0.08)' }}>
            <Plus size={14} /> Adicionar
          </button>
        </div>
      )}

      {modo !== 'nova' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
          {!loading && visiveis.length === 0 && (
            <p className="text-[12px] text-center py-4" style={{ color: '#8b92a8' }}>Nenhuma nota ainda.</p>
          )}
          {visiveis.map(nota => (
            <ItemNota
              key={nota.id}
              nota={nota}
              onSalvar={payload => editar(nota.id, payload)}
              onExcluir={() => void excluir(nota.id)}
              onSelecionarTexto={texto => setExpressaoRecebida({ texto })}
              onRegistrarAtivo={handle => {
                setNotaEmEdicao(!!handle)
                if (handle) { notaAtivaRef.current = handle; return }
                // Ao terminar de editar, devolve o controle pra caixa de
                // nova nota (se existir neste modo) em vez de zerar — senão
                // "Enviar para a nota" parava de funcionar pra ela depois
                // da primeira edição de uma nota da lista.
                if (modo !== 'lista') { registrarNovoTextoAtivo(); return }
                notaAtivaRef.current = null
              }}
            />
          ))}
        </div>
      )}
    </div>,
    document.body,
  )
}
