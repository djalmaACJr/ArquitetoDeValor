// Calendário de dias úteis do Brasil (feriados nacionais + os que a B3 não opera) — lib pura.
// Feriados estaduais/municipais não entram.

// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher).
function pascoa(ano: number): Date {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(ano, mes - 1, dia)
}

export const chaveData = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const cache = new Map<number, Map<string, string>>()

// chave 'YYYY-MM-DD' → nome do feriado.
export function feriadosDoAno(ano: number): Map<string, string> {
  const hit = cache.get(ano)
  if (hit) return hit
  const m = new Map<string, string>()
  const fixo = (mes: number, dia: number, nome: string) => m.set(chaveData(new Date(ano, mes - 1, dia)), nome)
  fixo(1, 1, 'Confraternização Universal'); fixo(4, 21, 'Tiradentes'); fixo(5, 1, 'Dia do Trabalho')
  fixo(9, 7, 'Independência'); fixo(10, 12, 'N. Sra. Aparecida'); fixo(11, 2, 'Finados')
  fixo(11, 15, 'Proclamação da República'); fixo(12, 25, 'Natal')
  if (ano >= 2024) fixo(11, 20, 'Consciência Negra')
  const p = pascoa(ano)
  const movel = (dias: number, nome: string) => m.set(chaveData(new Date(p.getFullYear(), p.getMonth(), p.getDate() + dias)), nome)
  movel(-48, 'Carnaval'); movel(-47, 'Carnaval'); movel(-2, 'Sexta-feira Santa'); movel(60, 'Corpus Christi')
  cache.set(ano, m)
  return m
}

export function nomeFeriado(d: Date): string | undefined {
  return feriadosDoAno(d.getFullYear()).get(chaveData(d))
}

export function ehDiaUtil(d: Date): boolean {
  const dow = d.getDay()
  return dow >= 1 && dow <= 5 && !nomeFeriado(d)
}
