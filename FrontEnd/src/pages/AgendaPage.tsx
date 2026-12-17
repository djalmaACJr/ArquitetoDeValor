import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, CalendarSync, Check, ChevronLeft, ChevronRight, MapPin, Plus, Trash2, CloudSun } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useLembretes } from '../hooks/useLembretes'
import { useDividendos } from '../hooks/useDividendos'
import { useAssembleiasFii } from '../hooks/useAssembleiasFii'
import { usePrazosAcao } from '../hooks/usePrazosAcao'
import ModalLembrete from '../components/ui/ModalLembrete'
import ModalSincronizarAgenda from '../components/ui/ModalSincronizarAgenda'
import { COR_PADRAO_EVENTO } from '../lib/coresEvento'
import { ModalExcluir, Toast } from '../components/ui/shared'
import { dataParaYMD, hojeLocal, diaBR } from '../lib/utils'
import { feriadosDoAno, feriadosLocaisDoAno } from '../lib/feriados'
import { projetarFiis } from '../lib/projecaoProventosFii'
import { useFeriadosLocais } from '../hooks/useFeriadosLocais'
import { useQuery } from '@tanstack/react-query'
import ModalFeriadosLocais from '../components/ui/ModalFeriadosLocais'
import ModalPrevisaoTempo from '../components/ui/ModalPrevisaoTempo'
import { tituloPrevisao, descreverTempo, fundoTempo, type LocalTempo } from '../lib/previsaoTempo'
import { buscarPrevisao, lerLocalTempo, salvarLocalTempo } from '../lib/previsaoTempoRede'
import ModalAgendasExternas from '../components/ui/ModalAgendasExternas'
import { useAgendasExternas } from '../hooks/useAgendasExternas'
import { addDias, diffDias, ocorrenciasNaJanela, deslocarSerie, ajustarMinutos } from '../lib/agendaOcorrencias'
import type { Lembrete } from '../types'

// Agenda estilo Google/Outlook: visões Ano, Mês, Semana e Dia sobre os lembretes
// (que ganharam horário, cor e local). Eventos da B3 (Data COM, proventos,
// assembleias, prazos) aparecem como itens só de leitura, ligáveis/desligáveis.
type Visao = 'ano' | 'mes' | 'semana' | 'dia'

const ALTURA_HORA = 48
// Cores do mentor ativo (skins em styles/globals.css); no Clássico não há --skin-acento e vale o verde da marca.
const ACENTO = 'var(--skin-acento, var(--av-green))'
const SOBRE_ACENTO = 'var(--skin-sobre-acento, #0a0f1a)'
const mix = (cor: string, pct: number) => `color-mix(in srgb, ${cor} ${pct}%, transparent)`
const COR_B3 = '#93c5fd'
const COR_FERIADO = '#e57373'
const COR_TEMPO = '#4fa3d9'
const CHAVE_TEMPO = 'arqvalor:agenda-tempo'
const CHAVE_FERIADOS = 'arqvalor:agenda-feriados'
const CHAVE_OCULTAS = 'arqvalor:agenda-ocultas' // ids de agendas escondidas neste aparelho ('meus' = os eventos daqui)
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

const ymd = (d: Date) => dataParaYMD(d)
const paraDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const somarDias = (s: string, n: number) => { const d = paraDate(s); d.setDate(d.getDate() + n); return ymd(d) }
const inicioSemana = (s: string) => somarDias(s, -paraDate(s).getDay())
const minutos = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }

interface ItemAgenda {
  id:        string
  data:      string
  titulo:    string
  cor:       string
  inicio?:   number   // minutos desde 00:00; ausente = dia inteiro
  fim?:      number
  local?:    string | null
  concluido?: boolean
  lembrete?: Lembrete // ausente = evento B3 (só leitura)
  multi?:    boolean  // faz parte de um evento de vários dias (não arrasta na grade)
  ocInicio?: string   // 1º dia da ocorrência a que este dia pertence
  origem?:   string   // nome da agenda externa (Google/Outlook) — só leitura
}

interface Arraste { id: string; modo: 'mover' | 'redim'; dDias: number; dMin: number; larg: number }

