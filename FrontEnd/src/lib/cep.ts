// Leitura das respostas de CEP (ViaCEP e BrasilAPI). Parte pura — a chamada de rede fica em cepRede.ts.

export interface EnderecoDoCep { logradouro: string; bairro: string; cidade: string; uf: string }

/** ViaCEP: { logradouro, bairro, localidade, uf } ou { erro: true } quando o CEP não existe. */
export function lerViaCep(j: unknown): EnderecoDoCep | null {
  const o = j as Record<string, unknown> | null
  if (!o || o.erro || typeof o.localidade !== 'string' || typeof o.uf !== 'string' || !o.localidade) return null
  return {
    logradouro: typeof o.logradouro === 'string' ? o.logradouro.trim() : '',
    bairro: typeof o.bairro === 'string' ? o.bairro.trim() : '',
    cidade: o.localidade.trim(), uf: o.uf.trim().toUpperCase(),
  }
}

/** BrasilAPI v2: { street, neighborhood, city, state }. */
export function lerBrasilApi(j: unknown): EnderecoDoCep | null {
  const o = j as Record<string, unknown> | null
  if (!o || typeof o.city !== 'string' || typeof o.state !== 'string' || !o.city) return null
  return {
    logradouro: typeof o.street === 'string' ? o.street.trim() : '',
    bairro: typeof o.neighborhood === 'string' ? o.neighborhood.trim() : '',
    cidade: o.city.trim(), uf: o.state.trim().toUpperCase(),
  }
}
