// Rede e armazenamento local da previsão do tempo (a parte pura fica em previsaoTempo.ts).
import { lerPrevisao, type LocalTempo, type PrevisaoDia } from './previsaoTempo'

const URL_PREVISAO = 'https://api.open-meteo.com/v1/forecast'
const URL_BUSCA = 'https://geocoding-api.open-meteo.com/v1/search'

export async function buscarPrevisao(local: LocalTempo, signal?: AbortSignal): Promise<PrevisaoDia[]> {
  const q = new URLSearchParams({
    latitude: String(local.lat), longitude: String(local.lon),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'America/Sao_Paulo', forecast_days: '16',
  })
  const r = await fetch(`${URL_PREVISAO}?${q}`, { signal })
  if (!r.ok) throw new Error('Não foi possível obter a previsão do tempo.')
  return lerPrevisao(await r.json())
}

export async function buscarCidades(nome: string, signal?: AbortSignal): Promise<LocalTempo[]> {
  const q = new URLSearchParams({ name: nome.trim(), count: '6', language: 'pt' })
  const r = await fetch(`${URL_BUSCA}?${q}`, { signal })
  if (!r.ok) throw new Error('Não foi possível buscar a cidade.')
  const j = await r.json() as { results?: { name: string; admin1?: string; country_code?: string; latitude: number; longitude: number }[] }
  return (j.results ?? []).map(c => ({
    nome: [c.name, c.admin1, c.country_code && c.country_code !== 'BR' ? c.country_code : null].filter(Boolean).join(', '),
    lat: c.latitude, lon: c.longitude,
  }))
}

const CHAVE_LOCAL = 'arqvalor:agenda-tempo-local'
export function lerLocalTempo(): LocalTempo | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(CHAVE_LOCAL) ?? 'null') as LocalTempo | null
    return v && typeof v.nome === 'string' && Number.isFinite(v.lat) && Number.isFinite(v.lon) ? v : null
  } catch { return null }
}
export function salvarLocalTempo(l: LocalTempo | null) {
  if (l) window.localStorage.setItem(CHAVE_LOCAL, JSON.stringify(l)); else window.localStorage.removeItem(CHAVE_LOCAL)
}
