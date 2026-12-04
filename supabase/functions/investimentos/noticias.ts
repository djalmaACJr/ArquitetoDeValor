// /investimentos/noticias — notícias ligadas à carteira (ativos, setores e
// mercado), do RSS público do Google Notícias (grátis, sem chave). Nada é
// gravado: busca na hora e o front guarda em cache. Para fora vão só os termos
// de busca (ticker, nome, setor, índice) — nunca valores ou dados pessoais.
import { json, erro } from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import type { Db } from "./shared.ts";

export type GrupoNoticia = "ATIVO" | "SETOR" | "MERCADO";
export interface Tema { grupo: GrupoNoticia; rotulo: string; busca: string; ingles?: boolean }
export interface AtivoTema {
  ticker: string; nome: string; tipo_ativo: string; setor: string | null; fii_segmento: string | null;
}
export interface ItemRss { titulo: string; link: string; fonte: string; data: string }
export interface Noticia extends ItemRss { temas: { grupo: GrupoNoticia; rotulo: string }[] }

const MAX_TEMAS = 80; // teto de buscas por chamada
const DIAS = 30;

const SETORES: Record<string, string> = {
  "Finance": "setor financeiro bancos seguros", "Energy Minerals": "petróleo e gás",
  "Non-Energy Minerals": "mineração e siderurgia", "Utilities": "energia elétrica e saneamento",
  "Retail Trade": "varejo", "Health Technology": "setor de saúde", "Health Services": "serviços de saúde",
  "Consumer Non-Durables": "setor de consumo alimentos bebidas", "Consumer Durables": "setor de consumo duráveis",
  "Process Industries": "indústria química papel e celulose", "Producer Manufacturing": "bens industriais",
  "Transportation": "setor de transporte e logística", "Communications": "setor de telecomunicações",
  "Technology Services": "setor de tecnologia", "Electronic Technology": "semicondutores e tecnologia",
};

const MERCADO: Record<string, Tema> = {
  ACOES: { grupo: "MERCADO", rotulo: "Bolsa brasileira", busca: "Ibovespa" },
  FII: { grupo: "MERCADO", rotulo: "Fundos imobiliários", busca: "IFIX fundos imobiliários" },
  STOCKS: { grupo: "MERCADO", rotulo: "Bolsas dos EUA", busca: "bolsas de Nova York S&P 500" },
  REIT: { grupo: "MERCADO", rotulo: "REITs", busca: "REITs market", ingles: true },
  CRIPTOMOEDAS: { grupo: "MERCADO", rotulo: "Criptomoedas", busca: "bitcoin criptomoedas mercado" },
  RENDA_FIXA: { grupo: "MERCADO", rotulo: "Juros e inflação", busca: "Selic Copom IPCA" },
  TESOURO_DIRETO: { grupo: "MERCADO", rotulo: "Tesouro Direto", busca: "Tesouro Direto taxas" },
};

// Ativos primeiro, depois setores e mercado (o corte em MAX_TEMAS preserva essa ordem).
export function montarTemas(ativos: AtivoTema[]): Tema[] {
  const doAtivo: Tema[] = [], doSetor = new Map<string, Tema>(), doMercado = new Map<string, Tema>();
  for (const a of ativos) {
    const t = a.ticker.trim().toUpperCase();
    const base = { grupo: "ATIVO" as const, rotulo: t };
    if (a.tipo_ativo === "ACOES" || a.tipo_ativo === "FII" || a.tipo_ativo === "ETF") {
      doAtivo.push({ ...base, busca: `"${t}"` });
    } else if (a.tipo_ativo === "STOCKS" || a.tipo_ativo === "REIT" || a.tipo_ativo === "ETF_INTERNACIONAL") {
      doAtivo.push({ ...base, busca: `"${t}" stock`, ingles: true });
    } else if (a.tipo_ativo === "CRIPTOMOEDAS") {
      doAtivo.push({ ...base, busca: `"${a.nome || t}" criptomoeda` });
    } // renda fixa e Tesouro: não há notícia por título, só o tema de mercado

    const setor = a.setor ? SETORES[a.setor] : undefined;
    if (setor && a.tipo_ativo === "ACOES") doSetor.set(setor, { grupo: "SETOR", rotulo: setor, busca: setor });
    const seg = a.tipo_ativo === "FII" ? a.fii_segmento?.trim() : "";
    if (seg && !/outros|multi/i.test(seg)) {
      doSetor.set(seg, { grupo: "SETOR", rotulo: `FII ${seg}`, busca: `fundos imobiliários ${seg}` });
    }
    const m = MERCADO[a.tipo_ativo];
    if (m) doMercado.set(m.rotulo, m);
  }
  return [...doAtivo, ...doSetor.values(), ...doMercado.values()].slice(0, MAX_TEMAS);
}

