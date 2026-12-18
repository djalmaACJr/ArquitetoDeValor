// Busca de endereço pelo CEP. APIs gratuitas, sem chave, com CORS: ViaCEP e, se ela estiver fora do ar,
// BrasilAPI. Só o CEP sai do navegador. Devolve null quando o CEP não existe; lança erro se nenhuma responde.
import { lerViaCep, lerBrasilApi, type EnderecoDoCep } from './cep'

export async function buscarCep(cep: string, signal?: AbortSignal): Promise<EnderecoDoCep | null> {
  const digitos = cep.replace(/\D/g, '')
  if (digitos.length !== 8) return null
  try {
    const r = await fetch(`https://viacep.com.br/ws/${digitos}/json/`, { signal })
    if (r.ok) return lerViaCep(await r.json()) // { erro: true } → null (CEP inexistente)
    if (r.status === 400) return null          // CEP malformado
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
  }
  const r2 = await fetch(`https://brasilapi.com.br/api/cep/v2/${digitos}`, { signal })
  if (r2.status === 404 || r2.status === 400) return null
  if (!r2.ok) throw new Error('Não foi possível buscar o CEP agora.')
  return lerBrasilApi(await r2.json())
}
