import { blocosEditaveis, inserirTabela, linhaTotal, notaContem, numeroBR, parseNota, posicaoNovaLinha, serializarNota, somaDeValores, totalDaColuna } from '../FrontEnd/src/lib/tabelaNota'
import { paraExpressao } from '../FrontEnd/src/lib/expressaoNota'

describe('Tabelas nas notas', () => {
  it('CA-TAB01 — ida e volta preserva texto, tabela e espaços digitados', () => {
    const texto = 'Contas\n| Item | Valor |\n| Luz  | 120,50 |\n|  |  |\ntotal'
    expect(serializarNota(parseNota(texto))).toBe(texto)
    expect(serializarNota(blocosEditaveis('| a |'))).toBe('| a |')
    expect(parseNota('| Luz  |')).toEqual([{ tipo: 'tabela', linhas: [['Luz ']] }])
  })

  it('CA-TAB02 — inserir tabela substitui o "Nova nota" e não funde duas tabelas', () => {
    const uma = inserirTabela('Nova nota')
    expect(parseNota(uma)).toHaveLength(1)
    expect(parseNota(inserirTabela(uma)).filter(b => b.tipo === 'tabela')).toHaveLength(2)
  })

  it('CA-TAB03 — soma só os valores numéricos da coluna', () => {
    expect(numeroBR('R$ 1.234,56')).toBe(1234.56)
    expect(numeroBR('10%')).toBeNull()
    expect(somaDeValores(['Valor', '1.200,50', '', '-30', '5'])).toBe('1200,5 - 30 + 5')
    expect(somaDeValores(['a', ''])).toBeNull()
  })

  it('CA-TAB05 — linha de total soma acima, ignora o título e fica no fim', () => {
    const linhas = [['Item', '2026'], ['Luz', '1.200,50'], ['Agua', '80']]
    linhas.push(linhaTotal(linhas))
    expect(linhas[3]).toEqual(['Total', '=soma'])
    expect(totalDaColuna(linhas, 3, 1)).toBe('1.280,50')
    expect(totalDaColuna(linhas, 3, 0)).toBe('')
    expect(posicaoNovaLinha(linhas)).toBe(3)
  })

  it('CA-TAB06 — larguras das colunas vão e voltam no texto', () => {
    const texto = '| ~120 | ~60 |\n| Item | Valor |'
    expect(parseNota(texto)).toEqual([{ tipo: 'tabela', linhas: [['Item', 'Valor']], larguras: [120, 60] }])
    expect(serializarNota(parseNota(texto))).toBe(texto)
  })

  it('CA-TAB07 — busca ignora acento, maiúscula e a marcação da tabela', () => {
    const texto = 'Contas\n| ~120 | ~60 |\n| Item | Valor |\n| Água | 80 |'
    expect(notaContem(texto, 'agua')).toBe(true)
    expect(notaContem(texto, 'CONTAS')).toBe(true)
    expect(notaContem(texto, '120')).toBe(false)
    expect(notaContem(texto, 'luz')).toBe(false)
  })

  it('CA-TAB04 — coluna de números selecionada no texto vira soma', () => {
    expect(paraExpressao('10\n20,5\n\n1.000')).toBe('10 + 20.5 + 1000')
  })
})
