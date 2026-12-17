// Previsão do tempo da Agenda (Open-Meteo: gratuita, sem chave, aceita chamada do navegador).
// Só sai daqui a latitude/longitude da cidade escolhida — nenhum dado do usuário.

export interface LocalTempo { nome: string; lat: number; lon: number }

export interface PrevisaoDia {
  data: string        // YYYY-MM-DD
  codigo: number      // WMO weather code
  max: number
  min: number
  chuva: number | null // probabilidade máxima de chuva (%)
}

/** Códigos WMO → emoji + descrição curta. */
export function descreverTempo(codigo: number): { icone: string; texto: string } {
  if (codigo === 0) return { icone: '☀️', texto: 'Céu limpo' }
  if (codigo === 1) return { icone: '🌤️', texto: 'Poucas nuvens' }
  if (codigo === 2) return { icone: '⛅', texto: 'Parcialmente nublado' }
  if (codigo === 3) return { icone: '☁️', texto: 'Nublado' }
  if (codigo === 45 || codigo === 48) return { icone: '🌫️', texto: 'Neblina' }
  if (codigo >= 51 && codigo <= 57) return { icone: '🌦️', texto: 'Garoa' }
  if (codigo >= 61 && codigo <= 67) return { icone: '🌧️', texto: 'Chuva' }
  if (codigo >= 71 && codigo <= 77) return { icone: '❄️', texto: 'Neve' }
  if (codigo >= 80 && codigo <= 82) return { icone: '🌧️', texto: 'Pancadas de chuva' }
  if (codigo === 85 || codigo === 86) return { icone: '❄️', texto: 'Pancadas de neve' }
  if (codigo >= 95) return { icone: '⛈️', texto: 'Tempestade' }
  return { icone: '🌡️', texto: 'Tempo variável' }
}

/** Título curto usado no chip da Agenda: "⛅ 28°/19° · chuva 60%". */
export function tituloPrevisao(p: PrevisaoDia): string {
  const chuva = p.chuva != null && p.chuva >= 30 ? ` · chuva ${Math.round(p.chuva)}%` : ''
  return `${descreverTempo(p.codigo).icone} ${Math.round(p.max)}°/${Math.round(p.min)}°${chuva}`
}

/** Converte a resposta `daily` da Open-Meteo em dias (descarta dias incompletos). */
export function lerPrevisao(json: unknown): PrevisaoDia[] {
  const d = (json as { daily?: Record<string, unknown[]> } | null)?.daily
  if (!d || !Array.isArray(d.time)) return []
  const out: PrevisaoDia[] = []
  d.time.forEach((t, i) => {
    const num = (v: unknown) => (v == null || v === '' ? NaN : Number(v)) // null não pode virar 0
    const max = num(d.temperature_2m_max?.[i])
    const min = num(d.temperature_2m_min?.[i])
    const codigo = num(d.weather_code?.[i])
    if (typeof t !== 'string' || !Number.isFinite(max) || !Number.isFinite(min) || !Number.isFinite(codigo)) return
    const ch = d.precipitation_probability_max?.[i]
    out.push({ data: t, codigo, max, min, chuva: ch == null || !Number.isFinite(Number(ch)) ? null : Number(ch) })
  })
  return out
}

// ── Imagem de fundo do dia ───────────────────────────────────────────────────
// SVG embutido (sem arquivos), com a opacidade já dentro do desenho para servir de marca-d'água
// tanto no tema claro quanto no escuro.
const NUVEM = (fill: string, dx = 0, dy = 0) =>
  `<g transform="translate(${dx} ${dy})" fill="${fill}"><circle cx="38" cy="58" r="20"/><circle cx="62" cy="46" r="26"/><circle cx="86" cy="58" r="18"/><rect x="22" y="56" width="80" height="22" rx="11"/></g>`
const SOL = (cx: number, cy: number, r: number) => {
  const raios = Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4
    return `<line x1="${cx + Math.cos(a) * (r + 7)}" y1="${cy + Math.sin(a) * (r + 7)}" x2="${cx + Math.cos(a) * (r + 17)}" y2="${cy + Math.sin(a) * (r + 17)}"/>`
  }).join('')
  return `<g fill="#f5b942"><circle cx="${cx}" cy="${cy}" r="${r}"/></g><g stroke="#f5b942" stroke-width="5" stroke-linecap="round">${raios}</g>`
}
const GOTAS = (n: number) => Array.from({ length: n }, (_, k) =>
  `<line x1="${34 + k * 18}" y1="88" x2="${28 + k * 18}" y2="106" stroke="#4fa3d9" stroke-width="5" stroke-linecap="round"/>`).join('')

export function desenhoTempo(codigo: number): string {
  if (codigo === 0) return SOL(60, 60, 24)
  if (codigo === 1 || codigo === 2) return SOL(80, 40, 18) + NUVEM('#9fb3c8', -6, 14)
  if (codigo === 3) return NUVEM('#9fb3c8', 0, 8)
  if (codigo === 45 || codigo === 48) return NUVEM('#9fb3c8', 0, 0) + '<g stroke="#9fb3c8" stroke-width="5" stroke-linecap="round"><line x1="20" y1="92" x2="100" y2="92"/><line x1="30" y1="104" x2="90" y2="104"/></g>'
  if (codigo >= 71 && codigo <= 77 || codigo === 85 || codigo === 86)
    return NUVEM('#b9c7d6') + [38, 60, 82].map(x => `<circle cx="${x}" cy="98" r="4" fill="#d8e4f0"/>`).join('')
  if (codigo >= 95) return NUVEM('#7f8da0') + '<polygon points="62,76 50,100 62,100 56,118 78,90 65,90 72,76" fill="#f5b942"/>'
  if (codigo >= 51) return NUVEM('#9fb3c8') + GOTAS(codigo >= 61 ? 4 : 3) // garoa, chuva e pancadas
  return NUVEM('#9fb3c8')
}

/** CSS `background-image` (data URI) para a célula do dia; `opacidade` mantém o desenho discreto. */
export function fundoTempo(codigo: number, opacidade = 0.3): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" opacity="${opacidade}">${desenhoTempo(codigo)}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
