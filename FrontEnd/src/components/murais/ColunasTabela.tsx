import { arrastarPonteiro } from '../../lib/arrastarPonteiro'

const COLUNA_MIN = 30

/** Larguras das colunas (pesos relativos); sem elas, o navegador divide por igual. */
export function Colunas({ larguras }: { larguras?: number[] }) {
  if (!larguras) return null
  const soma = larguras.reduce((s, l) => s + l, 0)
  return <colgroup>{larguras.map((l, i) => <col key={i} style={{ width: `${(l / soma) * 100}%` }} />)}</colgroup>
}

/** Alça na borda direita de uma célula da 1ª linha: arrastar alarga a coluna e
    estreita a vizinha, como no Excel (a tabela não passa da largura da nota). */
export function AlcaColuna({ indice, aoMover, aoSoltar }: {
  indice: number
  aoMover: (larguras: number[]) => void
  aoSoltar?: (larguras: number[]) => void
}) {
  function iniciar(e: React.PointerEvent<HTMLSpanElement>) {
    e.preventDefault()
    e.stopPropagation()
    const celulas = e.currentTarget.closest('tr')?.cells
    if (!celulas) return
    const antes = [...celulas].map(c => c.offsetWidth)
    const inicioX = e.clientX
    let atual: number[] | null = null
    arrastarPonteiro(
      ev => {
        const minimo = Math.min(0, COLUNA_MIN - antes[indice])
        const maximo = Math.max(0, antes[indice + 1] - COLUNA_MIN)
        const d = Math.round(Math.min(maximo, Math.max(minimo, ev.clientX - inicioX)))
        atual = [...antes]
        atual[indice] += d
        atual[indice + 1] -= d
        aoMover(atual)
      },
      () => { if (atual) aoSoltar?.(atual) },
    )
  }

  return (
    <span onPointerDown={iniciar} onClick={e => e.stopPropagation()} title="Arraste para ajustar a largura"
      className="absolute top-0 -right-1 z-10 w-2 h-full cursor-col-resize touch-none hover:bg-black/30" />
  )
}
