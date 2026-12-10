// Transforma a frase falada ("gastei 45 reais no mercado ontem no Nubank") nos
// campos de um lançamento. O usuário sempre revisa antes de salvar.
export interface LancamentoFalado {
  tipo: 'RECEITA' | 'DESPESA'
  valor: number | null
  descricao: string
  data: string
  contaId: string | null
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function somarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function interpretarComando(
  frase: string, contas: { id: string; nome: string }[], hoje: string,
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

  const tipo = /\b(recebi|receita|ganhei|entrou|entrada|salario)\b/.test(base) ? 'RECEITA' : 'DESPESA'

  // Contas primeiro (nome mais longo antes), para "nubank" não ficar na descrição.
  let contaId: string | null = null
  for (const c of [...contas].sort((a, b) => b.nome.length - a.nome.length)) {
    if (tirar(new RegExp(`(\\b(no|na|pelo|pela|com|do|da|em)\\s+)?(cartao\\s+|conta\\s+)?\\b${escapar(semAcento(c.nome))}\\b`))) {
      contaId = c.id
      break
    }
  }

  let data = hoje
  if (tirar(/\banteontem\b/)) data = somarDias(hoje, -2)
  else if (tirar(/\bontem\b/)) data = somarDias(hoje, -1)
  else if (tirar(/\bamanha\b/)) data = somarDias(hoje, 1)
  else if (!tirar(/\bhoje\b/)) {
    const m = tirar(/\b(no\s+)?dia\s+(\d{1,2})\b/)
    const dia = m ? Number(m[2]) : 0
    const ultimo = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 0)).getUTCDate()
    if (dia >= 1 && dia <= ultimo) data = `${hoje.slice(0, 8)}${String(dia).padStart(2, '0')}`
  }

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

  tirar(/^\s*(gastei|paguei|comprei|recebi|ganhei|entrou|lancar|lanca|registrar|anotar|(uma\s+)?(despesa|receita|entrada|gasto))\b(\s+de\b)?/)
  let descricao = texto.replace(/\s+/g, ' ').trim()
  // Preposições que sobram nas pontas.
  const sobra = /^(de|do|da|no|na|em|com|o|a|um|uma|para|pra|por)\s+|\s+(de|do|da|no|na|em|com|para|pra|por)$/i
  while (sobra.test(descricao)) descricao = descricao.replace(sobra, '').trim()
  descricao = descricao.replace(/[.,;]+$/, '')
  if (descricao) descricao = descricao[0].toUpperCase() + descricao.slice(1)

  return { tipo, valor, descricao, data, contaId }
}
