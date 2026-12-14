import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { Sigma, Trash2 } from 'lucide-react'
import { blocosEditaveis, ehLinhaTotal, ehSoma, linhaTotal, posicaoNovaLinha, serializarNota, totalDaColuna, type BlocoNota } from '../../lib/tabelaNota'
import { textoSelecionado, type NotaAtivaHandle } from '../../lib/notaAtiva'
import { AlcaColuna, Colunas } from './ColunasTabela'

// Espelha a constraint em murais_notas e a validação da Edge Function.
const TEXTO_MAX = 2000
const COLUNAS_MAX = 6

/** Célula a focar: `tab` é a posição da tabela entre as tabelas da nota. */
export interface FocoCelula { tab: number; lin: number; col: number }

type Campo = HTMLTextAreaElement | HTMLInputElement

/** Posição (em `blocos`) da tabela de número `tab`. */
function indiceDaTabela(blocos: BlocoNota[], tab: number): number {
  return blocos.map((b, i) => b.tipo === 'tabela' ? i : -1).filter(i => i >= 0)[tab] ?? -1
}

/** Nota em edição: textarea para o texto corrido e uma grade para cada tabela.
    Salva quando o foco sai do editor inteiro, não a cada troca de campo. */
export default function EditorNota({ texto, setTexto, cor, foco, onSair, onCancelar, onSelecionarTexto, onRegistrarAtivo }: {
  texto: string
  setTexto: Dispatch<SetStateAction<string>>
  cor: string
  foco: FocoCelula | null
  onSair: () => void
  onCancelar: () => void
  onSelecionarTexto?: (texto: string) => void
  onRegistrarAtivo?: (handle: NotaAtivaHandle | null) => void
}) {
  const raizRef = useRef<HTMLDivElement>(null)
  const ultimoCampoRef = useRef<Campo | null>(null)
  const focarDepoisRef = useRef<string | null>(null)
  // Depois de salvar/cancelar, o blur da desmontagem não salva de novo.
  const encerradoRef = useRef(false)

  const blocos = blocosEditaveis(texto)
  const temTabela = blocos.some(b => b.tipo === 'tabela')

  /** Aplica uma mudança nos blocos, recusando o que passar do limite. */
  function alterar(mudar: (blocos: BlocoNota[]) => void) {
    setTexto(atual => {
      const copia = blocosEditaveis(atual)
      mudar(copia)
      const novo = serializarNota(copia)
      return novo.length > TEXTO_MAX && novo.length > atual.length ? atual : novo
    })
  }

  function campo(chave: string) {
    return raizRef.current?.querySelector<Campo>(`[data-chave="${chave}"]`) ?? null
  }

  // Foco ao abrir a edição (ou ao inserir uma tabela).
  useEffect(() => {
    const raiz = raizRef.current
    if (!raiz) return
    if (foco) {
      const b = indiceDaTabela(blocosEditaveis(texto), foco.tab)
      const alvo = campo(`${b}:${foco.lin}:${foco.col}`)
      if (alvo) { alvo.focus(); alvo.select(); return }
    }
    const textos = [...raiz.querySelectorAll('textarea')]
    const alvo = textos.find(t => t.value) ?? raiz.querySelector('input') ?? textos[0]
    alvo?.focus()
    alvo?.select()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco])

  // Foco pedido por uma linha recém-criada (só existe depois do render).
  useEffect(() => {
    if (!focarDepoisRef.current) return
    campo(focarDepoisRef.current)?.focus()
    focarDepoisRef.current = null
  })

  // Enquanto montado, esta é "a nota ativa" da calculadora flutuante.
  useEffect(() => {
    onRegistrarAtivo?.({
      inserir: trecho => {
        const el = ultimoCampoRef.current
        // Sem campo (ou numa célula de soma), vai pro fim, fora da tabela.
        if (!el?.isConnected || el.readOnly) { setTexto(t => t.endsWith('|') ? `${t}\n${trecho}` : t + trecho); return }
        const [b, lin, col] = (el.dataset.chave ?? '').split(':').map(Number)
        const inicio = el.selectionStart ?? el.value.length
        const fim = el.selectionEnd ?? inicio
        const novoValor = el.value.slice(0, inicio) + trecho + el.value.slice(fim)
        alterar(bs => {
          const bloco = bs[b]
          if (bloco?.tipo === 'texto') bloco.texto = novoValor
          else if (bloco) bloco.linhas[lin][col] = novoValor
        })
        requestAnimationFrame(() => {
          el.focus()
          el.setSelectionRange(inicio + trecho.length, inicio + trecho.length)
        })
      },
    })
    return () => onRegistrarAtivo?.(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function encerrar(acao: () => void) {
    if (encerradoRef.current) return
    encerradoRef.current = true
    acao()
  }

  function novaLinha(b: number, col: number) {
    alterar(bs => {
      const bloco = bs[b]
      if (bloco?.tipo === 'tabela') bloco.linhas.splice(posicaoNovaLinha(bloco.linhas), 0, bloco.linhas[0].map(() => ''))
    })
    const bloco = blocos[b]
    if (bloco.tipo === 'tabela') focarDepoisRef.current = `${b}:${posicaoNovaLinha(bloco.linhas)}:${col}`
  }

  function teclaNaCelula(e: React.KeyboardEvent, b: number, linhas: string[][], lin: number, col: number) {
    const ultima = posicaoNovaLinha(linhas) - 1
    // Como no Excel, Delete numa célula de soma apaga a fórmula.
    if ((e.key === 'Delete' || e.key === 'Backspace') && ehSoma(linhas[lin][col])) {
      e.preventDefault()
      alterar(bs => {
        const alvo = bs[b]
        if (alvo?.tipo === 'tabela') alvo.linhas[lin][col] = ''
      })
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      if (lin === ultima) novaLinha(b, col)
      else campo(`${b}:${lin + 1}:${col}`)?.focus()
    } else if (e.key === 'Tab' && !e.shiftKey && lin === ultima && col === linhas[0].length - 1) {
      e.preventDefault()
      novaLinha(b, 0)
    }
  }

  // Remove a linha/coluna/tabela em que o cursor está (ou a última).
  function remover(b: number, o: 'linha' | 'coluna' | 'tabela') {
    const [cb, lin, col] = (ultimoCampoRef.current?.dataset.chave ?? '').split(':').map(Number)
    // O campo focado pode sumir: o foco vai pro editor antes, pra não fechar a edição.
    raizRef.current?.focus()
    ultimoCampoRef.current = null
    alterar(bs => {
      const bloco = bs[b]
      if (bloco?.tipo !== 'tabela') return
      if (o === 'tabela') bs.splice(b, 1)
      else if (o === 'linha' && bloco.linhas.length > 1) bloco.linhas.splice(cb === b ? lin : bloco.linhas.length - 1, 1)
      else if (o === 'coluna' && bloco.linhas[0].length > 1) {
        const c = cb === b ? col : bloco.linhas[0].length - 1
        for (const l of bloco.linhas) l.splice(c, 1)
        bloco.larguras?.splice(c, 1)
      }
    })
  }

  const botao = (titulo: string, onClick: () => void, conteudo: React.ReactNode) => (
    <button type="button" title={titulo} tabIndex={-1}
      onMouseDown={e => e.preventDefault()} onClick={onClick}
      className="h-5 px-1.5 rounded flex items-center text-[11px] font-medium bg-black/10 hover:bg-black/20">
      {conteudo}
    </button>
  )

  return (
    <div ref={raizRef} tabIndex={-1}
      className={`outline-none flex flex-col gap-1.5 ${temTabela ? 'min-h-full' : 'h-full'}`}
      style={{ color: cor }}
      onPointerDown={e => e.stopPropagation()}
      onFocus={e => {
        if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) ultimoCampoRef.current = e.target
      }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) encerrar(onSair) }}
      onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); encerrar(onCancelar) }
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); encerrar(onSair) }
      }}>
      {blocos.map((bloco, b) => bloco.tipo === 'texto' ? (
        <textarea
          key={b}
          data-chave={`${b}`}
          value={bloco.texto}
          rows={1}
          // Com tabela, cada trecho de texto tem a altura do próprio conteúdo.
          ref={el => {
            if (!el) return
            el.style.height = ''
            if (temTabela) el.style.height = `${el.scrollHeight}px`
          }}
          onChange={e => {
            const valor = e.target.value
            alterar(bs => { bs[b] = { tipo: 'texto', texto: valor } })
          }}
          onSelect={e => {
            const selecionado = textoSelecionado(e.currentTarget)
            if (selecionado) onSelecionarTexto?.(selecionado)
          }}
          className={`w-full bg-transparent resize-none outline-none text-[14px] leading-snug ${temTabela ? 'flex-shrink-0 overflow-hidden' : 'h-full'}`}
          style={{ color: cor }}
        />
      ) : (
        <div key={b}>
          <table className="w-full table-fixed border-collapse text-[13px]">
            <Colunas larguras={bloco.larguras} />
            <tbody>
              {bloco.linhas.map((linha, lin) => (
                <tr key={lin} className={ehLinhaTotal(linha) ? 'bg-black/10' : undefined}>
                  {linha.map((celula, col) => (
                    <td key={col} className="relative border border-black/25 p-0">
                      <input
                        data-chave={`${b}:${lin}:${col}`}
                        aria-label={`Linha ${lin + 1}, coluna ${col + 1}`}
                        value={ehSoma(celula) ? totalDaColuna(bloco.linhas, lin, col) : celula}
                        readOnly={ehSoma(celula)}
                        title={ehSoma(celula) ? 'Soma automática da coluna (Delete apaga)' : undefined}
                        onChange={e => {
                          const valor = e.target.value.replace(/\|/g, '')
                          alterar(bs => {
                            const alvo = bs[b]
                            if (alvo?.tipo === 'tabela') alvo.linhas[lin][col] = valor
                          })
                        }}
                        onKeyDown={e => teclaNaCelula(e, b, bloco.linhas, lin, col)}
                        className={`w-full min-w-0 bg-transparent outline-none px-1 py-0.5 focus:bg-white/40 ${lin === 0 || ehLinhaTotal(linha) ? 'font-bold' : ''}`}
                        style={{ color: cor }}
                      />
                      {lin === 0 && col < linha.length - 1 && (
                        <AlcaColuna indice={col} aoMover={larguras => alterar(bs => {
                          const alvo = bs[b]
                          if (alvo?.tipo === 'tabela') alvo.larguras = larguras
                        })} />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-1 mt-1">
            {botao('Adicionar linha', () => novaLinha(b, 0), '+ linha')}
            {!bloco.linhas.some(ehLinhaTotal) && botao('Linha de total (soma as colunas)', () => alterar(bs => {
              const alvo = bs[b]
              if (alvo?.tipo === 'tabela') alvo.linhas.push(linhaTotal(alvo.linhas))
            }), <><Sigma size={11} /> total</>)}
            {bloco.linhas[0].length < COLUNAS_MAX && botao('Adicionar coluna', () => alterar(bs => {
              const alvo = bs[b]
              if (alvo?.tipo !== 'tabela') return
              for (const l of alvo.linhas) l.push(ehLinhaTotal(l) ? '=soma' : '')
              // A coluna nova entra com a largura média das outras.
              const larguras = alvo.larguras
              larguras?.push(Math.round(larguras.reduce((s, l) => s + l, 0) / larguras.length))
            }), '+ coluna')}
            {bloco.linhas.length > 1 && botao('Remover a linha do cursor', () => remover(b, 'linha'), '− linha')}
            {bloco.linhas[0].length > 1 && botao('Remover a coluna do cursor', () => remover(b, 'coluna'), '− coluna')}
            {botao('Excluir a tabela', () => remover(b, 'tabela'), <Trash2 size={11} />)}
          </div>
        </div>
      ))}
      {texto.length > TEXTO_MAX - 200 && (
        <p className="text-[11px] text-right opacity-70 flex-shrink-0">{texto.length}/{TEXTO_MAX}</p>
      )}
    </div>
  )
}
