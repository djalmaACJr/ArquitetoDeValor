// Transforma a frase falada ("gastei 45 reais no mercado ontem no Nubank") nos
// campos de um lançamento. O usuário sempre revisa antes de salvar.
export interface LancamentoFalado {
  tipo: 'RECEITA' | 'DESPESA'
  valor: number | null
  descricao: string
  data: string
  contaId: string | null
  categoriaId: string | null
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function somarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** Data ISO, ou null se o dia não existe no mês. */
function montarData(ano: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? d.toISOString().slice(0, 10) : null
}

type Tirar = (re: RegExp, achado?: RegExpExecArray) => RegExpExecArray | null

/** Data falada ("ontem", "amanhã", "10 de novembro", "dia 10/11", "dia 5"); sem nada, vale hoje. Retira o trecho do texto. */
function extrairData(tirar: Tirar, hoje: string, futuro = false): string {
  // "10 de novembro" ou "dia 10/11"; sem ano, vale o corrente.
  const porExtenso = tirar(new RegExp(`\\b((no|em)\\s+)?(dia\\s+)?(\\d{1,2}|primeiro)\\s+de\\s+(${MESES.join('|')})(\\s+de\\s+(\\d{4}))?\\b`))
  const numerica = porExtenso ? null : tirar(/\b(dia|em)\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/)
  const falada = porExtenso
    ? montarData(Number(porExtenso[7] ?? hoje.slice(0, 4)), MESES.indexOf(porExtenso[5]) + 1,
      porExtenso[4] === 'primeiro' ? 1 : Number(porExtenso[4]))
    : numerica
      ? montarData(Number(numerica[4] ?? hoje.slice(0, 4)), Number(numerica[3]), Number(numerica[2]))
      : null

  let data = hoje
  let diaSemana: RegExpExecArray | null
  if (falada) data = falada
  else if (tirar(/\banteontem\b/)) data = somarDias(hoje, -2)
  else if (tirar(/\bontem\b/)) data = somarDias(hoje, -1)
  else if (tirar(/\bdepois de amanha\b/)) data = somarDias(hoje, 2)
  else if (tirar(/\bamanha\b/)) data = somarDias(hoje, 1)
  else if (futuro && (diaSemana = tirar(/\b(?:(?:na|no|em|para|pra|nesta|neste)\s+)?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira|\s+feira)?\b(?:\s+que\s+vem)?/))) {
    // Dia da semana falado: a próxima vez que ele chega (se hoje é o dia, daqui a uma semana).
    const alvo = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'].indexOf(diaSemana[1])
    const atual = new Date(`${hoje}T12:00:00Z`).getUTCDay()
    data = somarDias(hoje, ((alvo - atual + 6) % 7) + 1)
  }
  else if (!tirar(/\bhoje\b/)) {
    const m = tirar(/\b(no\s+)?dia\s+(\d{1,2})\b/)
    const dia = m ? Number(m[2]) : 0
    const ultimo = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 0)).getUTCDate()
    if (dia >= 1 && dia <= ultimo) data = `${hoje.slice(0, 8)}${String(dia).padStart(2, '0')}`
  }
  return data
}