const desescapar = (s: string) =>
  s.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&").trim();

// Lê só os primeiros `limite` itens (o feed tem ~100) para poupar CPU.
export function lerRss(xml: string, limite: number): ItemRss[] {
  const itens: ItemRss[] = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let bloco: RegExpExecArray | null;
  while (itens.length < limite && (bloco = re.exec(xml))) {
    const campo = (nome: string) =>
      desescapar(new RegExp(`<${nome}[^>]*>([\\s\\S]*?)</${nome}>`).exec(bloco![1])?.[1] ?? "");
    const fonte = campo("source"), link = campo("link"), data = new Date(campo("pubDate"));
    let titulo = campo("title");
    if (fonte && titulo.endsWith(` - ${fonte}`)) titulo = titulo.slice(0, -(fonte.length + 3));
    if (!titulo || !/^https?:\/\//.test(link) || isNaN(data.getTime())) continue;
    itens.push({ titulo, link, fonte, data: data.toISOString() });
  }
  return itens;
}

// Junta a mesma manchete achada por temas diferentes; mais recentes primeiro.
export function juntarNoticias(lotes: { tema: Tema; itens: ItemRss[] }[]): Noticia[] {
  const porTitulo = new Map<string, Noticia>();
  for (const { tema, itens } of lotes) {
    for (const i of itens) {
      const chave = i.titulo.toLowerCase().replace(/\W+/g, " ").trim();
      const n = porTitulo.get(chave) ?? { ...i, temas: [] };
      if (!n.temas.some((t) => t.rotulo === tema.rotulo)) n.temas.push({ grupo: tema.grupo, rotulo: tema.rotulo });
      porTitulo.set(chave, n);
    }
  }
  return [...porTitulo.values()].sort((a, b) => b.data.localeCompare(a.data));
}

export async function buscarTema(tema: Tema): Promise<ItemRss[] | null> {
  const idioma = tema.ingles ? "hl=en-US&gl=US&ceid=US:en" : "hl=pt-BR&gl=BR&ceid=BR:pt-419";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${tema.busca} when:${DIAS}d`)}&${idioma}`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { "User-Agent": "generic-client" } });
    if (!r.ok) { await r.body?.cancel(); return null; }
    return lerRss(await r.text(), tema.grupo === "ATIVO" ? 5 : 6);
  } catch {
    return null;
  }
}

export async function rotaNoticias(c: Db, m: string, userId: string): Promise<Response> {
  if (m !== "GET") return erro("Método não permitido", 405);
  const { data, error } = await c.from("inv_posicoes")
    .select("quantidade, inv_ativos(ticker, nome, tipo_ativo, setor, fii_segmento)")
    .eq("user_id", userId).gt("quantidade", 0);
  if (error) { logError("Notícias: posições", error); return erro("Erro ao ler a carteira", 500); }

  const porTicker = new Map<string, AtivoTema>();
  for (const p of data ?? []) {
    const a = p.inv_ativos as unknown as AtivoTema | null;
    if (a?.ticker) porTicker.set(a.ticker, a);
  }
  const temas = montarTemas([...porTicker.values()].sort((x, y) => x.ticker.localeCompare(y.ticker)));

  const lotes: { tema: Tema; itens: ItemRss[] }[] = [];
  let falhas = 0;
  for (let i = 0; i < temas.length; i += 8) {
    await Promise.all(temas.slice(i, i + 8).map(async (tema) => {
      const itens = await buscarTema(tema);
      if (itens) lotes.push({ tema, itens }); else falhas++;
    }));
  }
  if (temas.length > 0 && falhas === temas.length) return erro("Fonte de notícias indisponível no momento", 502);
  return json({ dados: { noticias: juntarNoticias(lotes), falhas, temas: temas.length } });
}
