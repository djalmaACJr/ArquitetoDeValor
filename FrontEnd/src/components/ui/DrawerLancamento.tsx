// src/components/ui/DrawerLancamento.tsx
// Componente único de criação/edição de lançamento
// Usado em: LancamentosPage, DashboardPage, RelatoriosPage

import { useState, useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { Repeat2, Trash2, Zap, Sparkles } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useContextoUserId } from '../../hooks/useEspacoAtivo'
import { qk } from '../../lib/queryKeys'
import { useContas } from '../../hooks/useContas'
import { useCategorias } from '../../hooks/useCategorias'
import { useTiposDividendo } from '../../hooks/useTiposDividendo'
import { useInvestimentosAtivos } from '../../hooks/useInvestimentosAtivos'
import { apiFetch, apiMutate } from '../../lib/api'
import { formatBRL, formatData, parsearValorBR, hojeLocal, dataParaYMD } from '../../lib/utils'
import { buscarSugestoes, buscarTodasSugestoes, salvarSugestao, type SugestaoLancamento } from '../../hooks/useAssistente'
// Logger desativado — reativar removendo o comentário desta linha e dos log() abaixo
// import { log } from '../../lib/logger'
import {
  Drawer, Field, Input, SearchableSelect, Toggle,
  BtnSalvar, BtnCancelar, Segmented, ModalExcluir,
} from './shared'
import { CampoData, type CampoDataHandle } from './CampoData'
import Calculadora, { type InfoConversaoDolar } from './Calculadora'
import type { Lancamento } from '../../hooks/useLancamentos'

// Função para inferir parâmetros de recorrência a partir das parcelas
function inferirParametrosRecorrencia(parcelas: Lancamento[]): {
  intervalo: number;
  frequencia: string;
} {
  if (parcelas.length < 2) {
    return { intervalo: 1, frequencia: 'MENSAL' }
  }

  // Transferências trazem as duas pernas (mesma data): conta só a saída.
  // Ordenar por data
  const ordenadas = parcelas.filter(p => !(p.id_par_transferencia && p.tipo === 'RECEITA')).sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime())
  
  // Calcular diferenças em dias entre parcelas consecutivas
  const diferencas: number[] = []
  for (let i = 1; i < ordenadas.length; i++) {
    const diff = Math.round(
      (new Date(ordenadas[i].data).getTime() - new Date(ordenadas[i-1].data).getTime()) 
      / (1000 * 60 * 60 * 24)
    )
    diferencas.push(diff)
  }

  // Encontrar o padrão mais comum
  const modo = (arr: number[]) => {
    const freq: Record<number, number> = {}
    arr.forEach(val => {
      freq[val] = (freq[val] || 0) + 1
    })
    let maxCount = 0
    let result = arr[0]
    for (const val in freq) {
      if (freq[val] > maxCount) {
        maxCount = freq[val]
        result = parseInt(val)
      }
    }
    return result
  }

  const intervaloDias = modo(diferencas)
  
  // Mapear para frequência e intervalo
  if (intervaloDias === 1) {
    return { intervalo: 1, frequencia: 'DIARIA' }
  } else if (intervaloDias === 7) {
    return { intervalo: 1, frequencia: 'SEMANAL' }
  } else if (intervaloDias >= 28 && intervaloDias <= 31) {
    return { intervalo: 1, frequencia: 'MENSAL' }
  } else if (intervaloDias % 30 === 0) {
    return { intervalo: intervaloDias / 30, frequencia: 'MENSAL' }
  } else if (intervaloDias % 7 === 0) {
    return { intervalo: intervaloDias / 7, frequencia: 'SEMANAL' }
  } else if (intervaloDias % 365 === 0) {
    return { intervalo: intervaloDias / 365, frequencia: 'ANUAL' }
  } else {
    // Padrão não identificado - usar mensal como padrão
    return { intervalo: 1, frequencia: 'MENSAL' }
  }
}

type TipoTx   = 'RECEITA' | 'DESPESA' | 'TRANSFERENCIA'
type StatusTx = 'PAGO' | 'PENDENTE' | 'PROJECAO'

interface FormState {
  tipo: TipoTx; data: string; descricao: string; valor: string
  conta_id: string; conta_destino_id: string; categoria_id: string
  status: StatusTx; observacao: string
  recorrente: boolean; total_parcelas: string; tipo_recorrencia: string; intervalo_recorrencia: string
  criarLembrete: boolean
}

// ── Máscara BR ─────────────────────────────────────────────────
function valorParaMascara(v: number): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// ── Form ───────────────────────────────────────────────────────
const FORM_VAZIO: FormState = {
  tipo: 'DESPESA', data: hojeLocal(), descricao: '', valor: '',
  conta_id: '', conta_destino_id: '', categoria_id: '', status: 'PAGO', observacao: '',
  recorrente: false, total_parcelas: '2', tipo_recorrencia: 'MENSAL', intervalo_recorrencia: '1',
  criarLembrete: false,
}

function formDeLanc(l: Lancamento, todasParcelas?: Lancamento[]): FormState {
  const isTransf = !!l.id_par_transferencia
  const descricaoLimpa = isTransf
    ? l.descricao.replace(/^\[Transf\. (saída|entrada)\] /, '').replace(/ \d+\/\d+$/, '')
    : l.descricao

  // Para transferências, localiza saída (DESPESA = origem) e entrada (RECEITA = destino)
  // por tipo — o usuário pode ter clicado em qualquer dos dois lados (ex.: alertas
  // do dashboard). Sem isso, clicar na entrada inverteria conta_id ↔ conta_destino_id.
  let contaOrigem  = l.conta_id
  let contaDestino = ''
  if (isTransf && l.id_par_transferencia && todasParcelas) {
    const par = todasParcelas.filter(p => p.id_par_transferencia === l.id_par_transferencia)
    const saida   = par.find(p => p.tipo === 'DESPESA')
    const entrada = par.find(p => p.tipo === 'RECEITA')
    if (saida)   contaOrigem  = saida.conta_id
    if (entrada) contaDestino = entrada.conta_id
  }

  // Para recorrências, usar valores padrão que podem ser editados
  let frequencia = 'MENSAL'
  let intervalo = 1

  // Se for recorrente, inferir parâmetros a partir das parcelas disponíveis
  if (l.id_recorrencia && l.nr_parcela && l.total_parcelas) {
    // Filtrar parcelas desta recorrência específica
    const parcelasMesmaRec = (todasParcelas ?? []).filter(p => p.id_recorrencia === l.id_recorrencia)
    if (parcelasMesmaRec.length >= 2) {
      const params = inferirParametrosRecorrencia(parcelasMesmaRec)
      frequencia = params.frequencia
      intervalo = params.intervalo
    }
    // Se temos apenas 1 parcela visível (ex: só o mês atual foi carregado),
    // inferir comparando a data desta parcela com a data calculada esperada
    // Mantém MENSAL/1 como fallback seguro — será corrigido pelo usuário se necessário
  }

  return {
    tipo: isTransf ? 'TRANSFERENCIA' : l.tipo,
    data: l.data, descricao: descricaoLimpa,
    valor: valorParaMascara(l.valor),
    conta_id: contaOrigem,
    conta_destino_id: contaDestino,
    categoria_id: l.categoria_id ?? '', status: l.status,
    observacao: l.observacao ?? '',
    recorrente: !!l.id_recorrencia,
    total_parcelas: String(l.total_parcelas ?? 2),
    tipo_recorrencia: frequencia,
    intervalo_recorrencia: String(intervalo),
    criarLembrete: false,
  }
}

// ── Props ──────────────────────────────────────────────────────
/** Campos já preenchidos de um lançamento novo (ex.: ditado por voz). */
export interface ValoresIniciais {
  tipo: 'RECEITA' | 'DESPESA'; valor: number | null; descricao: string; data: string
  contaId: string | null; categoriaId: string | null
}

interface DrawerLancamentoProps {
  lancamentoId?:       string | null
  lancamento?:         Lancamento | null
  novoLancamento?:     boolean
  tipoInicial?:        TipoTx
  todasParcelas?:      Lancamento[]
  contaIdInicial?:     string | null
  categoriaIdInicial?: string | null
  mesInicial?:         string | null   // "YYYY-MM" — usa este mês/ano na data padrão
  valoresIniciais?:    ValoresIniciais | null
  onFechar:            () => void
  onSalvo?:            (savedId?: string) => void
  onExcluido?:         () => void
}

