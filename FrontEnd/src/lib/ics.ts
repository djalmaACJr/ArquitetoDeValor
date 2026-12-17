// Leitura de arquivos iCalendar (.ics) exportados do Google Agenda / Outlook.
// Função pura: devolve os eventos já no formato dos lembretes da Agenda.
// Fuso: horários em UTC ("Z") viram horário de Brasília (UTC−3, sem horário de verão);
// horários com TZID ou sem fuso são lidos como estão.
import { addDias } from './agendaOcorrencias'

export interface EventoImportado {
  data:        string
  data_fim:    string | null
  descricao:   string
  hora_inicio: string | null
  hora_fim:    string | null
  local:       string | null
  repete:      'DIARIA' | 'SEMANAL' | 'MENSAL' | 'ANUAL' | null
  repete_ate:  string | null
}

export interface ResultadoIcs {
  eventos: EventoImportado[]
  /** Repetições complexas (a cada 2 semanas, dias específicos…) importadas só como o 1º evento. */
  simplificados: number
  /** Cancelados e exceções de uma série (RECURRENCE-ID). */
  ignorados: number
}

const FREQ = { DAILY: 'DIARIA', WEEKLY: 'SEMANAL', MONTHLY: 'MENSAL', YEARLY: 'ANUAL' } as const
const MS_HORA = 3_600_000
const BRASILIA = -3 * MS_HORA

interface Prop { params: Record<string, string>; valor: string }

function desdobrar(texto: string): string[] {
  return texto.replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n')
}

export function desescaparTexto(t: string): string {
  return t.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')
}

function lerLinha(linha: string): { nome: string; prop: Prop } | null {
  const i = linha.indexOf(':')
  if (i < 0) return null
  const [nome, ...params] = linha.slice(0, i).split(';')
  const p: Record<string, string> = {}
  for (const x of params) { const [k, v] = x.split('='); if (k && v) p[k.toUpperCase()] = v }
  return { nome: nome.toUpperCase(), prop: { params: p, valor: linha.slice(i + 1) } }
}

/** 'YYYYMMDD' ou 'YYYYMMDDTHHMMSS[Z]' → data (AAAA-MM-DD) e hora (HH:MM) locais; hora null = dia inteiro. */
function lerData(p: Prop): { data: string; hora: string | null } | null {
  const m = p.valor.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/)
  if (!m) return null
  const [, y, mo, d, hh, mm, , z] = m
  if (hh == null) return { data: `${y}-${mo}-${d}`, hora: null }
  if (z) {
    const t = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mm) + BRASILIA)
    return { data: t.toISOString().slice(0, 10), hora: t.toISOString().slice(11, 16) }
  }
  return { data: `${y}-${mo}-${d}`, hora: `${hh}:${mm}` }
}

function lerRegra(rrule: string, inicio: string) {
  const r: Record<string, string> = {}
  for (const par of rrule.split(';')) { const [k, v] = par.split('='); if (k) r[k.toUpperCase()] = v ?? '' }
  const repete = FREQ[r.FREQ as keyof typeof FREQ] ?? null
  if (!repete) return { repete: null, repete_ate: null, simples: false }
  const diaSemana = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][new Date(`${inicio}T12:00:00Z`).getUTCDay()]
  const simples =
    (!r.INTERVAL || r.INTERVAL === '1') && !r.COUNT &&
    !r.BYMONTHDAY && !r.BYSETPOS && !r.BYMONTH && !r.BYYEARDAY && !r.BYWEEKNO &&
    (!r.BYDAY || (repete === 'SEMANAL' && r.BYDAY === diaSemana))
  if (!simples) return { repete: null, repete_ate: null, simples: false }
  const ate = r.UNTIL ? lerData({ params: {}, valor: r.UNTIL }) : null
  return { repete, repete_ate: ate?.data ?? null, simples: true }
}

export function lerIcs(texto: string): ResultadoIcs {
  const linhas = desdobrar(texto)
  const res: ResultadoIcs = { eventos: [], simplificados: 0, ignorados: 0 }
  let atual: Record<string, Prop> | null = null

  for (const linha of linhas) {
    const up = linha.trim().toUpperCase()
    if (up === 'BEGIN:VEVENT') { atual = {}; continue }
    if (up === 'END:VEVENT') {
      if (atual) converter(atual, res)
      atual = null
      continue
    }
    if (!atual) continue
    const l = lerLinha(linha)
    if (l && !(l.nome in atual)) atual[l.nome] = l.prop
  }
  return res
}

function converter(p: Record<string, Prop>, res: ResultadoIcs) {
  if (p['RECURRENCE-ID'] || p.STATUS?.valor.trim().toUpperCase() === 'CANCELLED') { res.ignorados++; return }
  const ini = p.DTSTART ? lerData(p.DTSTART) : null
  if (!ini) { res.ignorados++; return }
  const fim = p.DTEND ? lerData(p.DTEND) : null

  let data_fim: string | null = null
  let hora_fim: string | null = null
  if (!ini.hora) {
    // Dia inteiro: DTEND é exclusivo.
    if (fim && addDias(fim.data, -1) > ini.data) data_fim = addDias(fim.data, -1)
  } else if (fim?.hora) {
    if (fim.data === ini.data) hora_fim = fim.hora > ini.hora ? fim.hora : null
    else if (fim.hora === '00:00' && addDias(ini.data, 1) === fim.data) hora_fim = '23:59' // "até a meia-noite"
    else { data_fim = fim.data; hora_fim = fim.hora }
  }

  let repete: EventoImportado['repete'] = null
  let repete_ate: string | null = null
  if (p.RRULE) {
    const regra = lerRegra(p.RRULE.valor, ini.data)
    if (regra.simples) { repete = regra.repete; repete_ate = regra.repete_ate && regra.repete_ate >= ini.data ? regra.repete_ate : null }
    else res.simplificados++
  }

  const titulo = desescaparTexto(p.SUMMARY?.valor ?? '').trim().slice(0, 200) || '(sem título)'
  const local = desescaparTexto(p.LOCATION?.valor ?? '').trim().slice(0, 200) || null
  res.eventos.push({
    data: ini.data, data_fim, descricao: titulo,
    hora_inicio: ini.hora, hora_fim, local, repete, repete_ate,
  })
}
