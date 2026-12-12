import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Calculator, Delete } from 'lucide-react'
import { useBotaoArrastavel } from '../../hooks/useBotaoArrastavel'
import { usePainelFlutuante } from '../../hooks/usePainelFlutuante'

function avaliar(expr: string): number | null {
  const sanitizada = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/[^0-9+\-*/.() ]/g, '')
  if (!sanitizada.trim()) return null
  try {
    const r = Function(`"use strict"; return (${sanitizada})`)() as unknown
    return typeof r === 'number' && isFinite(r) ? r : null
  } catch {
    return null
  }
}

// Texto selecionado numa nota só vira expressão se parecer uma conta (ao
// menos um dígito, e só dígitos/operadores/parênteses) — selecionar uma
// palavra qualquer não deve abrir a calculadora com ela dentro.
function paraExpressao(texto: string): string | null {
  const antesDoIgual = texto.split('=')[0].trim()
  if (!/\d/.test(antesDoIgual) || !/^[\d\s.,+\-*/×÷()]+$/.test(antesDoIgual)) return null
  return antesDoIgual.replace(/,/g, '.')
}

function formatar(n: number): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
}

const BTN = 'flex items-center justify-center rounded-lg text-[15px] font-semibold transition-all active:scale-95 select-none h-9'
const BTN_NUM  = `${BTN} bg-[#252d42] hover:bg-[#2e3955] text-[#e8eaf0]`
const BTN_OP   = `${BTN} bg-[#1e2940] hover:bg-[#28354d] text-[#60a5fa]`
const BTN_ACAO = `${BTN} bg-[#1a3347] hover:bg-[#1e3d54] text-[#34d399]`

// Mesma técnica de `Calculadora.tsx`: `onMouseDown` com `preventDefault` +
// `tabIndex=-1` impede o botão de roubar o foco — sem isso, qualquer clique
// aqui disparava o `onBlur` da textarea da nota em edição, salvando e
// fechando a edição no meio do uso da calculadora.
function Btn({ label, onClick, className = BTN_NUM }: { label: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button type="button" tabIndex={-1}
      onMouseDown={e => { e.preventDefault(); onClick() }}
      className={className}>
      {label}
    </button>
  )
}

interface Props {
  /** Texto selecionado numa nota — substitui a expressão atual e abre o painel. */
  expressaoRecebida: string | null
  /** Há uma nota em edição agora? Sem isso o botão "Enviar para a nota" fica desativado. */
  temNotaAtiva: boolean
  /** Move o cálculo + resultado pra nota em edição. */
  onEnviarParaNota: (texto: string) => void
  /** Chave de posição no localStorage — widgets diferentes (board de Murais,
      painel de notas rápidas) não devem compartilhar a mesma posição
      arrastada, senão um arrasto feito num deles nasce fora da área visível
      no outro. Default mantém o comportamento já em uso no board. */
  chavePosicao?: string
  /** true no painel de notas rápidas: em vez do botão redondo arrastável que
      flutua livre pela tela inteira (comportamento no board de Murais), o
      botão aqui é pequeno e fica no fluxo normal do layout — pensado pra ser
      colocado no cabeçalho do painel, "dentro do quadro de notas" em vez de
      sobreposto a ele. Só o painel de dígitos continua num portal (precisa
      escapar do `overflow:hidden` do painel de notas). */
  embutido?: boolean
}

