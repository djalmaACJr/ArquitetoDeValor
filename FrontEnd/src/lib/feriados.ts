// Feriados nacionais do Brasil — calculados, sem banco nem rede.
// Os móveis (Carnaval, Sexta-feira Santa, Corpus Christi) saem da data da Páscoa.
// Estaduais e municipais não entram: variam por cidade.
import { addDias } from './agendaOcorrencias'

export interface Feriado {
  data: string                       // AAAA-MM-DD
  nome: string
  /** 'feriado' = nacional por lei; 'facultativo' = ponto facultativo ou data comemorativa; 'local' = cadastrado pelo usuário. */
  tipo: 'feriado' | 'facultativo' | 'local'
  municipio?: string | null
}

export interface FeriadoLocalDef {
  nome:      string
  mes:       number
  dia:       number
  ano:       number | null   // null = todo ano
  municipio: string | null
  ativo:     boolean
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function pascoa(ano: number): string {
  const a = ano % 19
  const b = Math.floor(ano / 100), c = ano % 100
  const d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

const FIXOS: [string, string][] = [
  ['01-01', 'Confraternização Universal'],
  ['04-21', 'Tiradentes'],
  ['05-01', 'Dia do Trabalho'],
  ['09-07', 'Independência do Brasil'],
  ['10-12', 'Nossa Senhora Aparecida'],
  ['11-02', 'Finados'],
  ['11-15', 'Proclamação da República'],
  ['11-20', 'Dia da Consciência Negra'], // nacional desde 2024 (Lei 14.759/2023)
  ['12-25', 'Natal'],
]

/** Feriados e pontos facultativos do ano, em ordem de data. */
export function feriadosDoAno(ano: number): Feriado[] {
  const p = pascoa(ano)
  const lista: Feriado[] = FIXOS
    .filter(([md]) => !(md === '11-20' && ano < 2024))
    .map(([md, nome]) => ({ data: `${ano}-${md}`, nome, tipo: 'feriado' as const }))
  lista.push(
    { data: addDias(p, -48), nome: 'Carnaval',                tipo: 'facultativo' },
    { data: addDias(p, -47), nome: 'Carnaval',                tipo: 'facultativo' },
    { data: addDias(p, -46), nome: 'Quarta-feira de Cinzas',  tipo: 'facultativo' },
    { data: addDias(p, -2),  nome: 'Sexta-feira Santa',       tipo: 'feriado' },
    { data: p,               nome: 'Páscoa',                  tipo: 'facultativo' },
    { data: addDias(p, 60),  nome: 'Corpus Christi',          tipo: 'facultativo' },
  )
  return lista.sort((a, b) => a.data.localeCompare(b.data))
}

/** Feriados locais ativos que caem no ano (29/02 só em ano bissexto). */
export function feriadosLocaisDoAno(locais: FeriadoLocalDef[], ano: number): Feriado[] {
  const lista: Feriado[] = []
  for (const l of locais) {
    if (!l.ativo || (l.ano != null && l.ano !== ano)) continue
    const d = new Date(Date.UTC(ano, l.mes - 1, l.dia))
    if (d.getUTCMonth() !== l.mes - 1) continue // dia que não existe naquele ano
    lista.push({ data: d.toISOString().slice(0, 10), nome: l.nome, tipo: 'local', municipio: l.municipio })
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data))
}