// Data padrão para novo lançamento: hoje quando o mês informado é o atual,
// senão dia de hoje (clampado ao último dia do mês alvo) no mês/ano alvo.
function dataPadrao(mes?: string | null): string {
  const hoje = new Date()
  const hojeStr = dataParaYMD(hoje)
  if (!mes) return hojeStr
  const [y, m] = mes.split('-').map(Number)
  if (Number.isNaN(y) || Number.isNaN(m) || m < 1 || m > 12) return hojeStr
  if (hojeStr.startsWith(mes)) return hojeStr
  const ultimoDia = new Date(y, m, 0).getDate()
  const dia = Math.min(hoje.getDate(), ultimoDia)
  return `${y}-${String(m).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

// ── Componente ─────────────────────────────────────────────────
export default function DrawerLancamento({
  lancamentoId, lancamento: lancamentoProp, novoLancamento, tipoInicial,
  todasParcelas, contaIdInicial, categoriaIdInicial, mesInicial, valoresIniciais,
  onFechar, onSalvo: onSalvoProp, onExcluido: onExcluidoProp,
}: DrawerLancamentoProps) {
  // Toda gravação invalida o cache canônico de transações por mês (Extrato,
  // Dashboard) e as contas (saldos) — antes isso ficava a cargo de cada tela
  // que abria o drawer, e as que esqueciam (botão de voz, Contas…) deixavam o
  // lançamento novo invisível no Extrato até o cache de 5 min vencer.
  const qc  = useQueryClient()
  const uid = useContextoUserId()
  const invalidarCaches = () => {
    void qc.invalidateQueries({ queryKey: qk.transacoesMesPref(uid) })
    void qc.invalidateQueries({ queryKey: qk.contas(uid) })
  }
  const onSalvo = (savedId?: string) => { invalidarCaches(); onSalvoProp?.(savedId) }
  const onExcluido = () => { invalidarCaches(); onExcluidoProp?.() }
  const { contas }     = useContas()
  const { categorias } = useCategorias()
  // Categorias mapeadas a tipos de provento são "vinculadas a investimentos":
  // nesses lançamentos a descrição deve referenciar preferencialmente um ativo.
  const { tipos: tiposDividendo } = useTiposDividendo()
  const { ativos }                = useInvestimentosAtivos()

  const [editando,            setEditando]            = useState<Lancamento | null>(null)
  const [form,                setForm]                = useState<FormState>(FORM_VAZIO)
  const [erro,                setErro]                = useState<string | null>(null)
  const [salvando,            setSalvando]            = useState(false)
  const [carregando,          setCarregando]          = useState(false)
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false)
  const [excluindo,           setExcluindo]           = useState(false)
  const [confirmandoAntecip,  setConfirmandoAntecip]  = useState(false)
  const [antecipando,         setAntecipando]         = useState(false)
  // Antecipação parcial: parcelas seguintes da série + as escolhidas (nr_parcela)
  const [anteciparEscolher,   setAnteciparEscolher]   = useState(false)
  const [parcelasSeguintes,   setParcelasSeguintes]   = useState<Lancamento[]>([])
  const [parcelasEscolhidas,  setParcelasEscolhidas]  = useState<number[]>([])
  const [carregandoSeguintes, setCarregandoSeguintes] = useState(false)
  const [escopo,              setEscopo]              = useState<'SOMENTE_ESTE' | 'ESTE_E_SEGUINTES'>('SOMENTE_ESTE')
  const [calcAberta,          setCalcAberta]          = useState(false)
  const [expandindo,          setExpandindo]          = useState(false)
  const [qtdAdicional,        setQtdAdicional]        = useState('3')
  // "Salvar como padrão" — após salvar, registra/atualiza o lançamento como
  // sugestão no Assistente. Vem marcado por padrão para facilitar o fluxo.
  const [salvarPadrao,        setSalvarPadrao]        = useState(true)
  const [sugestaoAplicada,    setSugestaoAplicada]    = useState(false)
  // Lista de sugestões compatíveis com a descrição digitada — ordenadas por
  // atualizado_em DESC. Mostradas em um dropdown abaixo do campo Descrição.
  const [sugestoes,           setSugestoes]           = useState<SugestaoLancamento[]>([])
  const [sugestoesAbertas,    setSugestoesAbertas]    = useState(false)
  const [sugestaoIdx,         setSugestaoIdx]         = useState(0)
  const sugestoesListRef = useRef<HTMLDivElement>(null)

  const set = (p: Partial<FormState>) => setForm(f => ({ ...f, ...p }))
  const hojeStr = hojeLocal()

  // Persiste o lançamento atual como sugestão (somente em criação e com
  // o checkbox marcado). Não bloqueia o fluxo se falhar.
  const persistirPadrao = async () => {
    if (editando || !salvarPadrao) return
    if (form.descricao.trim().length < 2) return
    try {
      await salvarSugestao({
        descricao:        form.descricao.trim(),
        categoria_id:     form.categoria_id || null,
        conta_origem_id:  form.conta_id     || null,
        conta_destino_id: form.tipo === 'TRANSFERENCIA' ? (form.conta_destino_id || null) : null,
        is_transferencia: form.tipo === 'TRANSFERENCIA',
      })
    } catch { /* erro silencioso — sugestão é opcional */ }
  }
  const tipoRef              = useRef<HTMLDivElement>(null)
  const valorBtnRef          = useRef<HTMLButtonElement>(null)
  const descricaoRef         = useRef<HTMLInputElement>(null)
  const dataRef              = useRef<CampoDataHandle>(null)
  const ignorarFoco          = useRef(false)
  // Usuário mexeu em "A cada"/"Frequência" na edição da série?
  const frequenciaAlterada   = useRef(false)
  const criarNovoPreserved   = useRef<null | Pick<FormState, 'tipo' | 'data' | 'conta_id' | 'status'>>(null)

  function abrirCalc() { setCalcAberta(true) }

  function fecharCalc() {
    setCalcAberta(false)
    ignorarFoco.current = true
    valorBtnRef.current?.focus()
    setTimeout(() => { ignorarFoco.current = false }, 150)
  }

  function confirmarCalc(v: number) {
    set({ valor: valorParaMascara(v) })
    setCalcAberta(false)
    ignorarFoco.current = true
    valorBtnRef.current?.focus()
    setTimeout(() => { ignorarFoco.current = false }, 150)
  }

  // Registra a cotação PTAX usada na conversão US$ → R$ (calculadora do
  // campo Valor) na observação do lançamento. Quando a data do lançamento
  // ainda não tem PTAX publicada (ex.: data futura), não há como saber a
  // cotação real do dia — força o status para Projeção para deixar isso
  // explícito, em vez de gravar um valor definitivo como se fosse certo.
  function handleConversaoDolar(info: InfoConversaoDolar) {
    const valorConvertido = info.valorOriginal * info.cotacao
    const nota = `Convertido US$ ${info.valorOriginal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} → R$ ${valorConvertido.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (cotação PTAX de ${formatData(info.dataCotacao)}: R$ ${info.cotacao.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })})`
      + (info.semCotacao ? ' — sem PTAX publicada para a data do lançamento, cotação estimada pela mais recente' : '')
    set({
      observacao: form.observacao ? `${form.observacao}\n${nota}` : nota,
      ...(info.semCotacao ? { status: 'PROJECAO' as StatusTx } : {}),
    })
  }

  useEffect(() => {
    frequenciaAlterada.current = false
    if (novoLancamento) {
      const preserved = criarNovoPreserved.current
      criarNovoPreserved.current = null
      setEditando(null)
      setForm({
        ...FORM_VAZIO,
        tipo:         preserved?.tipo     ?? tipoInicial ?? 'DESPESA',
        data:         preserved?.data     ?? dataPadrao(mesInicial),
        conta_id:     preserved?.conta_id ?? contaIdInicial ?? '',
        status:       preserved?.status   ?? 'PAGO',
        categoria_id: categoriaIdInicial ?? '',
        ...(valoresIniciais ? {
          data:         valoresIniciais.data,
          descricao:    valoresIniciais.descricao,
          valor:        valoresIniciais.valor ? valorParaMascara(valoresIniciais.valor) : '',
          conta_id:     valoresIniciais.contaId ?? '',
          categoria_id: valoresIniciais.categoriaId ?? '',
          status:       (valoresIniciais.data > hojeLocal() ? 'PENDENTE' : 'PAGO') as StatusTx,
        } : {}),
      })
      setEscopo('SOMENTE_ESTE'); setExpandindo(false); setQtdAdicional('3'); setCalcAberta(false)
      // Foco vai para o campo de Data (novo lançamento) e já abre o
      // calendário — facilita confirmar/ajustar a data antes do resto.
      // Lançamento por voz já vem com a data: não abre o calendário.
      if (!valoresIniciais) setTimeout(() => { dataRef.current?.focus() }, 320)
      return
    }
    if (lancamentoProp) {
      const formInicial = formDeLanc(lancamentoProp, todasParcelas)
      setEditando(lancamentoProp)
      setForm(formInicial)
      setEscopo('SOMENTE_ESTE')
      setExpandindo(false)
      setQtdAdicional('3')
      setCalcAberta(false)
      setTimeout(() => descricaoRef.current?.focus(), 320)
      if (lancamentoProp.id_par_transferencia && (!formInicial.conta_destino_id || formInicial.conta_id === formInicial.conta_destino_id)) {
        apiFetch<{ conta_origem_id?: string; conta_destino_id?: string }>(`/transferencias/${lancamentoProp.id_par_transferencia}`)
          .then(res => {
            if (res.ok && res.dados) {
              const { conta_origem_id, conta_destino_id } = res.dados
              setForm(f => ({
                ...f,
                ...(conta_origem_id  ? { conta_id: conta_origem_id }            : {}),
                ...(conta_destino_id ? { conta_destino_id: conta_destino_id }   : {}),
              }))
            }
          })
      }
      return
    }
    if (lancamentoId) {
      setCarregando(true)
      ;(async () => {
        const res = await apiFetch<Lancamento>(`/transacoes/${lancamentoId}`)
        if (res.ok && res.dados) {
          const data = res.dados
          let parcelasCompletas = todasParcelas
          // Se for recorrente, buscar todas as parcelas da recorrência
          if (data.id_recorrencia) {
            const recRes = await apiFetch<Lancamento[]>(`/transacoes?id_recorrencia=${data.id_recorrencia}`)
            if (recRes.ok && recRes.dados) parcelasCompletas = recRes.dados
          }
          const formInicial = formDeLanc(data, parcelasCompletas)
          setEditando(data)
          setForm(formInicial)
          setEscopo('SOMENTE_ESTE')
          if (data.id_par_transferencia && (!formInicial.conta_destino_id || formInicial.conta_id === formInicial.conta_destino_id)) {
            const trfRes = await apiFetch<{ conta_origem_id?: string; conta_destino_id?: string }>(`/transferencias/${data.id_par_transferencia}`)
            if (trfRes.ok && trfRes.dados) {
              const { conta_origem_id, conta_destino_id } = trfRes.dados
              setForm(f => ({
                ...f,
                ...(conta_origem_id  ? { conta_id: conta_origem_id }            : {}),
                ...(conta_destino_id ? { conta_destino_id: conta_destino_id }   : {}),
              }))
            }
          }
        }
        setCarregando(false)
      })()
    }
  // `todasParcelas` FICA DE FORA do dependency array de propósito: é só um
  // auxílio (siblings de recorrência/transferência) usado no MOMENTO em que
  // o drawer abre. Incluí-lo aqui já causou um bug real — o array de
  // lançamentos do pai é uma nova referência a cada refetch em background
  // (staleTime vencendo, invalidação após outra ação, hidratação do cache no
  // boot); com `todasParcelas` na lista, QUALQUER refetch em background
  // re-executava este efeito enquanto `novoLancamento` continuava true,
  // resetando silenciosamente para FORM_VAZIO um lançamento novo que o
  // usuário ainda estava preenchendo (reproduzido no E2E: TRF06 perdia a
  // descrição digitada porque o Extrato revalidava a lista no meio do
  // preenchimento). Os efeitos colaterais que de fato PRECISAM da lista
  // atualizada (parcelas de recorrência) já buscam os dados frescos via
  // apiFetch próprio (linhas acima), não dependem de re-render por prop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lancamentoId, lancamentoProp, novoLancamento, tipoInicial])

  // Assistente — busca sugestões compatíveis com a descrição digitada
  // (mín. 2 caracteres, debounce 400ms). O usuário escolhe via dropdown,
  // garantindo controle quando há mais de um padrão. Só ativo em criação.
  useEffect(() => {
    if (editando) { setSugestoes([]); setSugestoesAbertas(false); return }
    // Transferências não usam o assistente (categoria fixa, sem padrão por
    // descrição). Evita que o dropdown de sugestões cubra o campo Valor.
    if (form.tipo === 'TRANSFERENCIA') { setSugestoes([]); setSugestoesAbertas(false); return }
    const termo = form.descricao.trim()
    if (termo.length < 2) { setSugestoes([]); setSugestoesAbertas(false); setSugestaoAplicada(false); return }

    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      buscarSugestoes(termo, ctrl.signal)
        .then(lista => {
          setSugestoes(lista)
          // Só abre o dropdown se o campo Descrição ainda estiver com foco —
          // evita reabrir depois que o usuário aplicou uma sugestão e o foco
          // já passou para o próximo campo (Valor).
          const focado = document.activeElement === descricaoRef.current
          setSugestoesAbertas(focado && lista.length > 0)
        })
        .catch(() => { /* aborto ou erro silencioso */ })
    }, 400)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [form.descricao, form.tipo, editando])

  // Aplica uma sugestão escolhida pelo usuário: copia descricao + campos
  // (categoria/conta/destino) e marca o indicador visual. Move o foco para o
  // próximo campo natural (Valor) para o usuário continuar com o teclado.
  const aplicarSugestao = (s: SugestaoLancamento) => {
    setForm(f => ({
      ...f,
      descricao:        s.descricao,
      tipo:             s.is_transferencia ? 'TRANSFERENCIA' : f.tipo,
      categoria_id:     s.categoria_id     ?? '',
      conta_id:         s.conta_origem_id  ?? '',
      conta_destino_id: s.is_transferencia ? (s.conta_destino_id ?? '') : '',
    }))
    setSugestaoAplicada(true)
    setSugestoesAbertas(false)
    setSugestaoIdx(0)
    // Próximo campo natural — abre a Calculadora automaticamente via onFocus.
    setTimeout(() => valorBtnRef.current?.focus(), 0)
  }

  // Reseta o item destacado quando a lista muda.
  useEffect(() => { setSugestaoIdx(0) }, [sugestoes])

  // Mantém o item destacado visível no scroll.
  useEffect(() => {
    if (!sugestoesAbertas || !sugestoesListRef.current) return
    const el = sugestoesListRef.current.children[sugestaoIdx] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest' })
  }, [sugestaoIdx, sugestoesAbertas])

  // Buscar parâmetros reais quando mudar escopo para ESTE_E_SEGUINTES
  useEffect(() => {
    if (editando?.id_recorrencia && escopo === 'ESTE_E_SEGUINTES') {
      apiFetch<Lancamento[]>(`/transacoes?id_recorrencia=${editando.id_recorrencia}`)
        .then(res => {
          if (res.ok && res.dados && res.dados.length > 1) {
            const params = inferirParametrosRecorrencia(res.dados)
            setForm(f => ({
              ...f,
              tipo_recorrencia: params.frequencia,
              intervalo_recorrencia: String(params.intervalo),
            }))
          }
        })
    }
  }, [escopo, editando?.id_recorrencia])

  // Opções para SearchableSelect ───────────────────────────
  // `contas` (useContas) vem ordenada por saldo dentro de cada tipo — faz
  // sentido nas telas que agrupam por tipo (Dashboard/ContasPage), mas aqui
  // a lista é plana, então reordena por nome (alfabética) para ficar
  // previsível ao buscar/escolher a conta do lançamento.
  const opcoesContas = contas
    .filter(c => c.ativa)
    .map(c => ({ id: c.conta_id, label: c.nome, icone: '' }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))

  const catsPai = categorias.filter(c => !c.id_pai && !c.protegida)
  const catsSub = categorias.filter(c => !!c.id_pai)

  // Categorias inativas só aparecem se for edição e for a categoria atual do lançamento
  const deveIncluirCat = (c: { id: string; ativa: boolean }) =>
    c.ativa || (!!editando && c.id === form.categoria_id)

  const opcoesCategorias = [
    ...catsPai
      .filter(p => {
        const temSubIncluida = catsSub.some(s => s.id_pai === p.id && deveIncluirCat(s))
        return deveIncluirCat(p) || temSubIncluida
      })
      .flatMap(p => [
        {
          id: p.id,
          label: p.ativa ? p.descricao : `${p.descricao} (inativa)`,
          icone: p.icone ?? '',
        },
        ...catsSub.filter(s => s.id_pai === p.id && deveIncluirCat(s)).map(s => ({
          id: s.id,
          label: s.ativa ? s.descricao : `${s.descricao} (inativa)`,
          sublabel: p.descricao,
          idPai: p.id,
          icone: s.icone ?? '',
        }))
      ])
  ]

  // ── Vínculo com investimentos ──────────────────────────────
  // Conjunto de categorias mapeadas a algum tipo de provento. Um lançamento
  // nessas categorias (ou em subcategoria delas) é considerado "de investimento".
  const catsInvestimento = new Set(
    tiposDividendo.filter(t => t.ativo).map(t => t.categoria_id).filter((id): id is string => !!id),
  )
  const ehCatInvestimento = (catId: string): boolean => {
    if (!catId) return false
    if (catsInvestimento.has(catId)) return true
    const cat = categorias.find(c => c.id === catId)
    return !!cat?.id_pai && catsInvestimento.has(cat.id_pai)
  }
  const modoInvestimento = form.tipo !== 'TRANSFERENCIA' && ehCatInvestimento(form.categoria_id)
  // Sugestões de descrição = ativos (TICKER - Nome), para manter consistência
  const opcoesAtivos = modoInvestimento
    ? ativos.map(a => `${a.ticker}${a.nome ? ` - ${a.nome}` : ''}`)
    : []

  // ── Salvar ─────────────────────────────────────────────────
  // A mensagem de erro sempre renderiza no fim do formulário (depois de
  // "Salvar como padrão"), como último item do corpo rolável do Drawer —
  // sem rolar até ela, some fora da área visível e parece que "não apareceu".
  function mostrarErro(mensagem: string) {
    setErro(mensagem)
    setTimeout(() => {
      const errorElement = document.querySelector('[data-error-message]')
      if (errorElement) {
        errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }, 150)
  }

  const salvar = async (criarNovo = false) => {
    if (!form.descricao.trim()) { mostrarErro('Descrição é obrigatória.'); return }
    if (!form.valor || Number(form.valor) <= 0) { mostrarErro('Valor deve ser maior que zero.'); return }
    if (!form.data) { mostrarErro('Data é obrigatória.'); return }
    if (!form.conta_id) { mostrarErro('Conta é obrigatória.'); return }
    if (form.tipo !== 'TRANSFERENCIA' && !form.categoria_id) { mostrarErro('Categoria é obrigatória.'); return }

    // Verificar alteração de total_parcelas em recorrências
    if (editando?.id_recorrencia && escopo === 'ESTE_E_SEGUINTES') {
      const parcelasAtuais = editando.total_parcelas || 0
      const parcelasNovas = parseInt(form.total_parcelas) || 0
      const parcelaAtual  = editando.nr_parcela ?? 0

      if (parcelasNovas < parcelaAtual) {
        mostrarErro(`Você está editando a parcela ${parcelaAtual} — a quantidade de parcelas não pode ser menor que ${parcelaAtual}.`)
        return
      }

      if (parcelasAtuais !== parcelasNovas) {
        const mensagem = parcelasNovas < parcelasAtuais
          ? `Atenção: Você está reduzindo o número de parcelas de ${parcelasAtuais} para ${parcelasNovas}. As ${parcelasAtuais - parcelasNovas} últimas parcelas serão EXCLUÍDAS permanentemente. Deseja continuar?`
          : `Atenção: Você está aumentando o número de parcelas de ${parcelasAtuais} para ${parcelasNovas}. Serão criadas ${parcelasNovas - parcelasAtuais} novas parcelas. Deseja continuar?`
        
        if (!confirm(mensagem)) {
          return
        }
      }
    }

    setSalvando(true); setErro(null)

    const valorNumerico = parsearValorBR(form.valor)

    // Idempotency-Key: uma chave por tentativa de salvamento, enviada só nas
    // criações (POST) — protege contra duplo clique/duplo submit gerando
    // lançamento ou transferência repetidos (ver AUD-06).
    const chaveIdempotencia = crypto.randomUUID()
    const headersIdempotencia = { 'Idempotency-Key': chaveIdempotencia }

    if (form.tipo === 'TRANSFERENCIA') {
      if (!form.conta_destino_id) { setSalvando(false); mostrarErro('Selecione a conta de destino.'); return }
      if (form.conta_id === form.conta_destino_id) { setSalvando(false); mostrarErro('Contas devem ser diferentes.'); return }
      const payload = {
        conta_origem_id: form.conta_id, conta_destino_id: form.conta_destino_id,
        valor: valorNumerico, data: form.data, descricao: form.descricao.trim(),
        status: form.status, observacao: form.observacao || undefined,
        ...(!editando && form.recorrente ? {
          total_parcelas:        parseInt(form.total_parcelas) || 2,
          tipo_recorrencia:      form.tipo_recorrencia,
          intervalo_recorrencia: parseInt(form.intervalo_recorrencia) || 1,
        } : {}),
        // Edição da série: quantidade sempre; frequência só se o usuário mexeu
        // (senão o backend mantém as datas como estão).
        ...(editando?.id_recorrencia && (escopo === 'ESTE_E_SEGUINTES' || expandindo) ? {
          total_parcelas: expandindo
            ? (editando.total_parcelas ?? 0) + (parseInt(qtdAdicional) || 1)
            : parseInt(form.total_parcelas),
          ...(frequenciaAlterada.current ? {
            tipo_recorrencia:      form.tipo_recorrencia,
            intervalo_recorrencia: parseInt(form.intervalo_recorrencia) || 1,
          } : {}),
        } : {}),
      }
      // Transferência recorrente respeita o escopo escolhido no seletor
      // (o backend aplica SOMENTE_ESTE por padrão quando omitido).
      const url = editando
        ? `/transferencias/${editando.id_par_transferencia ?? editando.id}?escopo=${expandindo ? 'ESTE_E_SEGUINTES' : escopo}`
        : '/transferencias'
      const res = await apiMutate(url, editando ? 'PUT' : 'POST', payload, editando ? undefined : headersIdempotencia)
      setSalvando(false)
      if (res.ok) {
        const dadosResp = res.dados as { id?: string; id_debito?: string } | null
        const savedId = dadosResp?.id_debito ?? dadosResp?.id ?? editando?.id
        await persistirPadrao()
        onSalvo(savedId)
        if (criarNovo) {
          criarNovoPreserved.current = { tipo: form.tipo, data: form.data, conta_id: form.conta_id, status: form.status }
          setForm({ ...FORM_VAZIO, tipo: form.tipo, data: form.data, conta_id: form.conta_id, status: form.status })
          setTimeout(() => descricaoRef.current?.focus(), 50)
        } else { onFechar() }
      } else mostrarErro(res.erro ?? 'Erro ao salvar.')
      return
    }

    // ── Conversão: lançamento único → recorrente ───────────────
    const convertendoParaRecorrente =
      !!editando && !editando.id_recorrencia &&
      form.recorrente && (parseInt(form.total_parcelas) || 0) > 1

    if (convertendoParaRecorrente) {
      // Cria a série ANTES de excluir o original: se a criação falhar, nada
      // foi perdido. Se a exclusão do original falhar depois, desfaz a série
      // recém-criada — o pior cenário é ficar como estava, nunca perder dado.
      const res = await apiMutate('/transacoes', 'POST', {
        tipo:                  form.tipo,
        descricao:             form.descricao.trim(),
        valor:                 valorNumerico,
        conta_id:              form.conta_id,
        categoria_id:          form.categoria_id || undefined,
        status:                form.status,
        observacao:            form.observacao || undefined,
        data:                  form.data,
        total_parcelas:        parseInt(form.total_parcelas) || 2,
        tipo_recorrencia:      form.tipo_recorrencia,
        intervalo_recorrencia: parseInt(form.intervalo_recorrencia) || 1,
      }, headersIdempotencia)
      if (!res.ok) {
        setSalvando(false)
        mostrarErro(res.erro ?? 'Erro ao converter lançamento.')
        return
      }
      const delRes = await apiMutate(`/transacoes/${editando!.id}?escopo=SOMENTE_ESTE`, 'DELETE', {})
      if (!delRes.ok) {
        const criadas = res.dados as { parcelas?: { id: string }[] } | null
        const primeiraId = criadas?.parcelas?.[0]?.id
        if (primeiraId) await apiMutate(`/transacoes/${primeiraId}?escopo=TODOS`, 'DELETE', {})
        setSalvando(false)
        mostrarErro(delRes.erro ?? 'Erro ao converter lançamento — nada foi alterado.')
        return
      }
      setSalvando(false)
      if (res.ok) {
        const dadosResp = res.dados as { parcelas?: { id: string }[]; id?: string } | null
        const savedId = dadosResp?.parcelas?.[0]?.id ?? dadosResp?.id
        await persistirPadrao()
        onSalvo(savedId)
        if (criarNovo) {
          criarNovoPreserved.current = { tipo: form.tipo, data: form.data, conta_id: form.conta_id, status: form.status }
          setForm({ ...FORM_VAZIO, tipo: form.tipo, data: form.data, conta_id: form.conta_id, status: form.status })
          setEscopo('SOMENTE_ESTE'); setExpandindo(false)
          setTimeout(() => descricaoRef.current?.focus(), 50)
        } else { onFechar() }
      } else { mostrarErro(res.erro ?? 'Erro ao salvar.') }
      return
    }

    const payload: Partial<Lancamento> = {
      tipo: form.tipo as 'RECEITA' | 'DESPESA',
      descricao: form.descricao.trim(),
      valor: valorNumerico, conta_id: form.conta_id,
      categoria_id: form.categoria_id || undefined,
      status: form.status,
      observacao: form.observacao || undefined,
      // Para criação: enviar parâmetros de recorrência
      ...(form.recorrente && !editando ? {
        total_parcelas:        parseInt(form.total_parcelas) || 2,
        tipo_recorrencia:      form.tipo_recorrencia,
        intervalo_recorrencia: parseInt(form.intervalo_recorrencia) || 1,
      } : {}),
      // Para edição com ESTE_E_SEGUINTES (incluindo expansão): quantidade sempre;
      // frequência só se o usuário mexeu (senão o backend mantém as datas).
      ...(editando && (escopo === 'ESTE_E_SEGUINTES' || expandindo) ? {
        ...(frequenciaAlterada.current ? {
          tipo_recorrencia:      form.tipo_recorrencia,
          intervalo_recorrencia: parseInt(form.intervalo_recorrencia) || 1,
        } : {}),
        total_parcelas:        expandindo
          ? (editando.total_parcelas ?? 0) + (parseInt(qtdAdicional) || 1)
          : parseInt(form.total_parcelas) || 2,
      } : {}),
    }

    // Só enviar data se foi alterada (comparar com data original)
    if (editando && editando.data !== form.data) {
      payload.data = form.data
    } else if (!editando) {
      payload.data = form.data
    }

    const escopoEfetivo = expandindo ? 'ESTE_E_SEGUINTES' : escopo
    const url    = editando ? `/transacoes/${editando.id}?escopo=${escopoEfetivo}` : '/transacoes'
    const method = editando ? 'PUT' : 'POST'
    
    // log('=== SALVAMENTO ===', { url, method, payload, escopo })

    const res = await apiMutate(url, method, payload, editando ? undefined : headersIdempotencia)

    // log('Resposta:', { ok: res.ok, dados: res.dados })
    setSalvando(false)
    if (res.ok) {
      const dadosResp = res.dados as { id?: string } | null
      const savedId = dadosResp?.id ?? editando?.id
      if (!editando && form.criarLembrete && savedId && form.data > hojeStr) {
        await apiMutate('/lembretes', 'POST', {
          data:          form.data,
          descricao:     form.descricao.trim(),
          lancamento_id: savedId,
        })
      }
      await persistirPadrao()
      onSalvo(savedId)
      if (criarNovo) {
        criarNovoPreserved.current = { tipo: form.tipo, data: form.data, conta_id: form.conta_id, status: form.status }
        setForm({ ...FORM_VAZIO, tipo: form.tipo, data: form.data, conta_id: form.conta_id, status: form.status })
        setEscopo('SOMENTE_ESTE'); setExpandindo(false)
        setTimeout(() => descricaoRef.current?.focus(), 50)
      } else { onFechar() }
    } else {
      mostrarErro(res.erro ?? 'Erro ao salvar.')
    }
  }

  // ── Excluir ────────────────────────────────────────────────
  const confirmarExcluir = async () => {
    if (!editando) return
    setExcluindo(true)
    const isTransf = !!editando.id_par_transferencia
    const url = isTransf
      ? `/transferencias/${editando.id_par_transferencia}?escopo=${escopo}`
      : `/transacoes/${editando.id}?escopo=${escopo}`
    const res = await apiMutate(url, 'DELETE', {})
    setExcluindo(false)
    setConfirmandoExclusao(false)
    if (res.ok) { onExcluido(); onFechar() } else mostrarErro(res.erro ?? 'Erro ao excluir.')
  }

  // ── Antecipar parcelas ─────────────────────────────────────
  const podeAntecipar = !!editando
    && !!editando.id_recorrencia
    && !editando.id_par_transferencia
    && editando.status !== 'PAGO'
    && (editando.nr_parcela ?? 0) < (editando.total_parcelas ?? 0)

  // Ao abrir o modal, carrega as parcelas seguintes reais da série (data/valor)
  useEffect(() => {
    if (!confirmandoAntecip || !editando?.id_recorrencia) return
    let cancelado = false
    setAnteciparEscolher(false)
    setParcelasEscolhidas([])
    setCarregandoSeguintes(true)
    apiFetch<Lancamento[]>(`/transacoes?id_recorrencia=${editando.id_recorrencia}`)
      .then(res => {
        if (cancelado) return
        const nrAtual = editando.nr_parcela ?? 0
        const seguintes = (res.ok && res.dados ? res.dados : [])
          .filter(t => (t.nr_parcela ?? 0) > nrAtual)
          .sort((a, b) => (a.nr_parcela ?? 0) - (b.nr_parcela ?? 0))
        setParcelasSeguintes(seguintes)
      })
      .finally(() => { if (!cancelado) setCarregandoSeguintes(false) })
    return () => { cancelado = true }
  }, [confirmandoAntecip, editando?.id_recorrencia, editando?.nr_parcela])

  const alternarParcelaEscolhida = (nr: number) =>
    setParcelasEscolhidas(p => p.includes(nr) ? p.filter(n => n !== nr) : [...p, nr])

  const confirmarAntecipar = async () => {
    if (!editando) return
    const parcial = anteciparEscolher
    if (parcial && parcelasEscolhidas.length === 0) return
    setAntecipando(true)
    try {
      const nrAtual       = editando.nr_parcela ?? 0
      const totalParc     = editando.total_parcelas ?? 0
      const valorUnitario = editando.valor
      const nrsOrdenados  = [...parcelasEscolhidas].sort((a, b) => a - b)
      const alvos         = parcial
        ? parcelasSeguintes.filter(t => nrsOrdenados.includes(t.nr_parcela ?? 0))
        : parcelasSeguintes
      const nFuturas      = parcial ? nrsOrdenados.length : Math.max(0, totalParc - nrAtual)
      // Valor real das parcelas antecipadas (podem diferir da atual); sem a
      // lista carregada, cai para o valor unitário.
      const somaFuturas   = alvos.length === nFuturas
        ? alvos.reduce((s, t) => s + t.valor, 0)
        : nFuturas * valorUnitario
      const valorTotal    = valorUnitario + somaFuturas

      const res = await apiMutate(
        `/transacoes/${editando.id}/antecipar`, 'POST',
        parcial ? { parcelas: nrsOrdenados } : undefined,
      )
      if (!res.ok) {
        mostrarErro(res.erro ?? 'Erro ao antecipar.')
        return
      }
      if (nFuturas > 0) {
        const dataHoje   = new Date().toLocaleDateString('pt-BR')
        const totalParcs = nFuturas + 1
        const nota       = parcial
          ? `[Antecip. ${dataHoje}: parc. ${[nrAtual, ...nrsOrdenados].join(', ')}/${totalParc} · ${formatBRL(valorUnitario)}/un · Total ${formatBRL(valorTotal)}]`
          : `[Antecip. ${dataHoje}: ${totalParcs} parc. (${nrAtual}–${totalParc}/${totalParc}) · ${formatBRL(valorUnitario)}/un · Total ${formatBRL(valorTotal)}]`
        const obsAtual   = editando.observacao ? `${editando.observacao}\n${nota}` : nota
        await apiMutate(`/transacoes/${editando.id}?escopo=SOMENTE_ESTE`, 'PUT', { observacao: obsAtual })
      }
      setConfirmandoAntecip(false)
      onSalvo(editando.id)
      onFechar()
    } finally {
      setAntecipando(false)
    }
  }

  const aberto = !!(novoLancamento || lancamentoProp || lancamentoId)

  // Reset de estados voláteis quando o drawer fecha
  // (este componente fica montado entre aberturas — sem isso, calcAberta,
  // confirmandoExclusao etc. ficariam presos da sessão anterior)
  useEffect(() => {
    if (!aberto) {
      setCalcAberta(false)
      setConfirmandoExclusao(false)
      setConfirmandoAntecip(false)
      setExpandindo(false)
      setErro(null)
      setSalvarPadrao(true)   // volta ao default marcado
      setSugestaoAplicada(false)
      setSugestoes([])
      setSugestoesAbertas(false)
      setSugestaoIdx(0)
      ignorarFoco.current = false
    }
  }, [aberto])

  // Foco no campo Tipo ao abrir o drawer (após animação)
  useEffect(() => {
    if (aberto) {
      const timer = setTimeout(() => tipoRef.current?.focus(), 150)
      return () => clearTimeout(timer)
    }
  }, [aberto])
  if (carregando) return null

  return (
    <>
      <Drawer
        open={aberto}
        onClose={onFechar}
        fecharAoClicarFora={false}
        titulo={editando ? 'Editar lançamento' : 'Novo lançamento'}
        subtitulo={editando?.descricao ?? 'Preencha os dados abaixo'}
        rodape={
          // Grid de 2 colunas — com recorrência (Excluir + Antecipar + Cancelar
          // + Atualizar = 4 botões) uma única linha flex não cabia na largura
          // do drawer e "Atualizar" saía da tela. 2 por linha sempre cabe.
          <div className="grid grid-cols-2 gap-2 w-full">
            {editando && (
              <button
                onClick={() => setConfirmandoExclusao(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[16px] font-semibold transition-colors"
                style={{ background: 'rgba(255,107,74,0.1)', color: '#ff6b4a', border: '1px solid rgba(255,107,74,0.3)' }}
              >
                <Trash2 size={13} /> Excluir
              </button>
            )}
            {editando && podeAntecipar && (
              <button
                onClick={() => setConfirmandoAntecip(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[16px] font-semibold transition-colors"
                style={{ background: 'rgba(240,180,41,0.1)', color: '#f0b429', border: '1px solid rgba(240,180,41,0.3)' }}
              >
                <Zap size={13} /> Antecipar
              </button>
            )}
            <BtnCancelar onClick={onFechar} />
            {!editando && (
              <button
                onClick={() => salvar(true)}
                disabled={salvando}
                className="flex items-center justify-center px-3 py-2.5 rounded-lg border text-[16px] font-semibold transition-all hover:bg-av-green/5"
                style={{ borderColor: 'rgba(0,200,150,0.3)', color: '#00c896' }}
              >
                {salvando ? 'Salvando…' : '+ Criar novo'}
              </button>
            )}
            <BtnSalvar editando={!!editando} salvando={salvando} onClick={() => salvar()}
              labelSalvar="Salvar" labelEditar="Atualizar" />
          </div>
        }
      >
        {/* Tipo */}
        <Field label="Tipo" data-tutorial="drawer-tipo">
          <div ref={tipoRef} tabIndex={-1} className="outline-none">
          <Segmented
            opcoes={[
              { value: 'DESPESA',       label: 'Despesa'       },
              { value: 'RECEITA',       label: 'Receita'       },
              { value: 'TRANSFERENCIA', label: 'Transferência' },
            ]}
            value={form.tipo} onChange={v => set({ tipo: v as TipoTx })} />
          </div>
        </Field>

        {/* Data */}
        <Field label="Data *">
          <CampoData ref={dataRef} value={form.data} onChange={v => set({ data: v })} />
        </Field>

        {/* Descrição — antes da Categoria para que o assistente de lançamento
            (que sugere categoria/conta a partir da descrição) faça sentido */}
        <Field label="Descrição *" data-tutorial="drawer-descricao">
          <div className="relative">
            <Input ref={descricaoRef} value={form.descricao} className="focus:ring-1 focus:ring-av-green/50"
              onChange={e => set({ descricao: e.target.value })}
              onFocus={() => { if (sugestoes.length > 0) setSugestoesAbertas(true) }}
              onBlur={() => { setTimeout(() => setSugestoesAbertas(false), 150) }}
              onKeyDown={e => {
                // Ctrl+Espaço → abre o assistente (lista todos se termo curto, ou exibe resultado atual)
                if (e.ctrlKey && e.key === ' ') {
                  e.preventDefault()
                  if (!editando) {
                    if (sugestoes.length > 0) {
                      setSugestoesAbertas(true)
                    } else {
                      const termo = form.descricao.trim()
                      const busca = termo.length >= 2
                        ? buscarSugestoes(termo)
                        : buscarTodasSugestoes()
                      busca.then(lista => {
                        setSugestoes(lista)
                        setSugestaoIdx(0)
                        if (lista.length > 0) setSugestoesAbertas(true)
                      })
                    }
                  }
                  return
                }
                if (e.key === 'Escape') {
                  if (sugestoesAbertas) {
                    // Drawer também escuta Escape no document e fecharia.
                    // Bloqueia o native event para que Escape feche apenas
                    // o dropdown enquanto ele estiver aberto.
                    e.nativeEvent.stopImmediatePropagation()
                    setSugestoesAbertas(false)
                  }
                  return
                }
                if (!sugestoesAbertas || sugestoes.length === 0) return
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setSugestaoIdx(i => Math.min(i + 1, sugestoes.length - 1))
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setSugestaoIdx(i => Math.max(i - 1, 0))
                } else if (e.key === 'Enter') {
                  e.preventDefault()
                  const escolhida = sugestoes[sugestaoIdx]
                  if (escolhida) aplicarSugestao(escolhida)
                } else if (e.key === 'Tab') {
                  // Tab também aplica a sugestão destacada e avança o foco.
                  const escolhida = sugestoes[sugestaoIdx]
                  if (escolhida) { e.preventDefault(); aplicarSugestao(escolhida) }
                }
              }}
              list={modoInvestimento ? 'ativos-investimento' : undefined}
              placeholder={modoInvestimento ? 'Selecione um ativo (ex: PETR4)...' : 'Ex: Conta de luz, Salário...'} maxLength={200} />
            {modoInvestimento && (
              <datalist id="ativos-investimento">
                {opcoesAtivos.map(label => <option key={label} value={label} />)}
              </datalist>
            )}
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[14px]"
              style={{ color: '#8b92a8' }}>
              {sugestaoAplicada && !editando && (
                <Sparkles size={11} style={{ color: '#a78bfa' }} className="opacity-80"
                  aria-label="Preenchido pelo assistente" />
              )}
              {form.descricao.length}/200
            </span>

            {/* Dropdown de sugestões (mais recente primeiro) — desligado no modo investimento, que usa a lista de ativos */}
            {!editando && !modoInvestimento && sugestoesAbertas && sugestoes.length > 0 && (
              <div
                className="absolute left-0 right-0 mt-1 z-50 rounded-lg shadow-xl border"
                style={{ background: '#1a1f2e', borderColor: 'rgba(167,139,250,0.35)', maxHeight: 240, overflowY: 'auto' }}
                onMouseDown={e => e.preventDefault()}  // evita blur do input antes do click
              >
                <div className="px-3 py-1.5 border-b border-white/5 flex items-center gap-1.5">
                  <Sparkles size={11} style={{ color: '#a78bfa' }} />
                  <span className="text-[14px] font-semibold uppercase tracking-wide" style={{ color: '#a78bfa' }}>
                    Sugestões do assistente ({sugestoes.length})
                  </span>
                  <span className="ml-auto text-[13px]" style={{ color: '#4a5168' }}>
                    ↑↓ navegar · Enter selecionar · Esc fechar · Ctrl+␣ abrir
                  </span>
                </div>
                <div ref={sugestoesListRef}>
                {sugestoes.map((s, idx) => {
                  const conta   = contas.find(c => c.conta_id === s.conta_origem_id)
                  const destino = contas.find(c => c.conta_id === s.conta_destino_id)
                  const cat     = categorias.find(c => c.id === s.categoria_id)
                  const catPai  = cat?.id_pai ? categorias.find(c => c.id === cat.id_pai) : null
                  const focado  = idx === sugestaoIdx
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onMouseEnter={() => setSugestaoIdx(idx)}
                      onClick={() => aplicarSugestao(s)}
                      className="w-full text-left px-3 py-2 transition-colors border-b border-white/5 last:border-0"
                      style={{
                        background: focado ? 'rgba(167,139,250,0.12)' : 'transparent',
                        borderLeft: focado ? '2px solid #a78bfa' : '2px solid transparent',
                      }}
                    >
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[16px] font-semibold flex-1 truncate" style={{ color: '#e8eaf0' }}>
                          {s.descricao}
                        </span>
                        {s.is_transferencia && (
                          <span className="text-[13px] px-1.5 py-0.5 rounded"
                            style={{ background: 'rgba(167,139,250,0.15)', color: '#a78bfa' }}>
                            Transf.
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px]" style={{ color: '#8b92a8' }}>
                        {cat && (
                          <span>
                            {cat.icone ? `${cat.icone} ` : ''}{catPai ? `${catPai.descricao} / ` : ''}{cat.descricao}
                          </span>
                        )}
                        {conta && (
                          <span>· {conta.nome}{destino && s.is_transferencia ? ` → ${destino.nome}` : ''}</span>
                        )}
                      </div>
                    </button>
                  )
                })}
                </div>
              </div>
            )}
          </div>
          {sugestaoAplicada && !editando && !modoInvestimento && (
            <p className="text-[14px] mt-1" style={{ color: '#a78bfa' }}>
              Sugestão aplicada — confira os campos antes de salvar.
            </p>
          )}
          {modoInvestimento && (
            <p className="text-[14px] mt-1" style={{ color: '#8b92a8' }}>
              Categoria de investimento — descreva preferencialmente com um ativo
              {opcoesAtivos.length === 0 ? ' (nenhum ativo cadastrado ainda).' : '.'}
            </p>
          )}
        </Field>

        {/* Valor */}
        <Field label="Valor *" data-tutorial="drawer-valor">
          <button
            ref={valorBtnRef}
            type="button"
            aria-label="Valor"
            onClick={abrirCalc}
            onFocus={() => { if (!ignorarFoco.current && Capacitor.isNativePlatform()) abrirCalc() }}
            className="w-full text-left px-3 py-2 rounded-lg border transition-colors text-[17px] outline-none focus:ring-1 focus:ring-av-green/50"
            style={{
              background: '#252d42',
              borderColor: calcAberta ? '#00c896' : 'rgba(255,255,255,0.1)',
              color: form.valor ? '#e8eaf0' : 'rgba(255,255,255,0.3)',
            }}
          >
            {form.valor || '0,00'}
          </button>
          {calcAberta && (
            <Calculadora
              valorInicial={parsearValorBR(form.valor)}
              onConfirmar={confirmarCalc}
              onFechar={fecharCalc}
              dataLancamento={form.data}
              onConversaoDolar={handleConversaoDolar}
            />
          )}
        </Field>

        {/* Categoria — depois da Descrição: o assistente preenche a categoria a
            partir da descrição digitada */}
        {form.tipo !== 'TRANSFERENCIA' && (
          <Field label="Categoria *" data-tutorial="drawer-categoria">
            <SearchableSelect
              opcoes={opcoesCategorias}
              value={form.categoria_id}
              onChange={id => set({ categoria_id: id })}
              placeholder="Selecione a categoria"
              className="focus:ring-1 focus:ring-av-green/50"
            />
          </Field>
        )}

        {/* Conta origem */}
        <Field label={form.tipo === 'TRANSFERENCIA' ? 'Conta origem *' : 'Conta *'} data-tutorial="drawer-conta">
          <SearchableSelect
            opcoes={opcoesContas}
            value={form.conta_id}
            onChange={id => set({
              conta_id: id,
              // Transferência com destino ainda vazio: a conta que estava na
              // origem (ex.: pré-preenchida pelo filtro de conta da página)
              // vai pro destino em vez de simplesmente sumir — evita que o
              // usuário tenha que escolher os dois lados de novo quando só
              // queria inverter o sentido da transferência.
              ...(form.tipo === 'TRANSFERENCIA' && !form.conta_destino_id && form.conta_id && form.conta_id !== id
                ? { conta_destino_id: form.conta_id }
                : {}),
            })}
            placeholder="Selecione a conta..."
            className="focus:ring-1 focus:ring-av-green/50"
          />
        </Field>

        {/* Conta destino — só transferência */}
        {form.tipo === 'TRANSFERENCIA' && (
          <Field label="Conta destino *">
            <SearchableSelect
              opcoes={opcoesContas.filter(c => c.id !== form.conta_id)}
              value={form.conta_destino_id}
              onChange={id => set({ conta_destino_id: id })}
              placeholder="Selecione a conta destino..."
              className="focus:ring-1 focus:ring-av-green/50"
            />
          </Field>
        )}

        {/* Status */}
        <Field label="Status" data-tutorial="drawer-status">
          <Segmented
            opcoes={[
              { value: 'PAGO',     label: 'Pago'     },
              { value: 'PENDENTE', label: 'Pendente' },
              { value: 'PROJECAO', label: 'Projeção' },
            ]}
            value={form.status} onChange={v => set({ status: v as StatusTx })} />
        </Field>

        {/* Recorrência */}
        {(
          <Field label="Recorrência" data-tutorial="drawer-recorrencia">
            {!editando ? (
              <>
                <Toggle checked={form.recorrente} onChange={v => set({ recorrente: v })}
                  label={form.recorrente ? 'Recorrente' : 'Lançamento único'} />
                {form.recorrente && (
                  <div className="mt-2 flex gap-2">
                    <div className="w-20">
                      <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>A cada</p>
                      <Input type="number" min="1" max="99" value={form.intervalo_recorrencia}
                        onChange={e => set({ intervalo_recorrencia: e.target.value })} />
                    </div>
                    <div className="flex-1">
                      <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>
                        {parseInt(form.intervalo_recorrencia) > 1
                          ? ({ MENSAL: 'meses', SEMANAL: 'semanas', ANUAL: 'anos', DIARIA: 'dias' } as Record<string, string>)[form.tipo_recorrencia] ?? 'períodos'
                          : 'Frequência'}
                      </p>
                      <select
                        value={form.tipo_recorrencia}
                        onChange={e => set({ tipo_recorrencia: e.target.value })}
                        className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green transition-colors"
                        style={{ color: '#e8eaf0' }}
                      >
                        <option value="MENSAL">Mensal</option>
                        <option value="SEMANAL">Semanal</option>
                        <option value="ANUAL">Anual</option>
                        <option value="DIARIA">Diária</option>
                      </select>
                    </div>
                    <div className="w-20">
                      <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>Parcelas</p>
                      <Input type="number" min="2" max="999" value={form.total_parcelas}
                        onChange={e => set({ total_parcelas: e.target.value })} />
                    </div>
                  </div>
                )}
              </>
            ) : (
              editando.id_recorrencia ? (
                <>
                  <div className="flex items-center gap-2 bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 mb-2">
                    <Repeat2 size={14} style={{ color: '#f0b429', flexShrink: 0 }} />
                    <div>
                      <p className="text-[16px] font-semibold" style={{ color: '#e8eaf0' }}>
                        Parcela {editando.nr_parcela} de {editando.total_parcelas}
                      </p>
                      <p className="text-[14px]" style={{ color: '#8b92a8' }}>
                        {editando.tipo_recorrencia === 'PARCELA' ? 'Parcelado' :
                         editando.tipo_recorrencia === 'PROJECAO' ? 'Projeção recorrente' : 'Recorrente'}
                      </p>
                    </div>
                  </div>
                  
                  <>
                    <p className="text-[14px] mb-1.5" style={{ color: '#8b92a8' }}>Alterar</p>
                    <div className="flex flex-col gap-1">
                      {([
                        { value: 'SOMENTE_ESTE',    label: 'Somente este lançamento' },
                        ...(editando.nr_parcela !== editando.total_parcelas ? [{ value: 'ESTE_E_SEGUINTES', label: 'Este e os próximos' }] : []),
                      ] as const).filter(() => !expandindo).map(op => (
                          <label
                            key={op.value}
                            className="flex items-center gap-2 cursor-pointer px-3 py-2 rounded-lg border transition-colors"
                            style={{
                              background:  escopo === op.value ? 'rgba(0,200,150,0.08)' : 'transparent',
                              borderColor: escopo === op.value ? 'rgba(0,200,150,0.4)'  : 'rgba(255,255,255,0.08)',
                            }}
                          >
                            <input 
                              type="radio" 
                              name="escopo" 
                              value={op.value}
                              checked={escopo === op.value} 
                              onChange={() => setEscopo(op.value as 'SOMENTE_ESTE' | 'ESTE_E_SEGUINTES')}
                              style={{
                                WebkitAppearance: 'none',
                                MozAppearance: 'none',
                                appearance: 'none',
                                width: '16px',
                                height: '16px',
                                border: '2px solid #00c896',
                                borderRadius: '50%',
                                backgroundColor: escopo === op.value ? '#00c896' : 'transparent',
                                cursor: 'pointer',
                                position: 'relative',
                                transition: 'all 0.2s ease'
                              }}
                            />
                            <span className="text-[16px]" style={{ color: escopo === op.value ? '#e8eaf0' : '#8b92a8' }}>
                              {op.label}
                            </span>
                          </label>
                        ))}
                    </div>

                    {/* Campos de edição da recorrência - só aparecem com ESTE_E_SEGUINTES */}
                    {escopo === 'ESTE_E_SEGUINTES' && !expandindo && (
                        <div className="mt-2">
                          <p className="text-[14px] mb-1.5" style={{ color: '#8b92a8' }}>Parâmetros da recorrência</p>
                          <div className="flex gap-2">
                            <div className="w-20">
                              <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>A cada</p>
                              <Input type="number" min="1" max="99" value={form.intervalo_recorrencia}
                                onChange={e => { frequenciaAlterada.current = true; set({ intervalo_recorrencia: e.target.value }) }} />
                            </div>
                            <div className="flex-1">
                              <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>
                                {parseInt(form.intervalo_recorrencia) > 1
                                  ? ({ MENSAL: 'meses', SEMANAL: 'semanas', ANUAL: 'anos', DIARIA: 'dias' } as Record<string, string>)[form.tipo_recorrencia] ?? 'períodos'
                                  : 'Frequência'}
                              </p>
                              <select
                                value={form.tipo_recorrencia}
                                onChange={e => { frequenciaAlterada.current = true; set({ tipo_recorrencia: e.target.value }) }}
                                className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green transition-colors"
                                style={{ color: '#e8eaf0' }}
                              >
                                <option value="MENSAL">Mensal</option>
                                <option value="SEMANAL">Semanal</option>
                                <option value="ANUAL">Anual</option>
                                <option value="DIARIA">Diária</option>
                              </select>
                            </div>
                            <div className="w-20">
                              <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>Parcelas</p>
                              <Input type="number" min={Math.max(2, editando.nr_parcela ?? 2)} max="999" value={form.total_parcelas}
                                onChange={e => set({ total_parcelas: e.target.value })} />
                            </div>
                          </div>
                          {(parseInt(form.total_parcelas) || 0) < (editando.nr_parcela ?? 0) ? (
                            <p role="alert" className="text-[14px] mt-1.5" style={{ color: '#f87171' }}>
                              Você está na parcela {editando.nr_parcela}: informe {editando.nr_parcela} ou mais.
                            </p>
                          ) : (
                            <p className="text-[14px] mt-1.5" style={{ color: '#8b92a8' }}>
                              Você está na parcela {editando.nr_parcela}: o mínimo é {editando.nr_parcela}.
                            </p>
                          )}
                      </div>
                    )}

                    {/* Expandir recorrência — disponível apenas na última parcela */}
                    {editando.nr_parcela === editando.total_parcelas && (
                      <div className="mt-2">
                        {!expandindo ? (
                          <button
                            type="button"
                            onClick={() => { setExpandindo(true); setEscopo('SOMENTE_ESTE') }}
                            className="w-full flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[16px] font-medium transition-colors hover:bg-white/5"
                            style={{ borderColor: 'rgba(96,165,250,0.3)', color: '#60a5fa' }}
                          >
                            <Repeat2 size={13} /> Expandir recorrência
                          </button>
                        ) : (
                          <div
                            className="rounded-lg border p-3"
                            style={{ borderColor: 'rgba(96,165,250,0.3)', background: 'rgba(96,165,250,0.06)' }}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <p className="text-[15px] font-semibold" style={{ color: '#60a5fa' }}>
                                Expandir recorrência
                              </p>
                              <button
                                type="button"
                                onClick={() => setExpandindo(false)}
                                className="text-[14px] hover:underline"
                                style={{ color: '#8b92a8' }}
                              >
                                cancelar
                              </button>
                            </div>

                            {/* Resumo da série atual (somente leitura) */}
                            <p className="text-[14px] mb-2" style={{ color: '#8b92a8' }}>
                              Frequência: <span style={{ color: '#e8eaf0' }}>
                                {({ MENSAL: 'Mensal', SEMANAL: 'Semanal', ANUAL: 'Anual', DIARIA: 'Diária' } as Record<string, string>)[form.tipo_recorrencia] ?? form.tipo_recorrencia}
                                {parseInt(form.intervalo_recorrencia) > 1 ? ` · a cada ${form.intervalo_recorrencia}` : ''}
                              </span>
                            </p>

                            {/* Atalhos rápidos */}
                            <div className="flex gap-1.5 mb-2">
                              {['3','6','12'].map(n => (
                                <button
                                  key={n}
                                  type="button"
                                  onClick={() => setQtdAdicional(n)}
                                  className="flex-1 rounded-lg py-1.5 text-[16px] font-semibold transition-colors"
                                  style={{
                                    background: qtdAdicional === n ? 'rgba(96,165,250,0.2)' : '#252d42',
                                    borderWidth: 1,
                                    borderStyle: 'solid',
                                    borderColor: qtdAdicional === n ? 'rgba(96,165,250,0.5)' : 'transparent',
                                    color: qtdAdicional === n ? '#60a5fa' : '#8b92a8',
                                  }}
                                >
                                  +{n}
                                </button>
                              ))}
                            </div>

                            {/* Input manual */}
                            <div className="flex items-center gap-2">
                              <p className="text-[15px] whitespace-nowrap" style={{ color: '#8b92a8' }}>Adicionar</p>
                              <Input
                                type="number" min="1" max="999"
                                value={qtdAdicional}
                                onChange={e => setQtdAdicional(e.target.value)}
                                className="w-20"
                              />
                              <p className="text-[15px] whitespace-nowrap" style={{ color: '#8b92a8' }}>
                                parcelas →&nbsp;
                                <span style={{ color: '#e8eaf0', fontWeight: 600 }}>
                                  total {(editando.total_parcelas ?? 0) + (parseInt(qtdAdicional) || 0)}
                                </span>
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                </>
              ) : (
                /* Lançamento único sendo editado — permite converter para recorrente */
                form.tipo !== 'TRANSFERENCIA' && (
                  <>
                    <Toggle checked={form.recorrente} onChange={v => set({ recorrente: v })}
                      label={form.recorrente ? 'Recorrente' : 'Lançamento único'} />
                    {form.recorrente && (
                      <>
                        <div className="mt-2 flex gap-2">
                          <div className="w-20">
                            <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>A cada</p>
                            <Input type="number" min="1" max="99" value={form.intervalo_recorrencia}
                              onChange={e => set({ intervalo_recorrencia: e.target.value })} />
                          </div>
                          <div className="flex-1">
                            <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>
                              {parseInt(form.intervalo_recorrencia) > 1
                                ? ({ MENSAL: 'meses', SEMANAL: 'semanas', ANUAL: 'anos', DIARIA: 'dias' } as Record<string, string>)[form.tipo_recorrencia] ?? 'períodos'
                                : 'Frequência'}
                            </p>
                            <select
                              value={form.tipo_recorrencia}
                              onChange={e => set({ tipo_recorrencia: e.target.value })}
                              className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2 text-[17px] outline-none focus:border-av-green transition-colors"
                              style={{ color: '#e8eaf0' }}
                            >
                              <option value="MENSAL">Mensal</option>
                              <option value="SEMANAL">Semanal</option>
                              <option value="ANUAL">Anual</option>
                              <option value="DIARIA">Diária</option>
                            </select>
                          </div>
                          <div className="w-20">
                            <p className="text-[14px] mb-1" style={{ color: '#8b92a8' }}>Parcelas</p>
                            <Input type="number" min="2" max="999" value={form.total_parcelas}
                              onChange={e => set({ total_parcelas: e.target.value })} />
                          </div>
                        </div>
                        <p className="text-[14px] mt-2 px-2 py-1.5 rounded-lg" style={{ color: '#f0b429', background: 'rgba(240,180,41,0.08)', border: '1px solid rgba(240,180,41,0.2)' }}>
                          Este lançamento será substituído por {form.total_parcelas || 2} parcelas recorrentes.
                        </p>
                      </>
                    )}
                  </>
                )
              )
            )}
          </Field>
        )}

        {/* Observação */}
        <Field label="Observação">
          <textarea
            value={form.observacao}
            onChange={e => set({ observacao: e.target.value })}
            placeholder="Observação opcional..."
            rows={2}
            className="w-full bg-[#252d42] border border-white/10 rounded-lg px-3 py-2
              text-[17px] outline-none focus:border-av-green focus:ring-1 focus:ring-av-green/50 transition-colors
              placeholder:text-white/30 resize-none"
            style={{ color: '#e8eaf0' }}
          />
        </Field>

        {/* Criar lembrete — só para novos lançamentos com data futura */}
        {!editando && form.tipo !== 'TRANSFERENCIA' && (
          <label
            className="flex items-center gap-2.5 cursor-pointer select-none"
            style={{ opacity: form.data > hojeStr ? 1 : 0.4 }}
          >
            <input
              type="checkbox"
              checked={form.criarLembrete}
              disabled={form.data <= hojeStr}
              onChange={e => set({ criarLembrete: e.target.checked })}
              className="w-4 h-4 rounded accent-yellow-400"
            />
            <span className="text-[16px]" style={{ color: '#f0b429' }}>
              Criar lembrete para este lançamento
            </span>
            {form.data <= hojeStr && (
              <span className="text-[14px]" style={{ color: '#8b92a8' }}>
                (data deve ser futura)
              </span>
            )}
          </label>
        )}

        {/* Salvar como padrão — registra descrição/categoria/conta(s) no
            Assistente para preenchimento automático futuro. Só em criação. */}
        {!editando && (
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={salvarPadrao}
              onChange={e => setSalvarPadrao(e.target.checked)}
              className="w-4 h-4 rounded accent-purple-400"
            />
            <Sparkles size={12} style={{ color: '#a78bfa' }} />
            <span className="text-[16px]" style={{ color: '#a78bfa' }}>
              Salvar como padrão (auto-preencher da próxima vez)
            </span>
          </label>
        )}

        {erro && (
          <p 
            className="text-[16px] bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2"
            style={{ color: '#f87171' }}
            data-error-message
          >{erro}</p>
        )}
      </Drawer>

      {/* Modal confirmação exclusão */}
      {confirmandoExclusao && editando && (
        <ModalExcluir
          nome={editando.descricao}
          mensagem="Esta ação é permanente e não pode ser desfeita."
          onConfirmar={confirmarExcluir}
          onCancelar={() => setConfirmandoExclusao(false)}
          salvando={excluindo}
        />
      )}

      {/* Modal confirmação antecipação */}
      {confirmandoAntecip && editando && (() => {
        const nrAtual       = editando.nr_parcela ?? 0
        const totalParc     = editando.total_parcelas ?? 0
        const nTodas        = Math.max(0, totalParc - nrAtual)
        const valorUnitario = editando.valor
        const escolhidas    = parcelasSeguintes.filter(t => parcelasEscolhidas.includes(t.nr_parcela ?? 0))
        const nFuturas      = anteciparEscolher ? escolhidas.length : nTodas
        const somaFuturas   = anteciparEscolher
          ? escolhidas.reduce((s, t) => s + t.valor, 0)
          : nTodas * valorUnitario
        const valorTotal    = valorUnitario + somaFuturas
        const corValor      = editando.tipo === 'RECEITA' ? '#00c896' : '#f87171'
        const sinal         = editando.tipo === 'RECEITA' ? '+' : '-'
        const semEscolha    = anteciparEscolher && escolhidas.length === 0
        return (
          <div role="dialog" aria-modal="true" aria-label="Confirmar antecipação"
            className="fixed inset-0 z-[200] flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60" onClick={() => setConfirmandoAntecip(false)} />
            <div className="relative bg-[#1a1f2e] border border-white/10 rounded-2xl shadow-xl w-full max-w-sm mx-4 p-5">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-yellow-400/10">
                  <Zap size={16} style={{ color: '#f0b429' }} />
                </div>
                <p className="text-[18px] font-semibold" style={{ color: '#e8eaf0' }}>Confirmar antecipação</p>
              </div>

              {/* Escopo: todas as seguintes ou só algumas */}
              <div className="grid grid-cols-2 gap-1 p-1 mb-3 rounded-lg bg-[#252d42]" role="radiogroup" aria-label="Quais parcelas antecipar">
                {([
                  { v: false, t: `Todas (${nTodas})` },
                  { v: true,  t: 'Escolher parcelas' },
                ] as const).map(o => (
                  <button key={String(o.v)} type="button" role="radio"
                    aria-checked={anteciparEscolher === o.v}
                    onClick={() => setAnteciparEscolher(o.v)}
                    className="py-1.5 rounded-md text-[14px] font-semibold transition-all"
                    style={anteciparEscolher === o.v
                      ? { background: '#f0b429', color: '#0a0f1a' }
                      : { color: '#8b92a8' }}>
                    {o.t}
                  </button>
                ))}
              </div>

              {anteciparEscolher && (
                <div className="mb-3 rounded-xl border border-white/10 max-h-48 overflow-y-auto divide-y divide-white/5">
                  {carregandoSeguintes && (
                    <p className="p-3 text-[14px] text-center" style={{ color: '#8b92a8' }}>Carregando parcelas…</p>
                  )}
                  {!carregandoSeguintes && parcelasSeguintes.length === 0 && (
                    <p className="p-3 text-[14px] text-center" style={{ color: '#8b92a8' }}>Nenhuma parcela seguinte encontrada.</p>
                  )}
                  {parcelasSeguintes.map(t => {
                    const nr = t.nr_parcela ?? 0
                    const marcada = parcelasEscolhidas.includes(nr)
                    return (
                      <label key={t.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-white/5">
                        <input type="checkbox" checked={marcada} onChange={() => alternarParcelaEscolhida(nr)}
                          className="w-4 h-4 accent-[#f0b429]" />
                        <span className="flex-1 text-[15px]" style={{ color: '#e8eaf0' }}>
                          {nr}/{totalParc} · {formatData(t.data)}
                        </span>
                        <span className="text-[15px]" style={{ color: '#8b92a8' }}>{formatBRL(t.valor)}</span>
                      </label>
                    )
                  })}
                </div>
              )}

              <div className="bg-[#252d42] rounded-xl p-3 mb-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-[15px]" style={{ color: '#8b92a8' }}>Descrição</span>
                  <span className="text-[16px] font-medium" style={{ color: '#e8eaf0' }}>{editando.descricao}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[15px]" style={{ color: '#8b92a8' }}>Parcela atual</span>
                  <span className="text-[16px]" style={{ color: '#e8eaf0' }}>
                    {nrAtual}/{totalParc} — {formatBRL(valorUnitario)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[15px]" style={{ color: '#8b92a8' }}>Parcelas a eliminar</span>
                  <span className="text-[16px]" style={{ color: corValor }}>
                    {nFuturas}× — {sinal}{formatBRL(somaFuturas)}
                  </span>
                </div>
                <div className="border-t border-white/5 pt-2 flex justify-between">
                  <span className="text-[15px] font-semibold" style={{ color: '#8b92a8' }}>
                    Total antecipado ({nFuturas + 1} parcelas)
                  </span>
                  <span className="text-[17px] font-bold" style={{ color: corValor }}>
                    {sinal}{formatBRL(valorTotal)}
                  </span>
                </div>
              </div>

              <p className="text-[15px] mb-4 text-center" style={{ color: '#8b92a8' }}>
                A parcela atual será marcada como <span style={{ color: '#00c896' }}>PAGA</span> com o valor consolidado e {anteciparEscolher
                  ? <>as {nFuturas} parcelas escolhidas serão removidas (as demais continuam).</>
                  : <>as {nFuturas} parcelas seguintes serão removidas.</>}
              </p>

              <div className="flex gap-2">
                <button onClick={() => setConfirmandoAntecip(false)} disabled={antecipando}
                  className="flex-1 py-2.5 rounded-lg border border-white/10 text-[16px] font-semibold transition-all hover:border-white/20 disabled:opacity-50"
                  style={{ color: '#8b92a8' }}>
                  Cancelar
                </button>
                <button onClick={confirmarAntecipar} disabled={antecipando || semEscolha}
                  className="flex-1 py-2.5 rounded-lg text-[16px] font-semibold transition-all hover:bg-yellow-400/90 disabled:opacity-50"
                  style={{ background: '#f0b429', color: '#0a0f1a' }}>
                  {antecipando ? 'Antecipando…' : <><Zap size={12} className="inline mr-1" /> Antecipar</>}
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </>
  )
}
