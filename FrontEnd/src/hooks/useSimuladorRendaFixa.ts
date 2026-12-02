import { useEffect, useMemo, useState } from 'react'
import { useIndicesEconomicos } from './useIndicesEconomicos'
import {
  PRODUTOS_PADRAO, compararProdutos,
  type EntradaSimulacao, type Premissas, type ProdutoId, type ProdutoSim,
} from '../lib/simuladorRendaFixa'

export interface FormSimulador {
  valorInicial: number | null
  aporteMensal: number | null
  periodico: boolean
  aporteNoInicio: boolean
  prazo: number            // quantidade
  prazoUnidade: 'M' | 'A' | 'D'   // meses, anos ou dias (como nos internet bankings)
  escolhido: ProdutoId
}

const FORM_INICIAL: FormSimulador = {
  valorInicial: 10000, aporteMensal: 500, periodico: false, aporteNoInicio: true,
  prazo: 730, prazoUnidade: 'D', escolhido: 'CDB',
}

// Premissas editáveis em texto (null = usa o valor atual do BCB). Taxas dos
// produtos também são editáveis: guardamos só as alteradas por id.
export function useSimuladorRendaFixa() {
  const { atual, serie, loading } = useIndicesEconomicos(['CDI', 'SELIC', 'IPCA'])
  const [form, setForm] = useState<FormSimulador>(FORM_INICIAL)
  const [premEdit, setPremEdit] = useState<Partial<Premissas>>({})
  const [taxas, setTaxas] = useState<Partial<Record<ProdutoId, number>>>({})
  // Cenário futuro: Selic/IPCA que mudam a partir de certo ano (ano 2 em diante; o ano 1 usa as
  // premissas acima). Só o que o usuário editou fica aqui — o resto herda o ano anterior.
  const [cenarioAtivo, setCenarioAtivo] = useState(false)
  const [editSelic, setEditSelic] = useState<Record<number, number>>({})
  const [editIpca, setEditIpca] = useState<Record<number, number>>({})

  // IPCA: a série é mensal (% no mês) — anualiza os últimos 12 meses disponíveis.
  const ipcaAnual = useMemo(() => {
    const s = serie('IPCA').slice(-12)
    if (s.length < 12) return null
    return (s.reduce((acc, p) => acc * (1 + p.valor / 100), 1) - 1) * 100
  }, [serie])

  const auto: Premissas = useMemo(() => ({
    cdiAA:   atual('CDI')?.valor ?? 14.65,
    selicAA: atual('SELIC')?.valor ?? 14.75,
    selicOverAA: atual('SELIC')?.over?.valor,
    ipcaAA:  ipcaAnual ?? 4.5,
    trAA:    0,
  }), [atual, ipcaAnual])

  const base: Premissas = { ...auto, ...premEdit }

  // Ao mudar a Selic editada, o over derivado deve acompanhar.
  useEffect(() => {
    if (premEdit.selicAA != null && premEdit.selicOverAA == null) {
      setPremEdit((p) => ({ ...p, selicOverAA: (p.selicAA ?? 0) - 0.10 }))
    }
  }, [premEdit.selicAA, premEdit.selicOverAA])

  // Dias: mínimo 30 (abaixo disso incide IOF, não calculado). Meses fracionários só no prazo em dias.
  const meses = form.prazoUnidade === 'D'
    ? Math.max(30, Math.min(18250, Math.round(form.prazo))) * 12 / 365
    : Math.max(1, Math.min(600, Math.round(form.prazo * (form.prazoUnidade === 'A' ? 12 : 1))))
  const entrada: EntradaSimulacao = {
    valorInicial: form.valorInicial ?? 0,
    aporteMensal: form.periodico ? (form.aporteMensal ?? 0) : 0,
    meses,
    aporteNoInicio: form.aporteNoInicio,
  }

  const nAnos = Math.min(40, Math.ceil(meses / 12))

  // Valor efetivo por ano (índice 0 = ano 1): edição do usuário ou herança do ano anterior.
  const trilha = useMemo(() => {
    const selic: number[] = [], ipca: number[] = []
    for (let a = 0; a < nAnos; a++) {
      selic.push(a === 0 ? base.selicAA : editSelic[a] ?? selic[a - 1])
      ipca.push(a === 0 ? base.ipcaAA : editIpca[a] ?? ipca[a - 1])
    }
    return { selic, ipca }
  }, [nAnos, base.selicAA, base.ipcaAA, editSelic, editIpca])

  const premissas: Premissas = cenarioAtivo ? { ...base, cenario: { selicAA: trilha.selic, ipcaAA: trilha.ipca } } : base

  const anosCenario = trilha.selic.slice(1).map((selic, i) => ({
    ano: i + 2, selic, ipca: trilha.ipca[i + 1],
    selicEditada: editSelic[i + 1] != null, ipcaEditada: editIpca[i + 1] != null,
  }))

  const setAnoCenario = (ano: number, campo: 'selic' | 'ipca', valor: number | null) => {
    const set = campo === 'selic' ? setEditSelic : setEditIpca
    set((prev) => {
      const novo = { ...prev }
      if (valor == null) delete novo[ano - 1]; else novo[ano - 1] = valor
      return novo
    })
  }

  // Exemplos de trajetória da Selic (editáveis depois): queda de 1,5 p.p./ano até 8% ou alta de 1 p.p./ano até 20%.
  const aplicarPreset = (tipo: 'QUEDA' | 'ALTA' | 'LIMPAR') => {
    setEditIpca({})
    if (tipo === 'LIMPAR') { setEditSelic({}); return }
    const novo: Record<number, number> = {}
    let v = base.selicAA
    for (let a = 1; a < nAnos; a++) {
      v = tipo === 'QUEDA' ? Math.max(8, v - 1.5) : Math.min(20, v + 1)
      novo[a] = Math.round(v * 100) / 100
    }
    setEditSelic(novo)
    setCenarioAtivo(true)
  }

  const produtos: ProdutoSim[] = PRODUTOS_PADRAO.map((p) => ({ ...p, taxa: taxas[p.id] ?? p.taxa }))
  const temAporte = entrada.valorInicial > 0 || entrada.aporteMensal > 0
  const linhas = useMemo(
    () => (temAporte ? compararProdutos(produtos, entrada, premissas, form.escolhido) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [temAporte, JSON.stringify(produtos), JSON.stringify(entrada), JSON.stringify(premissas), form.escolhido],
  )

  return {
    loading, form, setForm, premissas, auto, premEdit, setPremEdit,
    cenarioAtivo, setCenarioAtivo, anosCenario, setAnoCenario, aplicarPreset, nAnos,
    taxas, setTaxas, produtos, entrada, linhas,
    resetarPremissas: () => setPremEdit({}),
  }
}
