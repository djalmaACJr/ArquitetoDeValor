import { useState } from 'react'
import { ehLinhaTotal, ehSoma, numeroBR, parseNota, serializarNota, somaDeValores, totalDaColuna } from '../../lib/tabelaNota'
import { arrastarPonteiro } from '../../lib/arrastarPonteiro'
import { AlcaColuna, Colunas } from './ColunasTabela'

interface Selecao { tab: number; col: number; de: number; ate: number }

/** Texto de uma nota em modo leitura, com as tabelas desenhadas. Com `onSomar`,
    arrastar sobre os valores de uma coluna (ou clicar no título dela) manda a
    soma pra calculadora. */
export default function TextoNota({ texto, cor, onSomar, onAlterar }: {
  texto: string
  cor: string
  onSomar?: (expressao: string) => void
  /** Presente = as colunas podem ser redimensionadas; recebe o texto novo. */
  onAlterar?: (texto: string) => void
}) {
  // Larguras em arrasto. Valem só para o `texto` em que começaram: quando o
  // texto salvo chega, ele já traz as larguras novas.
  const [arrasto, setArrasto] = useState<{ texto: string; tab: number; larguras: number[] } | null>(null)
  const [selecao, setSelecao] = useState<Selecao | null>(null)

  function somar(linhas: string[][], s: Selecao, minimo: number) {
    const valores = linhas.slice(Math.min(s.de, s.ate), Math.max(s.de, s.ate) + 1).map(l => l[s.col])
    if (valores.filter(v => numeroBR(v) !== null).length < minimo) return
    const expressao = somaDeValores(valores)
    if (expressao) onSomar?.(expressao)
  }

  // O navegador seleciona texto por linha, não por coluna — por isso a seleção
  // de células é própria.
  function iniciarSelecao(e: React.PointerEvent<HTMLTableCellElement>, linhas: string[][], tab: number, lin: number, col: number) {
    e.stopPropagation()
    if (e.button !== 0) return
    setSelecao(null)
    const tabela = e.currentTarget.closest('table')
    let atual: Selecao = { tab, col, de: lin, ate: lin }
    arrastarPonteiro(
      ev => {
        const alvo = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-lin]')
        if (!alvo || !tabela?.contains(alvo)) return
        const ate = Number(alvo.dataset.lin)
        if (ate === atual.ate) return
        atual = { ...atual, ate }
        setSelecao(atual)
      },
      () => { if (atual.de !== atual.ate) somar(linhas, atual, 2) },
    )
  }

  function selecionarColuna(linhas: string[][], tab: number, col: number) {
    const s = { tab, col, de: 1, ate: linhas.length - 1 }
    setSelecao(s)
    somar(linhas, s, 1)
  }

  // Posição de cada tabela entre as tabelas (o editor usa a mesma contagem).
  const blocos = parseNota(texto)
  const ordemTabela = blocos.map((_, i) => blocos.slice(0, i).filter(b => b.tipo === 'tabela').length)

  function salvarLarguras(i: number, larguras: number[]) {
    onAlterar?.(serializarNota(blocos.map((b, j) => j === i && b.tipo === 'tabela' ? { ...b, larguras } : b)))
  }

  return (
    <div className="space-y-1.5">
      {blocos.map((bloco, i) => {
        if (bloco.tipo === 'texto') {
          return bloco.texto.trim() === '' ? null : (
            <p key={i} onPointerDown={e => e.stopPropagation()}
              className="text-[14px] leading-snug whitespace-pre-wrap break-words cursor-text min-h-[20px]"
              style={{ color: cor }}>
              {bloco.texto}
            </p>
          )
        }
        const tab = ordemTabela[i]
        return (
          <table key={i} className="w-full table-fixed border-collapse text-[13px] leading-snug" style={{ color: cor }}>
            <Colunas larguras={arrasto?.texto === texto && arrasto.tab === tab ? arrasto.larguras : bloco.larguras} />
            <tbody>
              {bloco.linhas.map((linha, lin) => (
                <tr key={lin} className={ehLinhaTotal(linha) ? 'font-bold bg-black/10' : undefined}>
                  {linha.map((celula, col) => {
                    const exibido = ehSoma(celula) ? totalDaColuna(bloco.linhas, lin, col) : celula
                    const titulo = lin === 0 && bloco.linhas.length > 1 && numeroBR(celula) === null
                    const marcada = selecao?.tab === tab && selecao.col === col
                      && lin >= Math.min(selecao.de, selecao.ate) && lin <= Math.max(selecao.de, selecao.ate)
                    return (
                      <td key={col} data-tab={tab} data-lin={lin} data-col={col}
                        onPointerDown={titulo ? e => e.stopPropagation() : e => iniciarSelecao(e, bloco.linhas, tab, lin, col)}
                        onClick={titulo && onSomar ? () => selecionarColuna(bloco.linhas, tab, col) : undefined}
                        title={titulo && onSomar ? 'Clique para somar a coluna' : undefined}
                        className={`relative border border-black/25 px-1 py-0.5 break-words align-top h-[22px]
                          ${titulo ? 'font-bold cursor-pointer' : 'cursor-cell'} ${numeroBR(exibido) !== null ? 'text-right tabular-nums' : ''}`}
                        style={marcada ? { background: 'rgba(0,0,0,0.22)' } : undefined}>
                        {exibido}
                        {onAlterar && lin === 0 && col < linha.length - 1 && (
                          <AlcaColuna indice={col}
                            aoMover={larguras => setArrasto({ texto, tab, larguras })}
                            aoSoltar={larguras => salvarLarguras(i, larguras)} />
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )
      })}
    </div>
  )
}
