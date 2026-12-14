// supabase/functions/investimentos/anuncioProvento.ts
//
// Extração (PURA — sem rede, sem Deno/Supabase, testável pelo Jest em
// tests/15_anuncio_provento.test.ts) de valor por ação, Data COM e data de
// pagamento a partir do TEXTO de um Fato Relevante / Aviso aos Acionistas /
// Comunicado ao Mercado da CVM (dataset IPE).
//
// Princípio: só devolve um campo quando tem certeza. Texto ambíguo (dois
// valores por ação diferentes — ex.: JCP + dividendo no mesmo documento —, ou
// tipo misto) devolve null naquele campo, e quem chama NÃO lança nada no extrato:
// o anúncio vira só um aviso informativo com o link do documento.

export interface ProventoExtraido {
  valorPorAcao:   number | null;
  dataCom:        string | null;          // ISO YYYY-MM-DD (data base / "última data com direito")
  dataPagamento:  string | null;          // ISO YYYY-MM-DD
  tipo:           "Dividendos" | "JSCP" | null; // nomes de inv_tipos_dividendo (mesmos de tipoNomePorLabelB3)
  extraordinario: boolean;
}

const MESES: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

// Texto de trabalho: sem acento, espaços colapsados. Mantém a caixa (regex usam /i).
export function normalizarTexto(s: string): string {
  return semAcento(s).replace(/\s+/g, " ").trim();
}

// Assunto do documento fala de remuneração ao acionista? (filtro barato antes
// de baixar o PDF). Bonificação em ações NÃO entra — não é provento em dinheiro.
export function assuntoEhProvento(assunto: string): boolean {
  return /remuneracao|dividendo|juros sobre (?:o )?capital|\bjcp\b|\bjscp\b|provento/i.test(normalizarTexto(assunto));
}

const NOMES_MESES = Object.keys(MESES).join("|");
// grupos 1-3: "7 de dezembro de 2026"  |  grupos 4-6: "07/12/2026"
const DATA_RE = `(?:(\\d{1,2})\\s+de\\s+(${NOMES_MESES})\\s+de\\s+(\\d{4})|(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4}))`;

function isoValido(a: number, m: number, d: number): string | null {
  if (a < 2020 || a > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null; // 31/02 etc.
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function dataDoMatch(m: RegExpMatchArray, off: number): string | null {
  if (m[off]) return isoValido(Number(m[off + 2]), MESES[m[off + 1].toLowerCase()], Number(m[off]));
  if (m[off + 3]) return isoValido(Number(m[off + 5]), Number(m[off + 4]), Number(m[off + 3]));
  return null;
}

function brNumero(s: string): number {
  return Number(s.replace(/\./g, "").replace(",", "."));
}

// Data (extenso ou dd/mm/aaaa) que vem logo depois do gatilho, na MESMA frase
// ([^.] não atravessa ponto final — também corta em "R$ 1.234,56", o que só
// deixa o extrator mais conservador).
function dataAposGatilho(texto: string, gatilho: string): string | null {
  const re = new RegExp(`(?:${gatilho})[^.]{0,140}?\\s*${DATA_RE}`, "i");
  const m = texto.match(re);
  return m ? dataDoMatch(m, 1) : null;
}

export function extrairProvento(textoBruto: string): ProventoExtraido {
  const t = normalizarTexto(textoBruto);

  // ── Valor por ação: só vale se TODAS as menções "R$ x por ação" coincidirem ──
  const valores = new Set<number>();
  for (const m of t.matchAll(/R\$\s*([\d.]+,\d+)\s*(?:\([^)]*\)\s*)?(?:brut[oa]s?\s+)?(?:por|\/)\s*acao/gi)) {
    const v = brNumero(m[1]);
    if (Number.isFinite(v) && v > 0) valores.add(Number(v.toFixed(8)));
  }
  const valorPorAcao = valores.size === 1 ? [...valores][0] : null;

  // ── Datas ──
  const dataCom = dataAposGatilho(t, "data[\\s-]*base|data[\\s-]*com\\b|data de corte|posicao acionaria");
  let dataPagamento = dataAposGatilho(
    t, "\\b(?:pag[oa]s?|pagamento)\\b(?:[^.]{0,140}?)\\b(?:no dia|em|ate|a partir d[eo]|na data d[eo]|dia)\\b",
  );
  // Pagamento igual/anterior à Data COM é incoerente (provavelmente pegou a
  // própria data base de uma frase como "pagamento aos acionistas em 07/12") → não confia.
  if (dataPagamento && dataCom && dataPagamento <= dataCom) dataPagamento = null;

  // ── Tipo: só quando for um só (JCP + dividendo no mesmo documento = ambíguo) ──
  const temJcp  = /juros sobre (?:o )?capital proprio|\bjcp\b|\bjscp\b/i.test(t);
  // "JCP imputados ao dividendo (mínimo) obrigatório" é cláusula de praxe, não um
  // dividendo anunciado (achado real: TOTVS e Mahle, 11/12/2026).
  const semImputacao = t.replace(/imputad[oa]s?[^.]{0,80}?dividendos?(?: minimos?)? obrigatorios?/gi, " ");
  const temDiv  = /dividendo/i.test(semImputacao);
  const tipo = temJcp && !temDiv ? "JSCP" : temDiv && !temJcp ? "Dividendos" : null;

  return { valorPorAcao, dataCom, dataPagamento, tipo, extraordinario: /extraordinari/i.test(t) };
}

// Há o suficiente pra lançar uma projeção no extrato sem chutar?
export function podeProvisionar(p: ProventoExtraido): p is ProventoExtraido & {
  valorPorAcao: number; dataPagamento: string; tipo: "Dividendos" | "JSCP";
} {
  return p.valorPorAcao != null && p.dataPagamento != null && p.tipo != null;
}
