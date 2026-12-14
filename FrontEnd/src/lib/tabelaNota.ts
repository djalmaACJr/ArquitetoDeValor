/** Tabelas dentro do texto de uma nota: linhas "| a | b |" consecutivas. O texto
    continua sendo o único dado salvo (sem coluna nova no banco). */
export type BlocoNota =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'tabela'; linhas: string[][]; larguras?: number[] }

const LINHA_TABELA = /^\s*\|.*\|\s*$/
// "| ~120 | ~60 |" antes da tabela: larguras das colunas ajustadas pelo usuário.
const LINHA_LARGURAS = /^\s*\|(\s*~\d+\s*\|)+\s*$/

// Tira só UM espaço de cada lado (o que `serializarNota` põe): aparar tudo
// impediria digitar um espaço dentro da célula.
function celulas(linha: string): string[] {
  return linha.trim().slice(1, -1).split('|').map(c => c.replace(/^ /, '').replace(/ $/, ''))
}

export function parseNota(texto: string): BlocoNota[] {
  const blocos: BlocoNota[] = []
  const todas = texto.split('\n')
  for (const [i, linha] of todas.entries()) {
    const ultimo = blocos[blocos.length - 1]
    if (ultimo?.tipo !== 'tabela' && LINHA_LARGURAS.test(linha) && LINHA_TABELA.test(todas[i + 1] ?? '')) {
      blocos.push({ tipo: 'tabela', linhas: [], larguras: celulas(linha).map(c => Number(c.slice(1))) })
    } else if (LINHA_TABELA.test(linha)) {
      if (ultimo?.tipo === 'tabela') ultimo.linhas.push(celulas(linha))
      else blocos.push({ tipo: 'tabela', linhas: [celulas(linha)] })
    } else if (ultimo?.tipo === 'texto') ultimo.texto += `\n${linha}`
    else blocos.push({ tipo: 'texto', texto: linha })
  }
  // Toda linha da tabela com o mesmo número de colunas.
  for (const b of blocos) {
    if (b.tipo !== 'tabela') continue
    const colunas = Math.max(...b.linhas.map(l => l.length))
    for (const l of b.linhas) while (l.length < colunas) l.push('')
    if (b.larguras && b.larguras.length !== colunas) delete b.larguras
  }
  return blocos
}

/** Blocos pro editor: sempre há onde digitar antes e depois de uma tabela. */
export function blocosEditaveis(texto: string): BlocoNota[] {
  const blocos = parseNota(texto)
  if (blocos[0]?.tipo === 'tabela') blocos.unshift({ tipo: 'texto', texto: '' })
  if (blocos[blocos.length - 1]?.tipo === 'tabela') blocos.push({ tipo: 'texto', texto: '' })
  return blocos
}

export function serializarNota(blocos: BlocoNota[]): string {
  const vazio = (b?: BlocoNota) => b?.tipo === 'texto' && b.texto === ''
  let inicio = 0, fim = blocos.length
  while (inicio < fim && vazio(blocos[inicio])) inicio++
  while (fim > inicio && vazio(blocos[fim - 1])) fim--
  return blocos.slice(inicio, fim)
    .map(b => {
      if (b.tipo === 'texto') return b.texto
      const larguras = b.larguras ? [b.larguras.map(l => `~${l}`)] : []
      return [...larguras, ...b.linhas].map(l => `|${l.map(c => ` ${c} `).join('|')}|`).join('\n')
    })
    .join('\n')
}

/** Acrescenta uma tabela nova no fim da nota (o "Nova nota" inicial some). */
export function inserirTabela(texto: string): string {
  const base = texto.trim() === 'Nova nota' ? '' : texto.trimEnd()
  const tabela = serializarNota([{ tipo: 'tabela', linhas: [['Item', 'Valor'], ['', ''], ['', '']] }])
  if (!base) return tabela
  // Linha em branco entre duas tabelas, senão virariam uma só.
  const ultima = base.split('\n').pop() ?? ''
  return `${base}${LINHA_TABELA.test(ultima) ? '\n\n' : '\n'}${tabela}`
}

/** "R$ 1.234,56", "-50" ou "12.5" → número; qualquer outra coisa → null. */
export function numeroBR(valor: string): number | null {
  const s = valor.replace(/R\$|\s/g, '')
  if (/^[+-]?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'))
  return /^[+-]?\d+\.\d+$/.test(s) ? Number(s) : null
}

// Célula "=soma": soma automática do que está acima na coluna.
export const ehSoma = (celula: string) => celula.trim().toLowerCase() === '=soma'
export const ehLinhaTotal = (linha: string[]) => linha.some(ehSoma)

/** Onde entra uma linha nova: antes da linha de total, se houver. */
export function posicaoNovaLinha(linhas: string[][]): number {
  const total = linhas.findIndex(ehLinhaTotal)
  return total < 0 ? linhas.length : total
}

/** Linha "Total": soma em cada coluna; a primeira só leva o rótulo se não tiver números. */
export function linhaTotal(linhas: string[][]): string[] {
  const rotulo = linhas[0].length > 1 && !linhas.slice(1).some(l => numeroBR(l[0]) !== null)
  return linhas[0].map((_, col) => col === 0 && rotulo ? 'Total' : '=soma')
}

/** Valor exibido numa célula "=soma" (vazio se a coluna não tem números). A
    primeira linha é o título e não entra na conta. */
export function totalDaColuna(linhas: string[][], lin: number, col: number): string {
  const numeros = linhas.slice(1, lin).map(l => numeroBR(l[col])).filter(n => n !== null)
  if (!numeros.length) return ''
  const casas = numeros.every(Number.isInteger) ? 0 : 2
  return numeros.reduce((s, n) => s + n, 0)
    .toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: 2 })
}

// Sem acentos e em minúsculas, pra "agua" achar "Água".
const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** A busca olha o texto corrido e as células, não a marcação das tabelas. */
export function notaContem(texto: string, termo: string): boolean {
  const visivel = texto.split('\n').filter(l => !LINHA_LARGURAS.test(l)).join('\n').replace(/\|/g, ' ')
  return normalizar(visivel).includes(normalizar(termo.trim()))
}

/** Conta que soma os valores numéricos da lista (o resto é ignorado). */
export function somaDeValores(valores: string[]): string | null {
  let expr = ''
  for (const v of valores) {
    const n = numeroBR(v)
    if (n === null) continue
    const abs = String(Math.abs(n)).replace('.', ',')
    if (expr) expr += `${n < 0 ? ' - ' : ' + '}${abs}`
    else expr = n < 0 ? `-${abs}` : abs
  }
  return expr || null
}