// Calculadora flutuante e arrastável: resolve contas sem precisar sair do
// post-it/nota. "(" e ")" entram na própria expressão da calculadora (não no
// texto da nota diretamente) — só o botão de enviar leva o resultado pra
// nota, e só a seleção de texto numa nota alimenta a calculadora de volta.
export default function CalculadoraFlutuante({ expressaoRecebida, temNotaAtiva, onEnviarParaNota, chavePosicao = 'arqvalor:murais-calc-posicao', embutido = false }: Props) {
  const [aberto, setAberto] = useState(false)
  const [expr, setExpr] = useState('')
  // Posição de inserção dentro de `expr` — tudo que edita a expressão (botão,
  // tecla do teclado ou clique num caractere) atua a partir daqui, não só no
  // final da string, pra permitir editar o meio da equação.
  const [cursor, setCursor] = useState(0)
  const [resultado, setResultado] = useState<number | null>(null)
  const [acabouIgual, setAcabouIgual] = useState(false)
  const arraste = useBotaoArrastavel(chavePosicao, 48)
  // A nota continua com o foco de verdade enquanto a calculadora é usada (de
  // propósito — nenhum clique aqui tira o foco, senão a edição da nota
  // fecharia/salvaria no meio do uso). Isso cria uma ambiguidade: o teclado
  // físico, pelo `document.activeElement`, pareceria sempre "pertencer" à
  // nota. `temControleRef` (de usePainelFlutuante) rastreia onde o ÚLTIMO
  // clique realmente aconteceu (dentro do painel/botão da calculadora ou
  // não) pra resolver isso corretamente — sem ele, clicar pra posicionar o
  // cursor na equação e apertar Backspace apagava o texto selecionado NA
  // NOTA (ainda focada), não na equação.
  const { botaoRef, painelRef, estiloPainel, temControleRef: calcTemControleRef } = usePainelFlutuante(aberto)

  // Ajusta o estado durante a própria renderização (padrão recomendado pelo
  // React pra "resposta a uma prop que mudou", em vez de um useEffect) —
  // evita o round-trip extra de render e o aviso de set-state-em-efeito.
  const [ultimaExpressaoRecebida, setUltimaExpressaoRecebida] = useState(expressaoRecebida)
  if (expressaoRecebida !== ultimaExpressaoRecebida) {
    setUltimaExpressaoRecebida(expressaoRecebida)
    const nova = expressaoRecebida ? paraExpressao(expressaoRecebida) : null
    if (nova) {
      setExpr(nova)
      setCursor(nova.length)
      setResultado(null)
      setAcabouIgual(false)
      setAberto(true)
    }
  }

  // Substitui a expressão inteira (ex.: ao continuar a partir do resultado
  // anterior) — cursor vai pro final da nova expressão.
  function definirExpr(nova: string) {
    setExpr(nova)
    setCursor(nova.length)
    setResultado(null)
    setAcabouIgual(false)
  }
  // Insere no ponto onde o cursor está agora (meio ou fim da expressão).
  function inserir(s: string) {
    setExpr(e => e.slice(0, cursor) + s + e.slice(cursor))
    setCursor(c => c + s.length)
    setResultado(null)
    setAcabouIgual(false)
  }

  function pressDigito(d: string) {
    if (acabouIgual) { definirExpr(d); return }
    inserir(d)
  }
  function pressPonto() {
    if (acabouIgual) { definirExpr('0.'); return }
    inserir('.')
  }
  function pressOp(op: string) {
    if (acabouIgual && resultado !== null) { definirExpr(String(resultado) + op); return }
    inserir(op)
  }
  function pressParen(p: '(' | ')') {
    inserir(p)
  }
  function pressIgual() {
    const r = avaliar(expr)
    if (r === null) return
    setResultado(r)
    setAcabouIgual(true)
    setCursor(expr.length)
  }
  function pressClear() { setExpr(''); setCursor(0); setResultado(null); setAcabouIgual(false) }
  // Backspace apaga o caractere ANTES do cursor (padrão de qualquer campo de
  // texto); o cursor acompanha, andando um passo pra trás.
  function pressBackspace() {
    if (cursor === 0) return
    setExpr(e => e.slice(0, cursor - 1) + e.slice(cursor))
    setCursor(c => c - 1)
    setResultado(null)
    setAcabouIgual(false)
  }
  // Delete apaga o caractere DEPOIS do cursor — o cursor fica onde está.
  // (Antes essa tecla estava mapeada pra "limpar tudo", igual ao botão "C",
  // o que apagava a equação inteira em vez de só um caractere à frente.)
  function pressDeleteAdiante() {
    if (cursor >= expr.length) return
    setExpr(e => e.slice(0, cursor) + e.slice(cursor + 1))
    setResultado(null)
    setAcabouIgual(false)
  }
  // Move o cursor sem apagar nada — mas também avisa que "voltei a editar
  // esta expressão": sem isso, `acabouIgual` continuava true depois de um
  // "=", e a próxima tecla (achando que era o início de um cálculo novo)
  // substituía a equação inteira em vez de inserir no ponto clicado.
  function moverCursor(pos: number) {
    setCursor(pos)
    setAcabouIgual(false)
  }

  // Teclado do PC só controla a calculadora quando o painel está aberto E o
  // foco não está numa textarea/input — assim digitar na nota continua
  // digitando na nota, sem a calculadora "roubar" as teclas nesse caso.
  useEffect(() => {
    if (!aberto) return
    function onKeyDown(e: KeyboardEvent) {
      const ativo = document.activeElement
      const notaFocada = ativo instanceof HTMLTextAreaElement || ativo instanceof HTMLInputElement
      if (notaFocada && !calcTemControleRef.current) return
      if (e.key >= '0' && e.key <= '9') { e.preventDefault(); pressDigito(e.key); return }
      switch (e.key) {
        case '.': case ',': e.preventDefault(); pressPonto(); return
        case '+': e.preventDefault(); pressOp('+'); return
        case '-': e.preventDefault(); pressOp('-'); return
        case '*': case 'x': case 'X': e.preventDefault(); pressOp('×'); return
        case '/': e.preventDefault(); pressOp('÷'); return
        case '(': e.preventDefault(); pressParen('('); return
        case ')': e.preventDefault(); pressParen(')'); return
        case 'Enter': case '=': e.preventDefault(); pressIgual(); return
        case 'Backspace': e.preventDefault(); pressBackspace(); return
        case 'Delete': e.preventDefault(); pressDeleteAdiante(); return
        case 'ArrowLeft': e.preventDefault(); moverCursor(Math.max(0, cursor - 1)); return
        case 'ArrowRight': e.preventDefault(); moverCursor(Math.min(expr.length, cursor + 1)); return
        case 'Home': e.preventDefault(); moverCursor(0); return
        case 'End': e.preventDefault(); moverCursor(expr.length); return
        case 'Escape': e.preventDefault(); setAberto(false); return
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, acabouIgual, resultado, expr, cursor])

  function enviar() {
    const r = resultado ?? avaliar(expr)
    const texto = expr && r !== null ? `${expr} = ${formatar(r)}` : expr
    if (!texto) return
    onEnviarParaNota(texto)
    pressClear()
    setAberto(false)
  }

  const preview = (() => {
    if (!expr) return null
    const r = avaliar(expr)
    return r !== null ? formatar(r) : null
  })()

  // Expressão com um cursor visível (traço intermitente) na posição atual —
  // clicar num caractere move o cursor pra antes dele; clicar fora de
  // qualquer caractere (a área em volta) move pro final. Tudo com
  // `onMouseDown`+`preventDefault` pra nunca roubar o foco da nota.
  function moverCursorPara(i: number) {
    return (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); moverCursor(i) }
  }
  const cursorMarcador = <span className="inline-block w-[2px] h-[18px] -mb-1 animate-pulse" style={{ background: '#60a5fa' }} />
  const expressaoComCursor = (
    <>
      {expr.split('').map((ch, i) => (
        <span key={i} onMouseDown={moverCursorPara(i)}>
          {cursor === i && cursorMarcador}
          {ch}
        </span>
      ))}
      {cursor === expr.length && cursorMarcador}
    </>
  )

  // `data-calc-widget`: marca tanto o botão quanto o painel (mesmo este
  // sendo portalado pra fora da árvore DOM de quem o usa) pra que um
  // detector de "clique fora" de outro widget (ex.: NotasRapidasFlutuante)
  // saiba reconhecer um clique aqui como "dentro", em vez de fechar a si
  // mesmo. Sem isso, clicar em qualquer tecla da calculadora embutida
  // fechava o painel de notas inteiro junto.
  const botao = (
    <button ref={botaoRef} type="button" data-calc-widget="true" tabIndex={-1}
      aria-label={embutido ? 'Calculadora' : 'Calculadora (arraste para mudar de lugar)'}
      title={embutido ? 'Calculadora' : undefined}
      onMouseDown={e => e.preventDefault()}
      onClick={() => { if (embutido || !arraste.foiArraste()) setAberto(a => !a) }}
      {...(embutido
        // Sem isso, o pointerdown subia pro cabeçalho arrastável do painel
        // de notas (que também escuta onPointerDown pra iniciar o arrasto
        // do painel inteiro) e arrastava o painel em vez de abrir a conta.
        ? { onPointerDown: (e: React.PointerEvent) => e.stopPropagation() }
        : arraste.eventos)}
      className={embutido
        ? `flex-shrink-0 w-6 h-6 rounded-md flex items-center justify-center transition-colors ${aberto ? 'bg-[#00c896] text-[#0a0f1a]' : 'hover:bg-white/10 text-[#8b92a8]'}`
        : 'fixed z-[215] w-12 h-12 rounded-full flex items-center justify-center shadow-lg select-none'}
      style={embutido ? undefined : { ...arraste.estilo, background: aberto ? '#00c896' : '#1a1f2e', border: '1px solid rgba(255,255,255,0.15)', color: aberto ? '#0a0f1a' : '#e8eaf0' }}>
      <Calculator size={embutido ? 14 : 20} />
    </button>
  )

  // stopPropagation no pointerdown: o painel vive num portal, mas eventos do
  // React sobem pela árvore de COMPONENTES — embutido no cabeçalho
  // arrastável das notas rápidas, o pointerdown chegava ao `iniciarArrasto`
  // de lá, cujo preventDefault cancela o mousedown seguinte (spec de
  // Pointer Events) e as teclas, que agem no onMouseDown, nunca disparavam.
  const painel = aberto && (
    <div ref={painelRef} data-calc-widget="true" onPointerDown={e => e.stopPropagation()}
      className="fixed z-[214] w-[240px] rounded-2xl border border-white/10 shadow-xl overflow-hidden"
      style={estiloPainel}>
      <div className="px-3 pt-3 pb-2 text-right" style={{ background: '#141b2e' }}>
        {preview && <p className="text-[13px] mb-0.5" style={{ color: '#8b92a8' }}>= {preview}</p>}
        <p onMouseDown={e => { e.preventDefault(); moverCursor(expr.length) }}
          className="text-[20px] font-semibold whitespace-nowrap overflow-x-auto cursor-text" style={{ color: '#e8eaf0' }}>
          {expressaoComCursor}{!expr && '0'}
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5 p-2.5" style={{ background: '#141b2e' }}>
        <Btn label="(" onClick={() => pressParen('(')} className={BTN_OP} />
        <Btn label=")" onClick={() => pressParen(')')} className={BTN_OP} />
        <Btn label="C" onClick={pressClear} className={BTN_ACAO} />
        <Btn label={<Delete size={14} />} onClick={pressBackspace} className={BTN_OP} />

        <Btn label="7" onClick={() => pressDigito('7')} />
        <Btn label="8" onClick={() => pressDigito('8')} />
        <Btn label="9" onClick={() => pressDigito('9')} />
        <Btn label="÷" onClick={() => pressOp('÷')} className={BTN_OP} />

        <Btn label="4" onClick={() => pressDigito('4')} />
        <Btn label="5" onClick={() => pressDigito('5')} />
        <Btn label="6" onClick={() => pressDigito('6')} />
        <Btn label="×" onClick={() => pressOp('×')} className={BTN_OP} />

        <Btn label="1" onClick={() => pressDigito('1')} />
        <Btn label="2" onClick={() => pressDigito('2')} />
        <Btn label="3" onClick={() => pressDigito('3')} />
        <Btn label="-" onClick={() => pressOp('-')} className={BTN_OP} />

        <Btn label="," onClick={pressPonto} />
        <Btn label="0" onClick={() => pressDigito('0')} />
        <Btn label="=" onClick={pressIgual} className={BTN_ACAO} />
        <Btn label="+" onClick={() => pressOp('+')} className={BTN_OP} />
      </div>

      <div className="p-2.5 pt-0" style={{ background: '#141b2e' }}>
        <button type="button" tabIndex={-1}
          onMouseDown={e => { e.preventDefault(); enviar() }}
          disabled={!expr || !temNotaAtiva}
          title={temNotaAtiva ? 'Enviar o cálculo e o resultado para a nota em edição' : 'Abra uma nota para edição para enviar'}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl text-[14px] font-medium py-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#28354d]"
          style={{ background: '#1e2940', color: '#60a5fa', border: '1px solid rgba(255,255,255,0.08)' }}>
          Enviar para a nota
        </button>
      </div>
    </div>
  )

  // Embutido: só o botão fica no fluxo normal do layout (onde quem o usa o
  // colocou, "dentro do quadro"); o painel de dígitos continua num portal
  // pra escapar do `overflow:hidden` do painel de notas. Não-embutido
  // (board de Murais): botão e painel juntos, como sempre, flutuando livres
  // pela tela.
  if (embutido) {
    return <>{botao}{painel && createPortal(painel, document.body)}</>
  }
  // z-[215]/z-[214]: acima do painel de NotasRapidasFlutuante (z-[210]) —
  // este componente também é montado ali, e precisa ficar visível por cima
  // dele; ainda abaixo dos modais de verdade (z-[150]..z-[301]).
  return createPortal(<>{botao}{painel}</>, document.body)
}
