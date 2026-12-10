// Previsão de caixa: saldo dia a dia a partir do saldo no fim do mês anterior
// mais os lançamentos (qualquer status, como no cálculo de saldo do sistema).
export interface LancamentoCaixa {
  data: string; conta_id: string; tipo: 'RECEITA' | 'DESPESA'; valor: number; descricao: string
}
export interface DiaPrevisto {
  data: string; saldo: number; entradas: number; saidas: number
  itens: LancamentoCaixa[]
}
export interface PrevisaoCaixa {
  dias: DiaPrevisto[]          // de `hoje` até `fim`
  saldoHoje: number
  saldoFinal: number
  menor: DiaPrevisto
  primeiroNegativo: DiaPrevisto | null
}

const c2 = (v: number) => Math.round(v * 100) / 100

function diaSeguinte(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function preverCaixa(p: {
  saldoBase: Record<string, number> // por conta, no fim do mês anterior a `hoje`
  lancamentos: LancamentoCaixa[]    // do 1º dia do mês de `hoje` em diante
  contaIds: string[]
  hoje: string
  fim: string
}): PrevisaoCaixa {
  const contas = new Set(p.contaIds)
  const inicioMes = `${p.hoje.slice(0, 7)}-01`
  let saldo = p.contaIds.reduce((s, id) => s + Number(p.saldoBase[id] ?? 0), 0)

  const porDia = new Map<string, LancamentoCaixa[]>()
  for (const l of p.lancamentos) {
    if (!contas.has(l.conta_id) || l.data < inicioMes || l.data > p.fim) continue
    const lista = porDia.get(l.data) ?? []
    lista.push(l)
    porDia.set(l.data, lista)
  }

  const dias: DiaPrevisto[] = []
  for (let data = inicioMes; data <= p.fim; data = diaSeguinte(data)) {
    const itens = porDia.get(data) ?? []
    let entradas = 0, saidas = 0
    for (const l of itens) {
      if (l.tipo === 'RECEITA') entradas += Number(l.valor)
      else saidas += Number(l.valor)
    }
    saldo = c2(saldo + entradas - saidas)
    if (data >= p.hoje) dias.push({ data, saldo, entradas: c2(entradas), saidas: c2(saidas), itens })
  }

  const menor = dias.reduce((m, d) => (d.saldo < m.saldo ? d : m), dias[0])
  return {
    dias,
    saldoHoje: dias[0].saldo,
    saldoFinal: dias[dias.length - 1].saldo,
    menor,
    primeiroNegativo: dias.find((d) => d.saldo < 0) ?? null,
  }
}
