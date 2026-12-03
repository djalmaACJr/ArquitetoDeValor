// Dividendo médio anual para o Preço Teto (Bazin): soma dos proventos dos
// últimos 5 anos FECHADOS ÷ nº de anos. Fonte: Yahoo (por ação/unit, já
// ajustado por desdobramentos).
import { logError } from "../_shared/logger.ts";

export interface EventoDividendo { date: number; amount: number } // date em segundos
export interface DpaMedio { dpa: number; anos: number }

export const BAZIN_ANOS = 5;

// Empresa listada há menos de 5 anos: divide só pelos anos fechados completos
// de negociação. null = nenhum ano fechado.
export function dividendoMedioAnual(
  eventos: EventoDividendo[], anoAtual: number, primeiroPregao?: number | null,
): DpaMedio | null {
  let inicio = anoAtual - BAZIN_ANOS;
  if (primeiroPregao) inicio = Math.max(inicio, new Date(primeiroPregao * 1000).getUTCFullYear() + 1);
  const anos = anoAtual - inicio;
  if (anos < 1) return null;
  let soma = 0;
  for (const e of eventos) {
    const ano = new Date(e.date * 1000).getUTCFullYear();
    if (ano >= inicio && ano < anoAtual && e.amount > 0) soma += e.amount;
  }
  return { dpa: soma / anos, anos };
}

// Best-effort: falha de rede/fonte → null (o valor já gravado é mantido).
export async function buscarDpaMedio(ticker: string): Promise<DpaMedio | null> {
  try {
    const symbol = encodeURIComponent(`${ticker.trim().toUpperCase()}.SA`);
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=10y&interval=1mo&events=div`,
      { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) return null;
    const r = (await res.json())?.chart?.result?.[0];
    if (!r) return null;
    const eventos = Object.values(r.events?.dividends ?? {}) as EventoDividendo[];
    return dividendoMedioAnual(eventos, new Date().getUTCFullYear(), r.meta?.firstTradeDate);
  } catch (e) {
    logError(`Yahoo dividendos ${ticker}`, e);
    return null;
  }
}
