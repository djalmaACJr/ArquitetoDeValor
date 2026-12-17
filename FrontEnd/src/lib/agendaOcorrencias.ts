// Agenda: expansão de eventos de vários dias e de séries que se repetem.
// Funções puras sobre datas 'AAAA-MM-DD' (aritmética em UTC: sem surpresa de horário de verão).
export type Repete = 'DIARIA' | 'SEMANAL' | 'MENSAL' | 'ANUAL'

export interface SerieAgenda {
  data:        string
  data_fim?:   string | null
  repete?:     Repete | null
  repete_ate?: string | null
}

const MS_DIA = 86_400_000
const utc = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) }
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export const addDias  = (s: string, n: number) => fmt(utc(s) + n * MS_DIA)
export const diffDias = (a: string, b: string) => Math.round((utc(b) - utc(a)) / MS_DIA)

function diasNoMes(ano: number, mes0: number) { return new Date(Date.UTC(ano, mes0 + 1, 0)).getUTCDate() }

/** Início da k-ésima ocorrência (k = 0 é a data original). Dia que não existe no mês cai no último dia. */
export function inicioDaOcorrencia(data: string, repete: Repete, k: number): string {
  if (repete === 'DIARIA')  return addDias(data, k)
  if (repete === 'SEMANAL') return addDias(data, 7 * k)
  const [y, m, d] = data.split('-').map(Number)
  const total = repete === 'MENSAL' ? (m - 1) + k : (m - 1)
  const ano = repete === 'MENSAL' ? y + Math.floor(total / 12) : y + k
  const mes = repete === 'MENSAL' ? total % 12 : m - 1
  return fmt(Date.UTC(ano, mes, Math.min(d, diasNoMes(ano, mes))))
}

/** Datas de início das ocorrências cujo intervalo [início, início+duração] toca [ini, fim]. */
export function ocorrenciasNaJanela(serie: SerieAgenda, ini: string, fim: string): string[] {
  const dur = serie.data_fim ? Math.max(0, diffDias(serie.data, serie.data_fim)) : 0
  const toca = (inicio: string) => inicio <= fim && addDias(inicio, dur) >= ini
  if (!serie.repete) return toca(serie.data) ? [serie.data] : []

  const res: string[] = []
  let k = 0
  // Diária/semanal: pula direto para perto da janela (séries antigas não custam um laço enorme).
  const passo = serie.repete === 'DIARIA' ? 1 : serie.repete === 'SEMANAL' ? 7 : 0
  if (passo) k = Math.max(0, Math.floor((diffDias(serie.data, ini) - dur) / passo))
  for (let guarda = 0; guarda < 5000; guarda++, k++) {
    const inicio = inicioDaOcorrencia(serie.data, serie.repete, k)
    if (inicio > fim) break
    if (serie.repete_ate && inicio > serie.repete_ate) break
    if (toca(inicio)) res.push(inicio)
  }
  return res
}

/** Move a série inteira `delta` dias (arrastar uma ocorrência). */
export function deslocarSerie(serie: SerieAgenda, delta: number) {
  return {
    data:       addDias(serie.data, delta),
    data_fim:   serie.data_fim   ? addDias(serie.data_fim, delta)   : null,
    repete_ate: serie.repete_ate ? addDias(serie.repete_ate, delta) : null,
  }
}

/** Minutos desde 00:00 arredondados ao múltiplo de `passo`, dentro de [0, 1440]. */
export function ajustarMinutos(min: number, passo = 15) {
  return Math.min(1440, Math.max(0, Math.round(min / passo) * passo))
}