function hhmm(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

// Distribui itens sobrepostos do mesmo dia em colunas lado a lado.
function dispor(itens: ItemAgenda[]) {
  const ord = [...itens].sort((a, b) => a.inicio! - b.inicio! || b.fim! - a.fim!)
  const res: { item: ItemAgenda; col: number; cols: number }[] = []
  let grupo: typeof res = []
  let fimGrupo = -1
  const fecha = () => { const n = Math.max(1, ...grupo.map(g => g.col + 1)); grupo.forEach(g => { g.cols = n }); res.push(...grupo); grupo = [] }
  for (const item of ord) {
    if (grupo.length && item.inicio! >= fimGrupo) fecha()
    const usadas = new Set(grupo.filter(g => g.item.fim! > item.inicio!).map(g => g.col))
    let col = 0
    while (usadas.has(col)) col++
    grupo.push({ item, col, cols: 1 })
    fimGrupo = Math.max(fimGrupo, item.fim!)
  }
  if (grupo.length) fecha()
  return res
}

export default function AgendaPage() {
  const { lembretes, loading, editar, excluir } = useLembretes()
  const { dividendos } = useDividendos({})
  const { assembleias } = useAssembleiasFii()
  const { prazos } = usePrazosAcao()
  const { feriados: feriadosLocais } = useFeriadosLocais()
  const { lidas: agendasExternas } = useAgendasExternas()
  const hoje = hojeLocal()

  const [visao, setVisao]   = useState<Visao>('mes')
  const [ref, setRef]       = useState(hoje)
  const [mostrarB3, setMostrarB3] = useState(true)
  // Feriados: ligado por padrão; a escolha fica neste aparelho.
  const [mostrarTempo, setMostrarTempo] = useState(() => window.localStorage.getItem(CHAVE_TEMPO) !== '0')
  useEffect(() => { window.localStorage.setItem(CHAVE_TEMPO, mostrarTempo ? '1' : '0') }, [mostrarTempo])
  const [localTempo, setLocalTempo] = useState<LocalTempo | null>(() => lerLocalTempo())
  const [escolhendoTempo, setEscolhendoTempo] = useState(false)
  const { data: previsao = [] } = useQuery({
    queryKey: ['agenda-previsao-tempo', localTempo?.lat, localTempo?.lon],
    queryFn: ({ signal }) => buscarPrevisao(localTempo!, signal),
    enabled: !!localTempo && mostrarTempo,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  })
  const [mostrarFeriados, setMostrarFeriados] = useState(() => window.localStorage.getItem(CHAVE_FERIADOS) !== '0')
  useEffect(() => { window.localStorage.setItem(CHAVE_FERIADOS, mostrarFeriados ? '1' : '0') }, [mostrarFeriados])
  const [ocultas, setOcultas] = useState<string[]>(() => {
    try { const v = JSON.parse(window.localStorage.getItem(CHAVE_OCULTAS) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] } catch { return [] }
  })
  useEffect(() => { window.localStorage.setItem(CHAVE_OCULTAS, JSON.stringify(ocultas)) }, [ocultas])
  const alternarAgenda = (id: string) => setOcultas(o => o.includes(id) ? o.filter(x => x !== id) : [...o, id])
  const [filtroAberto, setFiltroAberto] = useState(false)
  // Visão Mês: "+N mais" abre a lista completa do dia (sem sair da visão).
  const [diaAberto, setDiaAberto] = useState<{ dia: string; x: number; y: number } | null>(null)
  useEffect(() => {
    if (!diaAberto) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setDiaAberto(null) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [diaAberto])
  const filtroRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!filtroAberto) return
    const fora = (e: MouseEvent) => { if (!filtroRef.current?.contains(e.target as Node)) setFiltroAberto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFiltroAberto(false) }
    document.addEventListener('mousedown', fora); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc) }
  }, [filtroAberto])
  // Entrar num dia (ou num mês) guarda de onde veio, para o botão "Voltar".
  const [voltarPara, setVoltarPara] = useState<{ visao: Visao; ref: string; scroll?: number } | null>(null)
  const anoRef = useRef<HTMLDivElement>(null)              // rolagem da visão Ano (para voltar ao mesmo ponto)
  const scrollRestaurar = useRef<number | null>(null)
  // Visão Ano: lista do dia fixada com a tecla E (fica na tela mesmo sem o mouse em cima).
  const [diaFixo, setDiaFixo] = useState<string | null>(null)
  const [sincronizando, setSincronizando] = useState(false)
  const [gerindoFeriados, setGerindoFeriados] = useState(false)
  const [gerindoExternas, setGerindoExternas] = useState(false)
  const [modalLocal, setModal] = useState<{ lembrete: Lembrete | null; data: string; hora?: string } | null>(null)
  // "Novo lembrete" do menu lateral chega como /agenda?novo=1: abre o formulário e limpa o parâmetro ao fechar.
  const [busca, setBusca] = useSearchParams()
  const pedidoNovo = busca.get('novo') === '1'
  const modal = modalLocal ?? (pedidoNovo ? { lembrete: null, data: hoje } : null)
  const fecharModal = () => { setModal(null); if (pedidoNovo) setBusca({}, { replace: true }) }
  const [excluindo, setExcluindo] = useState<Lembrete | null>(null)
  const [salvandoExclusao, setSalvandoExclusao] = useState(false)
  const [toast, setToast]   = useState<string | null>(null)
  const gradeRef = useRef<HTMLDivElement>(null)
  const colunasRef = useRef<HTMLDivElement>(null)
  const mesesRef = useRef<(HTMLDivElement | null)[]>([]) // visão Ano: o card de cada mês
  const [diaHover, setDiaHover] = useState<string | null>(null) // visão Ano: dia sob o mouse
  const [arraste, setArraste] = useState<Arraste | null>(null)
  const arrasteRef = useRef<{ x0: number; y0: number; movido: boolean; ini: number; fim: number } | null>(null)
  const suprimirClique = useRef(false)
  const itemArrastado = useRef<ItemAgenda | null>(null)

  // Ao abrir semana/dia, rola até 7h (ou até o 1º evento do dia, se mais cedo).
  useEffect(() => {
    if ((visao === 'semana' || visao === 'dia') && gradeRef.current) gradeRef.current.scrollTop = 7 * ALTURA_HORA - 8
  }, [visao])

  // Intervalo de datas visível — as séries repetidas só são expandidas dentro dele.
  const janela = useMemo((): [string, string] => {
    const d = paraDate(ref)
    if (visao === 'ano') return [`${d.getFullYear()}-01-01`, `${d.getFullYear()}-12-31`]
    if (visao === 'mes') { const i = inicioSemana(ymd(new Date(d.getFullYear(), d.getMonth(), 1))); return [i, somarDias(i, 41)] }
    if (visao === 'semana') { const i = inicioSemana(ref); return [i, somarDias(i, 6)] }
    return [ref, ref]
  }, [visao, ref])

  // Visão Ano: rola até o mês de hoje (só no ano corrente) — com 12 meses, ele nem sempre cabe na tela.
  useEffect(() => {
    if (visao !== 'ano') return
    // Voltando de um dia: devolve a rolagem em que o ano estava, em vez de recentralizar no mês de hoje.
    if (scrollRestaurar.current != null && anoRef.current) {
      anoRef.current.scrollTop = scrollRestaurar.current
      scrollRestaurar.current = null
      return
    }
    // Só o ano corrente centraliza no mês atual; outro ano começa por janeiro.
    const d = paraDate(ref)
    if (d.getFullYear() === new Date().getFullYear()) {
      mesesRef.current[d.getMonth()]?.scrollIntoView({ block: 'center', behavior: 'auto' })
    } else {
      mesesRef.current[0]?.scrollIntoView({ block: 'start', behavior: 'auto' })
    }
  }, [visao, ref])

  // Atalhos: ← → mudam de período (ano/mês/semana/dia, conforme a visão); E fixa/solta a lista do dia sob o mouse (visão Ano); Esc solta a lista, ou volta de onde se entrou; Backspace também volta.
  const algoAberto = !!modalLocal || pedidoNovo || sincronizando || gerindoFeriados || escolhendoTempo || gerindoExternas || !!excluindo || filtroAberto || !!diaAberto
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || algoAberto) return
      const alvo = e.target as HTMLElement | null
      if (alvo && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName))) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        navegar(e.key === 'ArrowLeft' ? -1 : 1) // período da visão: ano, mês, semana ou dia
      } else if ((e.key === 'e' || e.key === 'E') && visao === 'ano') {
        const alvoDia = diaFixo ?? diaHover
        if (!alvoDia) return
        e.preventDefault()
        setDiaFixo(diaFixo ? null : alvoDia)
      } else if (e.key === 'Escape' && diaFixo) {
        setDiaFixo(null)
      } else if ((e.key === 'Escape' || e.key === 'Backspace') && voltarPara) {
        e.preventDefault()
        voltar()
      }
    }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [algoAberto, visao, diaFixo, diaHover, voltarPara])

  // Contador do botão "Agendas": fontes visíveis / total (meus eventos, externas, feriados, B3).
  const totalFontes = agendasExternas.length + 4
  const escondidas = ocultas.filter(o => o === 'meus' || agendasExternas.some(a => a.id === o)).length
    + (mostrarFeriados ? 0 : 1) + (mostrarB3 ? 0 : 1) + (mostrarTempo ? 0 : 1)

  const projecoesFii = useMemo(() => projetarFiis(dividendos, hoje, 6), [dividendos, hoje])

  const itens = useMemo(() => {
    const lista: ItemAgenda[] = []
    const [janIni, janFim] = janela
    for (const l of ocultas.includes('meus') ? [] : lembretes) {
      // Avisos automáticos do cron de proventos poluem a agenda — ficam no mural.
      if (l.descricao.includes('(busca automática):')) continue
      const ini = l.hora_inicio ? minutos(l.hora_inicio) : undefined
      const fim = ini == null ? undefined : l.hora_fim ? minutos(l.hora_fim) : Math.min(ini + 60, 24 * 60)
      const dur = l.data_fim ? diffDias(l.data, l.data_fim) : 0
      for (const oc of ocorrenciasNaJanela(l, janIni, janFim)) {
        // Vários dias: um item por dia coberto (1º dia começa na hora de início, o último termina na de fim).
        for (let k = 0; k <= dur; k++) {
          const dia = addDias(oc, k)
          if (dia < janIni || dia > janFim) continue
          lista.push({
            id: `${l.id}|${dia}`, data: dia, ocInicio: oc, multi: dur > 0,
            titulo: l.descricao, cor: l.cor ?? COR_PADRAO_EVENTO, local: l.local,
            inicio: ini == null ? undefined : (k === 0 ? ini : 0),
            fim:    ini == null ? undefined : (k === dur ? fim! : 24 * 60),
            concluido: l.status === 'CONCLUIDO', lembrete: l,
          })
        }
      }
    }
    // Agendas do Google/Outlook: só leitura (sem `lembrete`, igual aos eventos B3).
    for (const ag of agendasExternas) {
      if (ocultas.includes(ag.id)) continue
      ag.eventos.forEach((ev, n) => {
        const ini = ev.hora_inicio ? minutos(ev.hora_inicio) : undefined
        const fim = ini == null ? undefined : ev.hora_fim ? minutos(ev.hora_fim) : Math.min(ini + 60, 24 * 60)
        const dur = ev.data_fim ? diffDias(ev.data, ev.data_fim) : 0
        for (const oc of ocorrenciasNaJanela(ev, janIni, janFim)) {
          for (let k = 0; k <= dur; k++) {
            const dia = addDias(oc, k)
            if (dia < janIni || dia > janFim) continue
            lista.push({
              id: `ext-${ag.id}-${n}|${dia}`, data: dia, ocInicio: oc, multi: dur > 0, origem: ag.nome,
              titulo: ev.descricao, cor: ag.cor, local: ev.local,
              inicio: ini == null ? undefined : (k === 0 ? ini : 0),
              fim:    ini == null ? undefined : (k === dur ? fim! : 24 * 60),
            })
          }
        }
      })
    }
    if (mostrarFeriados) {
      for (let ano = Number(janIni.slice(0, 4)); ano <= Number(janFim.slice(0, 4)); ano++) {
        for (const fe of [...feriadosDoAno(ano), ...feriadosLocaisDoAno(feriadosLocais, ano)]) {
          if (fe.data < janIni || fe.data > janFim) continue
          lista.push({
            id: `fer-${fe.data}-${fe.nome}-${fe.municipio ?? ''}`, data: fe.data, cor: COR_FERIADO,
            titulo: fe.tipo === 'facultativo' ? `${fe.nome} (facultativo)` : fe.tipo === 'local' && fe.municipio ? `${fe.nome} (${fe.municipio})` : fe.nome,
          })
        }
      }
    }
    if (mostrarTempo && localTempo) {
      for (const p of previsao) {
        if (p.data < janIni || p.data > janFim) continue
        lista.push({ id: `tmp-${p.data}`, data: p.data, cor: COR_TEMPO, titulo: tituloPrevisao(p), origem: `${descreverTempo(p.codigo).texto} · ${localTempo.nome}` })
      }
    }
    if (mostrarB3) {
      const vistos = new Set<string>()
      for (const d of dividendos) {
        const ticker = d.inv_ativos?.ticker
        if (!ticker || d.transacoes?.status !== 'PROJECAO') continue
        for (const [data, rotulo] of [[d.data_com, 'Data COM'], [d.data_pagamento, 'Provento']] as const) {
          if (!data || data < hoje) continue
          const id = `b3-${rotulo}-${d.ativo_id}-${data}`
          if (vistos.has(id)) continue
          vistos.add(id)
          lista.push({ id, data, titulo: `${ticker} · ${rotulo}`, cor: COR_B3 })
        }
      }
      // FIIs têm datas "fixas" (só mudam em fim de semana/feriado): as próximas saem da regra do histórico.
      for (const p of projecoesFii) {
        if (p.data < janIni || p.data > janFim) continue
        lista.push({
          id: `fii-${p.tipo}-${p.ativo_id}-${p.data}`, data: p.data, cor: COR_B3,
          titulo: `${p.ticker} · ${p.tipo === 'datacom' ? 'Data COM' : 'Provento'} (previsto)`,
        })
      }
      for (const a of assembleias) {
        const ticker = a.inv_ativos?.ticker ?? ''
        for (const [pre, iso, rotulo] of [['asm', a.data_evento, 'Assembleia'], ['voto', a.prazo_voto_em, 'Prazo de voto']] as const) {
          const data = diaBR(iso)
          if (data) lista.push({ id: `${pre}-${a.id}`, data, titulo: `${ticker} · ${rotulo}`.replace(/^ · /, ''), cor: COR_B3 })
        }
      }
      for (const p of prazos) lista.push({ id: `pz-${p.chave}`, data: p.prazo, titulo: `${p.ticker} · ${p.titulo}`, cor: COR_B3 })
    }
    return lista
  }, [lembretes, dividendos, projecoesFii, assembleias, prazos, mostrarB3, mostrarTempo, localTempo, previsao, mostrarFeriados, feriadosLocais, agendasExternas, ocultas, hoje, janela])

  // Imagem do tempo no fundo do quadro do dia (só dias com previsão).
  const codigoPorDia = useMemo(() => new Map(mostrarTempo && localTempo ? previsao.map(p => [p.data, p.codigo] as const) : []), [previsao, mostrarTempo, localTempo])
  const fundoDoDia = (dia: string): React.CSSProperties | undefined => {
    const c = codigoPorDia.get(dia)
    return c == null ? undefined : { backgroundImage: fundoTempo(c), backgroundRepeat: 'no-repeat', backgroundPosition: 'right 4px bottom 4px', backgroundSize: 'auto 70%' }
  }

  const porDia = useMemo(() => {
    const m = new Map<string, ItemAgenda[]>()
    for (const i of itens) { const a = m.get(i.data); if (a) a.push(i); else m.set(i.data, [i]) }
    for (const a of m.values()) a.sort((x, y) => (y.id.startsWith('tmp-') ? 1 : 0) - (x.id.startsWith('tmp-') ? 1 : 0) || (x.inicio ?? -1) - (y.inicio ?? -1) || x.titulo.localeCompare(y.titulo))
    return m
  }, [itens])

  // Atualização funcional: o atalho do teclado guarda uma cópia antiga desta função, então nunca pode depender do `ref` capturado.
  function navegar(delta: number) {
    setDiaFixo(null)
    setRef(atual => {
      if (visao === 'ano') { const d = paraDate(atual); d.setDate(1); d.setFullYear(d.getFullYear() + delta); return ymd(d) }
      if (visao === 'mes') { const d = paraDate(atual); d.setDate(1); d.setMonth(d.getMonth() + delta); return ymd(d) }
      return somarDias(atual, delta * (visao === 'semana' ? 7 : 1))
    })
  }

  const refDate = paraDate(ref)
  const titulo =
    visao === 'ano' ? String(refDate.getFullYear())
    : visao === 'mes' ? `${MESES[refDate.getMonth()]} de ${refDate.getFullYear()}`
    : visao === 'dia' ? `${refDate.getDate()} de ${MESES[refDate.getMonth()]} de ${refDate.getFullYear()}`
    : (() => {
        const ini = paraDate(inicioSemana(ref)); const fim = paraDate(somarDias(inicioSemana(ref), 6))
        return ini.getMonth() === fim.getMonth()
          ? `${ini.getDate()} – ${fim.getDate()} de ${MESES[fim.getMonth()]} de ${fim.getFullYear()}`
          : `${ini.getDate()} ${MESES[ini.getMonth()].slice(0, 3)} – ${fim.getDate()} ${MESES[fim.getMonth()].slice(0, 3)} ${fim.getFullYear()}`
      })()

  // Mover a série (ou o evento) `delta` dias, opcionalmente trocando o horário.
  async function aplicar(l: Lembrete, delta: number, horas?: { ini: number; fim: number }) {
    const res = await editar(l.id, {
      ...(delta ? deslocarSerie(l, delta) : {}),
      ...(horas ? { hora_inicio: hhmm(horas.ini), hora_fim: hhmm(Math.min(horas.fim, 24 * 60 - 1)) } : {}),
    })
    if (!res.ok) { setToast(res.erro ?? 'Erro ao mover o evento'); setTimeout(() => setToast(null), 3000) }
  }

  // Soltar um evento (arrastado pelo HTML5 DnD) num dia: move pelo nº de dias de diferença.
  function soltarEm(dia: string) {
    const i = itemArrastado.current
    itemArrastado.current = null
    if (!i?.lembrete) return
    const delta = diffDias(i.data, dia)
    if (delta) void aplicar(i.lembrete, delta)
  }
  const alvoSoltar = (dia: string) => ({
    onDragOver: (e: React.DragEvent) => { if (itemArrastado.current) e.preventDefault() },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); soltarEm(dia) },
  })

  // Arraste por ponteiro na grade de horas: corpo do evento move (horário e dia), alça inferior redimensiona.
  function iniciarArraste(e: React.PointerEvent<HTMLElement>, i: ItemAgenda, modo: Arraste['modo'], nDias: number) {
    if (!i.lembrete || i.multi || e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    arrasteRef.current = { x0: e.clientX, y0: e.clientY, movido: false, ini: i.inicio!, fim: i.fim! }
    // Largura de uma coluna de dia (a ref só é lida aqui, no handler, nunca na renderização).
    const larg = ((colunasRef.current?.getBoundingClientRect().width ?? 0) - 56) / nDias
    setArraste({ id: i.id, modo, dDias: 0, dMin: 0, larg })
  }
  function moverArraste(e: React.PointerEvent<HTMLElement>) {
    const a = arrasteRef.current
    if (!a || !arraste) return
    const dx = e.clientX - a.x0, dy = e.clientY - a.y0
    if (!a.movido && Math.hypot(dx, dy) < 4) return
    a.movido = true
    let dMin = ajustarMinutos((dy / ALTURA_HORA) * 60)
    const dDias = arraste.modo === 'mover' && arraste.larg > 0 ? Math.round(dx / arraste.larg) : 0
    if (arraste.modo === 'mover') dMin = Math.min(Math.max(dMin, -a.ini), 24 * 60 - a.fim)
    else dMin = Math.min(Math.max(dMin, 15 - (a.fim - a.ini)), 24 * 60 - a.fim)
    setArraste({ ...arraste, dDias, dMin })
  }
  function soltarArraste(i: ItemAgenda) {
    const a = arrasteRef.current, st = arraste
    arrasteRef.current = null
    setArraste(null)
    if (!a?.movido || !st || !i.lembrete) return
    suprimirClique.current = true
    setTimeout(() => { suprimirClique.current = false }, 0)
    if (!st.dDias && !st.dMin) return
    void aplicar(i.lembrete, st.dDias, st.modo === 'mover'
      ? { ini: a.ini + st.dMin, fim: a.fim + st.dMin }
      : { ini: a.ini, fim: a.fim + st.dMin })
  }

  function abrirItem(i: ItemAgenda) { if (suprimirClique.current) return; if (i.lembrete) setModal({ lembrete: i.lembrete, data: i.data }) }
  function novo(data: string, hora?: string) { setModal({ lembrete: null, data, hora }) }
  const lembrarOrigem = () => ({ visao, ref, scroll: visao === 'ano' ? anoRef.current?.scrollTop : undefined })
  function irParaDia(data: string) { if (visao !== 'dia') setVoltarPara(lembrarOrigem()); setDiaFixo(null); setRef(data); setVisao('dia') }
  function voltar() {
    if (!voltarPara) return
    scrollRestaurar.current = voltarPara.scroll ?? null
    setVisao(voltarPara.visao); setRef(voltarPara.ref); setVoltarPara(null)
  }

  async function confirmarExclusao() {
    if (!excluindo) return
    setSalvandoExclusao(true)
    const res = await excluir(excluindo.id)
    setSalvandoExclusao(false)
    setExcluindo(null)
    if (!res.ok) { setToast(res.erro ?? 'Erro ao excluir'); setTimeout(() => setToast(null), 3000) }
  }

  const chip = (i: ItemAgenda, compacto = true) => (
    <div key={i.id} role="button" tabIndex={0}
      draggable={!!i.lembrete}
      onDragStart={e => { itemArrastado.current = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', i.titulo) }}
      onDragEnd={() => { itemArrastado.current = null }}
      onClick={e => { e.stopPropagation(); abrirItem(i) }}
      onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); abrirItem(i) } }}
      title={`${i.inicio != null ? `${hhmm(i.inicio)} ` : ''}${i.titulo}${i.origem ? ` — ${i.origem}` : ''}`}
      data-agenda="evento"
      className={`w-full text-left truncate rounded px-1.5 text-[12px] leading-[18px] ${compacto ? '' : 'py-0.5'} ${i.lembrete ? 'cursor-pointer' : 'cursor-default'}`}
      style={{
        background: i.inicio != null ? 'transparent' : mix(i.cor, 20),
        color: 'var(--text-primary)', borderLeft: `3px solid ${i.cor}`,
        opacity: i.concluido ? 0.45 : 1, textDecoration: i.concluido ? 'line-through' : 'none',
      }}>
      {i.inicio != null && <span style={{ color: 'var(--text-muted)' }}>{hhmm(i.inicio)} </span>}{i.titulo}
    </div>
  )

  // ── Visão mensal ────────────────────────────────────────────
  function renderMes() {
    const primeiro = new Date(refDate.getFullYear(), refDate.getMonth(), 1)
    const inicio = inicioSemana(ymd(primeiro))
    const dias = Array.from({ length: 42 }, (_, k) => somarDias(inicio, k))
    const semanas = dias[35] > ymd(new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0)) ? 5 : 6
    const maxChips = semanas === 6 ? 2 : 3 // com 6 semanas a célula é mais baixa
    return (
      <div className="flex flex-col flex-1 min-h-0">
        <div className="grid grid-cols-7 flex-shrink-0">
          {DIAS.map(d => <div key={d} className="text-center text-[12px] py-1" style={{ color: 'var(--text-muted)' }}>{d}</div>)}
        </div>
        <div className="grid grid-cols-7 flex-1 min-h-0 border-t border-l border-[var(--border-subtle)]" style={{ gridTemplateRows: `repeat(${semanas}, minmax(0, 1fr))` }}>
          {dias.slice(0, semanas * 7).map(dia => {
            const doDia = porDia.get(dia) ?? []
            const fora = dia.slice(0, 7) !== ref.slice(0, 7)
            return (
              <div key={dia} onClick={() => novo(dia)} {...alvoSoltar(dia)}
                className="border-r border-b border-[var(--border-subtle)] p-1 overflow-hidden cursor-pointer hover:bg-[var(--tint-1)] min-h-0" style={fundoDoDia(dia)}>
                <button type="button" onClick={e => { e.stopPropagation(); irParaDia(dia) }}
                  data-agenda="dia"
                  className="w-6 h-6 rounded-full text-[13px] flex items-center justify-center mb-0.5 hover:bg-[var(--tint-2)]"
                  style={dia === hoje ? { background: ACENTO, color: SOBRE_ACENTO, fontWeight: 700 } : { color: fora ? 'var(--text-faint)' : 'var(--text-primary)' }}>
                  {Number(dia.slice(8))}
                </button>
                <div className="flex flex-col gap-px">
                  {doDia.slice(0, maxChips).map(i => chip(i))}
                  {doDia.length > maxChips && (
                    <button type="button"
                      onClick={e => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setDiaAberto({ dia, x: r.left, y: r.top }) }}
                      className="text-left text-[12px] px-1.5 hover:underline" style={{ color: 'var(--text-muted)' }}>
                      +{doDia.length - maxChips} mais
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // ── Visão anual: 12 mini-calendários ────────────────────────
  function renderAno() {
    const ano = refDate.getFullYear()
    return (
      <div ref={anoRef} className="flex-1 min-h-0 overflow-y-auto p-4">
        {/* Linhas entre os meses: borda em cima/esquerda do conjunto e embaixo/direita de cada mês, valem para 1, 2 ou 3 colunas. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-[var(--border-subtle)]">
          {MESES.map((nome, m) => {
            const primeiro = new Date(ano, m, 1)
            const inicio = inicioSemana(ymd(primeiro))
            const diasMes = new Date(ano, m + 1, 0).getDate()
            const semanas = Math.ceil((primeiro.getDay() + diasMes) / 7)
            const mesAtual = ano === Number(hoje.slice(0, 4)) && m === Number(hoje.slice(5, 7)) - 1
            return (
              <div key={nome} ref={el => { mesesRef.current[m] = el }} className="flex flex-col p-4 border-r border-b border-[var(--border-subtle)]"
                style={mesAtual ? { background: mix(ACENTO, 9), boxShadow: `inset 0 0 0 2px ${mix(ACENTO, 55)}` } : undefined}
                aria-current={mesAtual ? 'date' : undefined}>
                <button type="button" onClick={() => { setVoltarPara(lembrarOrigem()); setDiaFixo(null); setRef(ymd(primeiro)); setVisao('mes') }}
                  className="text-[15px] font-medium capitalize mb-1 hover:underline self-start"
                  style={{ color: mesAtual ? ACENTO : 'var(--text-primary)', fontWeight: mesAtual ? 700 : undefined }}>
                  {nome}{mesAtual && <span className="ml-2 text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>mês atual</span>}
                </button>
                <div className="grid grid-cols-7 text-center">
                  {DIAS.map((d, k) => <span key={k} className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{d[0]}</span>)}
                  {Array.from({ length: semanas * 7 }, (_, k) => {
                    const dia = somarDias(inicio, k)
                    if (Number(dia.slice(5, 7)) - 1 !== m) return <span key={k} />
                    const doDia = porDia.get(dia) ?? []
                    const cor = doDia.find(i => i.lembrete)?.cor ?? doDia[0]?.cor
                    const ehHoje = dia === hoje
                    return (
                      <button key={k} type="button" onClick={() => irParaDia(dia)}
                        onMouseEnter={() => setDiaHover(dia)} onMouseLeave={() => setDiaHover(h => (h === dia ? null : h))}
                        onFocus={() => setDiaHover(dia)} onBlur={() => setDiaHover(h => (h === dia ? null : h))}
                        data-agenda="dia"
                        className="h-7 text-[12px] rounded-full flex flex-col items-center justify-center hover:bg-[var(--tint-2)] leading-none"
                        style={{
                          // Dia com evento ganha a cor do evento; hoje mantém o verde (com anel na cor, se houver evento).
                          background: ehHoje ? ACENTO : cor ? mix(cor, 45) : undefined,
                          color: ehHoje ? SOBRE_ACENTO : 'var(--text-primary)',
                          fontWeight: ehHoje || cor ? 700 : 400,
                          boxShadow: ehHoje && cor ? `0 0 0 2px ${cor}` : undefined,
                        }}>
                        {Number(dia.slice(8))}
                      </button>
                    )
                  })}
                </div>
                {/* Eventos do dia sob o mouse, abaixo do mês. `mt-auto` cola o quadro no fim do card: meses de 5 e 6 semanas ficam com os quadros alinhados na mesma linha. */}
                <div className="mt-auto pt-1.5"><div className="min-h-[4.5rem] rounded-lg bg-[var(--tint-2)] px-2 py-1.5" aria-live="polite">
                  {(diaFixo ?? diaHover) && (diaFixo ?? diaHover)!.slice(0, 7) === `${ano}-${String(m + 1).padStart(2, '0')}` ? (() => {
                    const diaPainel = (diaFixo ?? diaHover)!
                    const fixo = diaFixo === diaPainel
                    const evs = porDia.get(diaPainel) ?? []
                    const d = paraDate(diaPainel)
                    const visiveis = fixo ? evs : evs.slice(0, 8)
                    return (
                      <div className={fixo ? 'max-h-[16rem] overflow-y-auto' : undefined}>
                        <p className="text-[11px] mb-0.5 flex justify-between gap-2" style={{ color: 'var(--text-muted)' }}>
                          <span>{DIAS[d.getDay()]}, {d.getDate()} de {MESES[d.getMonth()]}</span>
                          {fixo && <span>fixo · E ou Esc solta</span>}
                        </p>
                        {evs.length === 0 && <p className="text-[12px]" style={{ color: 'var(--text-faint)' }}>Sem eventos</p>}
                        <div className={evs.length > 4 ? 'grid grid-cols-2 gap-x-3' : undefined}>
                          {visiveis.map(i => (
                            <p key={i.id} className="text-[12px] truncate leading-[18px]" title={i.titulo} style={{ color: 'var(--text-primary)', borderLeft: `3px solid ${i.cor}`, paddingLeft: 6 }}>
                              {i.inicio != null && <span style={{ color: 'var(--text-muted)' }}>{hhmm(i.inicio)} </span>}{i.titulo}
                            </p>
                          ))}
                        </div>
                        {!fixo && evs.length > 8 && <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>+{evs.length - 8} mais · tecle E para ver tudo</p>}
                      </div>
                    )
                  })() : <p className="text-[12px]" style={{ color: 'var(--text-faint)' }}>Passe o mouse sobre um dia</p>}
                </div></div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // ── Visões semana/dia (grade de horas) ──────────────────────
  function renderGrade(dias: string[]) {
    return (
      <div className="flex flex-col flex-1 min-h-0">
        {/* Cabeçalho + dia inteiro */}
        <div className="flex flex-shrink-0 border-b border-[var(--border-subtle)]" style={{ paddingRight: 8 }}>
          <div className="w-14 flex-shrink-0 text-[11px] flex items-end justify-end pr-2 pb-1" style={{ color: 'var(--text-muted)' }}>dia todo</div>
          {dias.map(dia => {
            const d = paraDate(dia)
            const diaTodo = (porDia.get(dia) ?? []).filter(i => i.inicio == null)
            return (
              <div key={dia} className="flex-1 min-w-0 border-l border-[var(--border-subtle)] px-1 pb-1" style={fundoDoDia(dia)}>
                <button type="button" onClick={() => irParaDia(dia)} className="w-full flex items-center justify-center gap-1.5 py-1">
                  <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>{DIAS[d.getDay()]}</span>
                  <span data-agenda="dia" className="w-7 h-7 rounded-full flex items-center justify-center text-[15px]"
                    style={dia === hoje ? { background: ACENTO, color: SOBRE_ACENTO, fontWeight: 700 } : { color: 'var(--text-primary)' }}>{d.getDate()}</span>
                </button>
                <div className="flex flex-col gap-px" onClick={() => novo(dia)} {...alvoSoltar(dia)}>
                  {diaTodo.map(i => chip(i))}
                </div>
              </div>
            )
          })}
        </div>
        {/* Horas */}
        <div ref={gradeRef} className="flex-1 min-h-0 overflow-y-auto">
          <div ref={colunasRef} className="flex" style={{ height: 24 * ALTURA_HORA }}>
            <div className="w-14 flex-shrink-0 relative">
              {Array.from({ length: 23 }, (_, h) => (
                <span key={h} className="absolute right-2 text-[11px] -translate-y-1/2" style={{ top: (h + 1) * ALTURA_HORA, color: 'var(--text-muted)' }}>
                  {String(h + 1).padStart(2, '0')}:00
                </span>
              ))}
            </div>
            {dias.map(dia => {
              const comHora = (porDia.get(dia) ?? []).filter(i => i.inicio != null)
              return (
                <div key={dia} className="flex-1 min-w-0 border-l border-[var(--border-subtle)] relative"
                  onClick={e => {
                    const r = e.currentTarget.getBoundingClientRect()
                    const meiaHora = Math.floor((e.clientY - r.top) / (ALTURA_HORA / 2))
                    novo(dia, hhmm(Math.min(meiaHora * 30, 23 * 60)))
                  }}>
                  {Array.from({ length: 24 }, (_, h) => (
                    <div key={h} className="absolute left-0 right-0 border-t border-[var(--border-faint)]" style={{ top: h * ALTURA_HORA }} />
                  ))}
                  {dia === hoje && <AgoraLinha />}
                  {dispor(comHora).map(({ item: i, col, cols }) => {
                    const em = arraste?.id === i.id ? arraste : null
                    const ini = i.inicio! + (em && em.modo === 'mover' ? em.dMin : 0)
                    const fimV = i.fim! + (em ? em.dMin : 0)
                    const top = (ini / 60) * ALTURA_HORA
                    const alt = Math.max(((fimV - ini) / 60) * ALTURA_HORA, 20)
                    const podeArrastar = !!i.lembrete && !i.multi
                    return (
                      <button key={i.id} type="button" onClick={e => { e.stopPropagation(); abrirItem(i) }}
                        onPointerDown={podeArrastar ? e => iniciarArraste(e, i, 'mover', dias.length) : undefined}
                        onPointerMove={em ? e => moverArraste(e) : undefined}
                        onPointerUp={em ? () => soltarArraste(i) : undefined}
                        onPointerCancel={em ? () => { arrasteRef.current = null; setArraste(null) } : undefined}
                        data-agenda="evento"
                        className="absolute rounded-md px-1.5 py-0.5 text-left overflow-hidden text-[12px] leading-tight"
                        style={{
                          top, height: alt - 1, left: `calc(${(col / cols) * 100}% + 1px)`, width: `calc(${100 / cols}% - 3px)`,
                          background: mix(i.cor, 25), borderLeft: `3px solid ${i.cor}`, color: 'var(--text-primary)',
                          opacity: i.concluido ? 0.5 : 1, textDecoration: i.concluido ? 'line-through' : 'none',
                          cursor: podeArrastar ? (em?.modo === 'mover' ? 'grabbing' : 'grab') : 'pointer',
                          touchAction: podeArrastar ? 'none' : undefined,
                          transform: em && em.dDias ? `translateX(${em.dDias * em.larg}px)` : undefined,
                          zIndex: em ? 20 : undefined, boxShadow: em ? '0 4px 14px rgba(0,0,0,0.45)' : undefined,
                        }}>
                        <span className="font-semibold">{i.titulo}</span>
                        <span className="block" style={{ color: 'var(--text-secondary)' }}>{hhmm(ini)} – {hhmm(Math.min(fimV, 24 * 60 - 1))}</span>
                        {i.local && alt > 52 && <span className="flex items-center gap-0.5 truncate" style={{ color: 'var(--text-secondary)' }}><MapPin size={10} />{i.local}</span>}
                        {podeArrastar && (
                          <span aria-hidden="true" className="absolute left-0 right-0 bottom-0 h-1.5 cursor-ns-resize"
                            onPointerDown={e => iniciarArraste(e, i, 'redim', dias.length)} />
                        )}
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  const diasGrade = visao === 'dia' ? [ref] : Array.from({ length: 7 }, (_, k) => somarDias(inicioSemana(ref), k))

  return (
    <div className="p-5 flex flex-col h-full min-h-0">
      <div data-agenda="quadro" className="flex-1 min-h-0 flex flex-col rounded-xl border bg-[var(--bg-card)] overflow-hidden">
      <div data-agenda="friso" aria-hidden="true" />
      <div className="flex items-center gap-2 px-4 py-3 flex-wrap flex-shrink-0 border-b border-[var(--border-subtle)]">
        <CalendarDays size={18} style={{ color: ACENTO }} />
        <h1 className="text-[20px] font-bold mr-2">Agenda</h1>
        {voltarPara && (
          <button type="button" onClick={voltar} title="Voltar para onde você estava"
            className="flex items-center gap-1 pl-2 pr-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[14px] hover:border-[var(--text-muted)]"
            style={{ color: ACENTO }}>
            <ChevronLeft size={15} /> Voltar
          </button>
        )}
        <button type="button" onClick={() => setRef(hoje)}
          className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[14px] text-[var(--text-secondary)] hover:border-[var(--text-muted)]">Hoje</button>
        <button type="button" onClick={() => navegar(-1)} aria-label="Anterior"
          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--tint-2)] text-[var(--text-secondary)]"><ChevronLeft size={18} /></button>
        <button type="button" onClick={() => navegar(1)} aria-label="Próximo"
          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--tint-2)] text-[var(--text-secondary)]"><ChevronRight size={18} /></button>
        <h2 className="text-[18px] font-medium capitalize min-w-0 truncate">{titulo}</h2>
        <div className="flex-1" />
        <div ref={filtroRef} className="relative">
          <button type="button" onClick={() => setFiltroAberto(a => !a)} aria-expanded={filtroAberto} aria-haspopup="true"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[14px] text-[var(--text-secondary)] hover:border-[var(--text-muted)]">
            <CalendarDays size={15} /> Agendas{escondidas > 0 ? ` (${totalFontes - escondidas}/${totalFontes})` : ''}
          </button>
          {filtroAberto && (
            <div role="menu" className="absolute right-0 top-full mt-1 z-30 min-w-[240px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 shadow-lg">
              {[{ id: 'meus', nome: 'Meus eventos', cor: COR_PADRAO_EVENTO }, ...agendasExternas].map(a => (
                <label key={a.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-[14px] cursor-pointer hover:bg-[var(--tint-1)]">
                  <input type="checkbox" checked={!ocultas.includes(a.id)} onChange={() => alternarAgenda(a.id)} />
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ background: a.cor }} />
                  <span className="truncate">{a.nome}</span>
                </label>
              ))}
              <div className="my-1 border-t border-[var(--border-faint)]" />
              <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-[14px] cursor-pointer hover:bg-[var(--tint-1)]">
                <input type="checkbox" checked={mostrarFeriados} onChange={e => setMostrarFeriados(e.target.checked)} />
                <span className="w-3 h-3 rounded-full shrink-0" style={{ background: COR_FERIADO }} />
                <span className="flex-1">Feriados</span>
              </label>
              <button type="button" onClick={() => { setFiltroAberto(false); setGerindoFeriados(true) }} title="Cadastrar feriados da sua cidade ou estado"
                className="w-full text-left pl-9 pr-2 py-1 text-[13px] underline-offset-2 hover:underline" style={{ color: 'var(--text-muted)' }}>Meus feriados</button>
              <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-[14px] cursor-pointer hover:bg-[var(--tint-1)]">
                <input type="checkbox" checked={mostrarTempo} onChange={e => setMostrarTempo(e.target.checked)} />
                <span className="w-3 h-3 rounded-full shrink-0" style={{ background: COR_TEMPO }} />
                <span className="flex-1">Previsão do tempo</span>
              </label>
              <button type="button" onClick={() => { setFiltroAberto(false); setEscolhendoTempo(true) }}
                className="w-full text-left pl-9 pr-2 py-1 text-[13px] underline-offset-2 hover:underline truncate" style={{ color: 'var(--text-muted)' }}>{localTempo ? `Cidade: ${localTempo.nome}` : 'Escolher cidade'}</button>
              <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-[14px] cursor-pointer hover:bg-[var(--tint-1)]">
                <input type="checkbox" checked={mostrarB3} onChange={e => setMostrarB3(e.target.checked)} />
                <span className="w-3 h-3 rounded-full shrink-0" style={{ background: COR_B3 }} />
                <span>Eventos B3</span>
              </label>
            </div>
          )}
        </div>
        <div className="flex rounded-lg border border-[var(--border-subtle)] overflow-hidden" role="tablist">
          {([['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['ano', 'Ano']] as const).map(([v, r]) => (
            <button key={v} type="button" role="tab" aria-selected={visao === v} onClick={() => { setVoltarPara(null); setVisao(v) }}
              className={`px-3 py-1.5 text-[14px] ${visao === v ? 'bg-av-green/15 text-av-green font-medium' : 'text-[var(--text-secondary)] hover:bg-[var(--tint-1)]'}`}>{r}</button>
          ))}
        </div>
        <button type="button" onClick={() => setEscolhendoTempo(true)} title={localTempo ? `Previsão do tempo: ${localTempo.nome} (clique para trocar a cidade)` : 'Escolha a cidade para ver a previsão do tempo na Agenda'}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[14px] text-[var(--text-secondary)] hover:border-[var(--text-muted)] max-w-[200px]">
          <CloudSun size={15} className="shrink-0" /> <span className="truncate">{localTempo ? localTempo.nome : 'Previsão do tempo'}</span>
        </button>
        <button type="button" onClick={() => setGerindoExternas(true)} title="Ver aqui agendas de outros calendários (Google, Outlook, Apple…)"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[14px] text-[var(--text-secondary)] hover:border-[var(--text-muted)]">
          <CalendarDays size={15} /> Agendas externas
        </button>
        <button type="button" onClick={() => setSincronizando(true)} title="Publicar esta Agenda para outros calendários (Google, Outlook, Apple…) assinarem"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] text-[14px] text-[var(--text-secondary)] hover:border-[var(--text-muted)]">
          <CalendarSync size={15} /> Publicar agenda
        </button>
        <button type="button" onClick={() => novo(visao === 'ano' || visao === 'mes' ? (ref.slice(0, 7) === hoje.slice(0, 7) ? hoje : ref) : ref)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[14px] font-medium bg-av-green/15 border border-av-green/30 text-av-green hover:bg-av-green/25">
          <Plus size={15} /> Novo evento
        </button>
      </div>

      {loading && <p className="text-[13px] px-4 pt-1" style={{ color: 'var(--text-muted)' }}>Carregando…</p>}
      <div data-agenda="folha" className="flex-1 min-h-0 flex flex-col">
        {visao === 'ano' ? renderAno() : visao === 'mes' ? renderMes() : renderGrade(diasGrade)}
      </div>
      </div>
      <ModalSincronizarAgenda aberto={sincronizando} onFechar={() => setSincronizando(false)} lembretes={lembretes} />
      <ModalFeriadosLocais aberto={gerindoFeriados} onFechar={() => setGerindoFeriados(false)} />
      <ModalPrevisaoTempo aberto={escolhendoTempo} atual={localTempo} onFechar={() => setEscolhendoTempo(false)}
        onEscolher={l => { setLocalTempo(l); salvarLocalTempo(l); if (l) setMostrarTempo(true) }} />
      <ModalAgendasExternas aberto={gerindoExternas} onFechar={() => setGerindoExternas(false)} />
      <Toast msg={toast} />
      {diaAberto && (
        <>
          <div className="fixed inset-0 z-[150]" onClick={() => setDiaAberto(null)} />
          <div role="dialog" aria-label={`Eventos de ${diaAberto.dia.split('-').reverse().join('/')}`}
            onClickCapture={() => setDiaAberto(null)}
            className="fixed z-[151] w-[280px] max-h-[320px] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 shadow-lg flex flex-col gap-px"
            style={{ left: Math.max(8, Math.min(diaAberto.x, window.innerWidth - 292)), top: Math.max(8, Math.min(diaAberto.y, window.innerHeight - 332)) }}>
            <div className="flex items-center justify-between px-1.5 pb-1 text-[13px]" style={{ color: 'var(--text-muted)' }}>
              <span>{Number(diaAberto.dia.slice(8))} de {MESES[Number(diaAberto.dia.slice(5, 7)) - 1]}</span>
              <button type="button" onClick={() => irParaDia(diaAberto.dia)} className="underline-offset-2 hover:underline">Abrir o dia</button>
            </div>
            {(porDia.get(diaAberto.dia) ?? []).map(i => chip(i, false))}
          </div>
        </>
      )}

      {modal && (
        <ModalLembrete
          aberto agenda
          lembrete={modal.lembrete}
          dataInicial={modal.data}
          horaInicial={modal.hora}
          onFechar={fecharModal}
        />
      )}
      {/* Ações rápidas do evento aberto */}
      {modal?.lembrete && (
        <div className="fixed z-[202] left-1/2 -translate-x-1/2 bottom-6 flex gap-2">
          <button type="button" onClick={() => { void editar(modal.lembrete!.id, { status: modal.lembrete!.status === 'CONCLUIDO' ? 'PENDENTE' : 'CONCLUIDO' }); setModal(null) }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[14px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--text-muted)]">
            <Check size={14} /> {modal.lembrete.status === 'CONCLUIDO' ? 'Reabrir' : 'Concluir'}
          </button>
          <button type="button" onClick={() => { setExcluindo(modal.lembrete); setModal(null) }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[14px] bg-[var(--bg-elevated)] border border-red-400/30 text-red-300 hover:border-red-400/60">
            <Trash2 size={14} /> Excluir
          </button>
        </div>
      )}
      {excluindo && (
        <ModalExcluir nome={excluindo.descricao} salvando={salvandoExclusao}
          onCancelar={() => setExcluindo(null)} onConfirmar={confirmarExclusao} />
      )}
    </div>
  )
}

// Linha vermelha da hora atual (atualiza a cada minuto).
function AgoraLinha() {
  const [min, setMin] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
  useEffect(() => {
    const t = setInterval(() => { const d = new Date(); setMin(d.getHours() * 60 + d.getMinutes()) }, 60_000)
    return () => clearInterval(t)
  }, [])
  return <div className="absolute left-0 right-0 h-0.5 bg-red-500 z-10 pointer-events-none" style={{ top: (min / 60) * ALTURA_HORA }} />
}