export function interpretarComando(
  frase: string, contas: { id: string; nome: string }[], hoje: string,
  categorias: { id: string; nome: string }[] = [],
): LancamentoFalado {
  // `base` (sem acento) e `texto` têm o mesmo tamanho: o que se remove de uma sai da outra.
  let texto = frase.normalize('NFC').trim()
  let base = semAcento(texto)
  const tirar = (re: RegExp, achado?: RegExpExecArray): RegExpExecArray | null => {
    const m = achado ?? re.exec(base)
    if (!m) return null
    const [i, f] = [m.index, m.index + m[0].length]
    texto = `${texto.slice(0, i)} ${texto.slice(f)}`
    base = `${base.slice(0, i)} ${base.slice(f)}`
    return m
  }

  // Verbo de gasto manda. "no crédito" e "cartão de crédito" são forma de pagar, não receita.
  const tipo = !/\b(gastei|paguei|comprei|despesa|gasto)\b/.test(base)
    && /\b(recebi|recebido|recebida|recebemos|recebimento|receita|ganhei|entrou|entrada|salario|me (pagou|pagaram|transferiu|mandou))\b|(?<!\b(no|cartao|cartao de) )\bcredito\b/.test(base)
    ? 'RECEITA' : 'DESPESA'

  // Contas primeiro (nome mais longo antes), para "nubank" não ficar na descrição.
  let contaId: string | null = null
  for (const c of [...contas].sort((a, b) => b.nome.length - a.nome.length)) {
    if (tirar(new RegExp(`(\\b(no|na|pelo|pela|com|do|da|em)\\s+)?(cartao\\s+(de\\s+credito\\s+)?|conta\\s+)?((do|da)\\s+)?\\b${escapar(semAcento(c.nome))}\\b`))) {
      contaId = c.id
      break
    }
  }

  // Categoria. Dita como "categoria X", sai da descrição; só o nome solto
  // preenche o campo e continua na descrição ("recebi 1.200 de salário").
  let categoriaId: string | null = null
  const porTamanho = [...categorias].sort((a, b) => b.nome.length - a.nome.length)
  for (const c of porTamanho) {
    if (tirar(new RegExp(`(\\b(na|da|com a|em)\\s+)?\\bcategoria\\s+((de|da|do)\\s+)?${escapar(semAcento(c.nome))}(?!\\w)`))) {
      categoriaId = c.id
      break
    }
  }
  categoriaId ??= porTamanho.find((c) =>
    new RegExp(`(?<!\\w)${escapar(semAcento(c.nome))}(?!\\w)`).test(base))?.id ?? null

  const data = extrairData(tirar, hoje)

  // "R$ 1.234,56", "45 reais e 50 centavos", "2 mil e 500", "45". Havendo mais de
  // um número, vale o que veio com "R$" ou "reais" ("2 pizzas por 80 reais").
  let valor: number | null = null
  const reValor = /(r\$\s*)?\b(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?:\s*(mil)\b(?:\s+(?:e\s+)?(\d{1,3})\b(?!\s*centavos))?)?(?:\s*(reais|real)\b)?(?:\s+e\s+(\d{1,2})\b(?:\s+centavos)?)?/g
  const numeros = [...base.matchAll(reValor)]
  const v = tirar(reValor, numeros.find((m) => m[1] || m[6]) ?? numeros[0])
  if (v) {
    const inteiro = Number(v[2].replace(/\./g, '')) * (v[4] ? 1000 : 1) + Number(v[5] ?? 0)
    // ",5" são 50 centavos; "e 5 centavos" são 5.
    const centavos = v[3] ? Number(v[3].padEnd(2, '0')) : Number(v[7] ?? 0)
    valor = inteiro + centavos / 100
  }

  tirar(/^\s*(gastei|paguei|comprei|recebi|ganhei|entrou|lancar|lanca|registrar|anotar|(uma?\s+)?(despesa|receita|entrada|gasto|credito))\b(\s+de\b)?/)
  // Pontuação órfã do que foi retirado ("Fulano , ,").
  let descricao = texto.replace(/\s+/g, ' ').replace(/( [.,;])+(?= |$)/g, '').replace(/^[\s.,;]+|[\s.,;]+$/g, '')
  // Preposições que sobram nas pontas.
  const sobra = /^(de|do|da|no|na|em|com|o|a|um|uma|para|pra|por)\s+|\s+(de|do|da|no|na|em|com|para|pra|por)$/i
  while (sobra.test(descricao)) descricao = descricao.replace(sobra, '').trim()
  if (descricao) descricao = descricao[0].toUpperCase() + descricao.slice(1)

  return { tipo, valor, descricao, data, contaId, categoriaId }
}

// ── Lembretes e notas faladas ───────────────────────────────────

export type TipoComando = 'LANCAMENTO' | 'LEMBRETE' | 'NOTA'

