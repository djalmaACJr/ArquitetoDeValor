// Chamadas de REDE às APIs dos marketplaces (a lógica pura fica em fontes.ts).
// Credenciais são secrets das Edge Functions (globais; nunca no banco, no bundle ou em log):
//   ML_CLIENT_ID, ML_CLIENT_SECRET                     app do Mercado Livre (client_credentials)
//   AMAZON_CREATORS_ID, AMAZON_CREATORS_SECRET         credenciais da Creators API (Associados)
//   AMAZON_CREATORS_TOKEN_URL (opcional)               padrão: api.amazon.com/auth/o2/token (região NA, inclui BR)
// Falha de uma fonte nunca derruba a pesquisa: vira um aviso e as outras fontes seguem.
import { hojeBR } from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import type { Criterios } from "./ofertas.ts";
import {
  AMAZON_MARKETPLACE, avisoFalha, lerBuscaAmazon, lerBuscaML, lerFreteML,
  montarBuscaAmazon, montarBuscaML, montarFreteML, type OfertaApi,
} from "./fontes.ts";

export interface ResultadoFonte { ofertas: OfertaApi[]; aviso: string | null }

const TEMPO_MS = 10_000;
const FRETES_ML = 5; // consulta de frete por CEP só para as ofertas mais baratas

const env = (nome: string): string => (Deno.env.get(nome) ?? "").trim();

export const mercadoLivreConfigurado = (): boolean => !!env("ML_CLIENT_ID") && !!env("ML_CLIENT_SECRET");
export const amazonConfigurada = (): boolean => !!env("AMAZON_CREATORS_ID") && !!env("AMAZON_CREATORS_SECRET");

async function buscar(url: string, init: RequestInit = {}): Promise<Response> {
  return await fetch(url, { ...init, signal: AbortSignal.timeout(TEMPO_MS) });
}

// Token em memória do isolate (vale ~1h na Amazon e 6h no Mercado Livre); renova 60s antes de vencer.
const cache = new Map<string, { token: string; ate: number }>();

async function comCache(chave: string, obter: () => Promise<{ token: string; expiraEm: number } | null>): Promise<string | null> {
  const c = cache.get(chave);
  if (c && c.ate > Date.now()) return c.token;
  const novo = await obter();
  if (!novo) return null;
  cache.set(chave, { token: novo.token, ate: Date.now() + Math.max(60, novo.expiraEm - 60) * 1000 });
  return novo.token;
}

function lerToken(j: unknown): { token: string; expiraEm: number } | null {
  const t = (j as { access_token?: unknown })?.access_token;
  const e = Number((j as { expires_in?: unknown })?.expires_in);
  return typeof t === "string" && t ? { token: t, expiraEm: Number.isFinite(e) && e > 0 ? e : 3000 } : null;
}

async function tokenML(): Promise<string | null> {
  return await comCache("ml", async () => {
    const r = await buscar("https://api.mercadolibre.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: env("ML_CLIENT_ID"), client_secret: env("ML_CLIENT_SECRET") }),
    });
    if (!r.ok) { logError("Compras: token Mercado Livre", new Error(`HTTP ${r.status}`)); return null; }
    return lerToken(await r.json().catch(() => null));
  });
}

async function tokenAmazon(): Promise<string | null> {
  return await comCache("amazon", async () => {
    const r = await buscar(env("AMAZON_CREATORS_TOKEN_URL") || "https://api.amazon.com/auth/o2/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "client_credentials", client_id: env("AMAZON_CREATORS_ID"),
        client_secret: env("AMAZON_CREATORS_SECRET"), scope: "creatorsapi::default",
      }),
    });
    if (!r.ok) { logError("Compras: token Amazon", new Error(`HTTP ${r.status}`)); return null; }
    return lerToken(await r.json().catch(() => null));
  });
}

export async function buscarMercadoLivre(c: Criterios, cep: string): Promise<ResultadoFonte> {
  const falha = (status?: number): ResultadoFonte => ({ ofertas: [], aviso: avisoFalha("Mercado Livre", status) });
  try {
    const token = await tokenML();
    if (!token) return falha();
    const cab = { Authorization: `Bearer ${token}`, Accept: "application/json" };
    const r = await buscar(montarBuscaML(c), { headers: cab });
    if (!r.ok) { logError("Compras: busca Mercado Livre", new Error(`HTTP ${r.status}`)); return falha(r.status); }
    const itens = lerBuscaML(await r.json().catch(() => null), c);

    // Frete e prazo reais para o CEP do usuário, só nas mais baratas.
    const hoje = hojeBR();
    const maisBaratas = [...itens].sort((a, b) => (a.oferta.preco ?? 0) - (b.oferta.preco ?? 0)).slice(0, FRETES_ML);
    await Promise.all(maisBaratas.map(async (it) => {
      try {
        const rf = await buscar(montarFreteML(it.id, cep), { headers: cab });
        if (!rf.ok) return;
        const f = lerFreteML(await rf.json().catch(() => null), hoje);
        if (f) { it.oferta.frete = f.frete; it.oferta.prazo_dias = f.prazo_dias; }
      } catch { /* sem frete: a oferta segue com o que já tem */ }
    }));
    return { ofertas: itens.map((i) => i.oferta), aviso: null };
  } catch (e) {
    logError("Compras: Mercado Livre", e);
    return falha();
  }
}

export async function buscarAmazon(c: Criterios, partnerTag: string): Promise<ResultadoFonte> {
  const falha = (status?: number): ResultadoFonte => ({ ofertas: [], aviso: avisoFalha("Amazon", status) });
  try {
    const token = await tokenAmazon();
    if (!token) return falha();
    const r = await buscar("https://creatorsapi.amazon/catalog/v1/searchItems", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "x-marketplace": AMAZON_MARKETPLACE },
      body: JSON.stringify(montarBuscaAmazon(c, partnerTag)),
    });
    if (!r.ok) { logError("Compras: busca Amazon", new Error(`HTTP ${r.status}`)); return falha(r.status); }
    return { ofertas: lerBuscaAmazon(await r.json().catch(() => null), c), aviso: null };
  } catch (e) {
    logError("Compras: Amazon", e);
    return falha();
  }
}
