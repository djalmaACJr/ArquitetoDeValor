// Fontes ESTRUTURADAS de ofertas do assistente de compras (APIs oficiais dos marketplaces).
// Parte PURA — montar o pedido e ler a resposta, sem rede (testada em fontes.test.ts).
// A chamada de rede fica em fontesRede.ts. Toda resposta externa é dado não confiável:
// só entra oferta com título, URL https do domínio da própria loja e preço válido.
import { detectarMarketplace, lerNumero, textoMarca, urlImagemValida, type Criterios, type Oferta } from "./ofertas.ts";

/** Oferta vinda de API: pode trazer o link de afiliado já pronto (Amazon) que não pode ser alterado. */
export interface OfertaApi extends Oferta {
  url_afiliado_pronta?: string | null;
}

const MAX_POR_FONTE = 10;

function textoCurto(v: unknown, max: number): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

function urlHttpsDe(url: unknown, marketplace: string): string | null {
  if (typeof url !== "string" || url.length > 2000) return null;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return detectarMarketplace(u.toString()) === marketplace ? u.toString() : null;
  } catch { return null; }
}

/** Foto só dos CDNs das próprias lojas (a resposta externa não é confiável); http vira https. */
function imagemDe(url: unknown, dominios: string[]): string | null {
  const v = urlImagemValida(typeof url === "string" ? url.trim().replace(/^http:\/\//i, "https://") : url);
  if (!v) return null;
  const host = new URL(v).hostname.toLowerCase();
  return dominios.some((d) => host === d || host.endsWith("." + d)) ? v : null;
}

// ── Mercado Livre ──────────────────────────────────────────────

/** Endereço da busca do Mercado Livre (Brasil). O filtro fino de preço/condição é refeito ao ler. */
export function montarBuscaML(c: Criterios, limite = MAX_POR_FONTE): string {
  const p = new URLSearchParams({ q: c.produto, limit: String(limite) });
  if (c.preco_min != null || c.preco_max != null) {
    p.set("price", `${c.preco_min != null ? Math.floor(c.preco_min) : "*"}-${c.preco_max != null ? Math.ceil(c.preco_max) : "*"}`);
  }
  return `https://api.mercadolibre.com/sites/MLB/search?${p.toString()}`;
}

/** Valor de um atributo do anúncio (ex.: BRAND, MODEL), se o ML informar. */
function atributoML(r: Record<string, unknown>, id: string): string | null {
  const attrs = r.attributes;
  if (!Array.isArray(attrs)) return null;
  const a = (attrs as Record<string, unknown>[]).find((x) => x?.id === id);
  return textoMarca(a?.value_name);
}

export interface ItemML { id: string; oferta: OfertaApi }

/** Lê `results[]` da busca. Condição "new"/"used" respeita o pedido do usuário. */
export function lerBuscaML(json: unknown, c: Criterios): ItemML[] {
  const lista = (json as { results?: unknown })?.results;
  if (!Array.isArray(lista)) return [];
  const itens: ItemML[] = [];
  const vistos = new Set<string>();
  for (const r of lista as Record<string, unknown>[]) {
    if (!r || typeof r !== "object") continue;
    const id = typeof r.id === "string" && /^[A-Z]{3}\d{5,}$/.test(r.id) ? r.id : null;
    const url = urlHttpsDe(r.permalink, "mercadolivre");
    const titulo = textoCurto(r.title, 300);
    const preco = lerNumero(r.price);
    if (!id || !url || !titulo || preco == null || preco <= 0 || vistos.has(id)) continue;
    const condicao = r.condition;
    if (c.condicao === "NOVO" && condicao !== "new") continue;
    if (c.condicao === "USADO" && condicao !== "used") continue;
    vistos.add(id);
    const gratis = (r.shipping as { free_shipping?: unknown } | undefined)?.free_shipping === true;
    const vendedor = textoCurto((r.seller as { nickname?: unknown } | undefined)?.nickname, 80);
    itens.push({
      id,
      oferta: {
        titulo, url, loja: "Mercado Livre", preco,
        frete: gratis ? 0 : null, prazo_dias: null,
        imagem_url: imagemDe(r.thumbnail, ["mlstatic.com"]),
        marca: atributoML(r, "BRAND"), modelo: atributoML(r, "MODEL"),
        observacao: [condicao === "used" ? "Usado" : null, vendedor ? `Vendedor: ${vendedor}` : null].filter(Boolean).join(" · ") || null,
      },
    });
    if (itens.length >= MAX_POR_FONTE) break;
  }
  return itens;
}

export function montarFreteML(id: string, cep: string): string {
  return `https://api.mercadolibre.com/items/${encodeURIComponent(id)}/shipping_options?zip_code=${encodeURIComponent(cep)}`;
}

const MS_DIA = 86_400_000;

/** Dias entre `hoje` (AAAA-MM-DD, fuso BR) e uma data ISO; null se inválida ou no passado. */
export function diasAte(dataIso: unknown, hoje: string): number | null {
  if (typeof dataIso !== "string") return null;
  const alvo = Date.parse(dataIso.slice(0, 10) + "T00:00:00Z");
  const base = Date.parse(hoje + "T00:00:00Z");
  if (!Number.isFinite(alvo) || !Number.isFinite(base)) return null;
  const d = Math.round((alvo - base) / MS_DIA);
  return d >= 0 && d <= 365 ? d : null;
}

/** Entre as opções de envio, a de menor custo (desempate: menor prazo). */
export function lerFreteML(json: unknown, hoje: string): { frete: number; prazo_dias: number | null } | null {
  const opcoes = (json as { options?: unknown })?.options;
  if (!Array.isArray(opcoes)) return null;
  let melhor: { frete: number; prazo_dias: number | null } | null = null;
  for (const o of opcoes as Record<string, unknown>[]) {
    const frete = lerNumero(o?.cost);
    if (frete == null) continue;
    const prazo = diasAte((o.estimated_delivery_time as { date?: unknown } | undefined)?.date
      ?? (o.estimated_delivery_final as { date?: unknown } | undefined)?.date, hoje);
    if (!melhor || frete < melhor.frete || (frete === melhor.frete && (prazo ?? 999) < (melhor.prazo_dias ?? 999))) {
      melhor = { frete, prazo_dias: prazo };
    }
  }
  return melhor;
}

// ── Amazon (Creators API) ──────────────────────────────────────

export const AMAZON_MARKETPLACE = "www.amazon.com.br";

/** Corpo do SearchItems. A faixa de preço é filtrada ao ler (a unidade monetária da API não é garantida). */
export function montarBuscaAmazon(c: Criterios, partnerTag: string): Record<string, unknown> {
  return {
    partnerTag,
    marketplace: AMAZON_MARKETPLACE,
    keywords: c.produto,
    itemCount: MAX_POR_FONTE,
    condition: c.condicao === "NOVO" ? "New" : "Any",
    resources: ["itemInfo.title", "offersV2.listings.price", "offersV2.listings.condition", "images.primary.medium", "itemInfo.byLineInfo"],
  };
}

/** Lê `searchResult.items[]`. O detailPageURL (com a tag) vai como link de afiliado pronto e intocado. */
export function lerBuscaAmazon(json: unknown, c: Criterios): OfertaApi[] {
  const itens = (json as { searchResult?: { items?: unknown } })?.searchResult?.items;
  if (!Array.isArray(itens)) return [];
  const ofertas: OfertaApi[] = [];
  const vistos = new Set<string>();
  for (const it of itens as Record<string, unknown>[]) {
    if (!it || typeof it !== "object") continue;
    const asin = typeof it.asin === "string" && /^[A-Z0-9]{10}$/.test(it.asin) ? it.asin : null;
    const titulo = textoCurto((it.itemInfo as { title?: { displayValue?: unknown } } | undefined)?.title?.displayValue, 300);
    const listings = (it.offersV2 as { listings?: unknown } | undefined)?.listings;
    if (!asin || !titulo || !Array.isArray(listings) || vistos.has(asin)) continue;
    const lista = listings as Record<string, unknown>[];
    const l = lista.find((x) => x?.isBuyBoxWinner === true) ?? lista[0];
    const preco = lerNumero((l?.price as { money?: { amount?: unknown } } | undefined)?.money?.amount);
    if (preco == null || preco <= 0) continue;
    const condicao = (l?.condition as { value?: unknown } | undefined)?.value;
    if (c.condicao === "NOVO" && condicao !== undefined && condicao !== "New") continue;
    if (c.condicao === "USADO") continue; // a Amazon só consulta item novo
    const detalhe = urlHttpsDe(it.detailPageURL, "amazon");
    vistos.add(asin);
    ofertas.push({
      titulo,
      url: `https://${AMAZON_MARKETPLACE}/dp/${asin}`,
      url_afiliado_pronta: detalhe,
      loja: "Amazon", preco, frete: null, prazo_dias: null,
      observacao: "Frete e prazo: confira na Amazon para o seu CEP",
      marca: textoMarca((it.itemInfo as { byLineInfo?: { brand?: { displayValue?: unknown } } } | undefined)?.byLineInfo?.brand?.displayValue),
      imagem_url: imagemDe((it.images as { primary?: { medium?: { url?: unknown } } } | undefined)?.primary?.medium?.url, ["media-amazon.com", "ssl-images-amazon.com"]),
    });
    if (ofertas.length >= MAX_POR_FONTE) break;
  }
  return ofertas;
}

/** Mensagem curta e sem dado sensível para uma consulta que falhou. */
export function avisoFalha(loja: string, status?: number): string {
  return `${loja}: não foi possível consultar agora${status ? ` (erro ${status})` : ""}.`;
}