/** O que a frase pede: "lembrar de…", "nota: …" ou (padrão) um lançamento. */
export function tipoDoComando(frase: string): TipoComando {
  const b = semAcento(frase).trim()
  if (/^(me\s+)?(lembr(e|a|ar)|avis(e|a|ar)|agend(a|e|ar)|marc(a|ar|que))\b/.test(b)
    || /^((criar?|crie|novo|nova|adicionar?|adicione|fazer|faca)\s+(um\s+|uma\s+)?)?(lembrete|evento|compromisso)\b/.test(b)) return 'LEMBRETE'
  if (/^((criar?|crie|nova|novo|adicionar?|adicione|fazer|faca)\s+(uma\s+)?)?(nota|anotacao)\b/.test(b)) return 'NOTA'
  // "anotar" sozinho também é verbo de lançamento ("anotar 30 no mercado"): com número, fica lançamento.
  if (/^(anotar|anota|anote)\b/.test(b) && !/\d/.test(b)) return 'NOTA'
  return 'LANCAMENTO'
}

export interface LembreteFalado { descricao: string; data: string; hora: string | null }

const pad = (n: number) => String(n).padStart(2, '0')

/** "às 15h", "as 15:30", "às 9 e meia", "3 da tarde", "15 horas" → HH:MM. Hora inválida é ignorada. */
function extrairHora(tirar: Tirar): string | null {
  const m = tirar(/\b(?:as\s+(\d{1,2})(?:\s*(?::|h|horas?)\s*(\d{2})?|\s+e\s+(meia))?|(\d{1,2})(?::(\d{2})|h(\d{2})?|\s*horas?))(?:\s+da\s+(manha|tarde|noite|madrugada))?(?!\d)/)
  if (!m) return null
  let h = Number(m[1] ?? m[4])
  const min = m[3] ? 30 : Number(m[2] ?? m[5] ?? m[6] ?? 0)
  const periodo = m[7]
  if ((periodo === 'tarde' || periodo === 'noite') && h < 12) h += 12
  if (h > 23 || min > 59) return null
  return `${pad(h)}:${pad(min)}`
}

export function interpretarLembrete(frase: string, hoje: string): LembreteFalado {
  let texto = frase.normalize('NFC').trim()
  let base = semAcento(texto)
  const tirar: Tirar = (re, achado) => {
    const m = achado ?? re.exec(base)
    if (!m) return null
    const [i, f] = [m.index, m.index + m[0].length]
    texto = `${texto.slice(0, i)} ${texto.slice(f)}`
    base = `${base.slice(0, i)} ${base.slice(f)}`
    return m
  }
  const data = extrairData(tirar, hoje, true)
  const hora = extrairHora(tirar)
  tirar(/^\s*(?:(?:me\s+)?(?:lembr(?:e|a|ar)|avis(?:e|a|ar))|(?:(?:criar?|crie|novo|nova|adicionar?|adicione|fazer|faca|marcar?|marque|agendar?|agende)\s+(?:um\s+|uma\s+)?)?(?:lembrete|evento|compromisso)|marcar?|marque|agendar?|agende)\b(?:\s+(?:de|do|da|que|para|pra)\b|\s*:)?/)
  let descricao = texto.replace(/\s+/g, ' ').replace(/( [.,;])+(?= |$)/g, '').replace(/^[\s.,;:]+|[\s.,;:]+$/g, '')
  const sobra = /^(de|do|da|no|na|em|com|o|a|um|uma|para|pra|por|que|me|as)\s+|\s+(de|do|da|no|na|em|com|para|pra|por|as|a|e)$/i
  while (sobra.test(descricao)) descricao = descricao.replace(sobra, '').trim()
  if (descricao) descricao = descricao[0].toUpperCase() + descricao.slice(1)
  return { descricao, data, hora }
}

/** "Nota: comprar tinta" → "Comprar tinta". Sem o gatilho, devolve a frase como falada. */
export function interpretarNota(frase: string): string {
  const texto = frase.normalize('NFC').trim()
  const m = /^\s*(?:(?:criar?|crie|nova|novo|adicionar?|adicione|fazer|faca)\s+(?:uma\s+)?)?(?:nota|anotacao|anotar|anota|anote)\b\s*(?::|,)?\s*(?:(?:que|de|sobre)\b)?/i
    .exec(semAcento(texto))
  const resto = (m ? texto.slice(m[0].length) : texto).replace(/\s+/g, ' ').replace(/^[\s.,;:]+|[\s.,;:]+$/g, '')
  return resto ? resto[0].toUpperCase() + resto.slice(1) : ''
}
