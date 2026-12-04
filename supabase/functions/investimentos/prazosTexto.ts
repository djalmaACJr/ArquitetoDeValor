// Extração (pura, sem IA) de prazos que exigem ação do cotista.
export type TipoPrazo = "CUSTO_MEDIO" | "PREFERENCIA";
export interface Prazo { tipo: TipoPrazo; prazo: string }

export const TEXTO_PRAZO: Record<TipoPrazo, { titulo: string; fazer: string; consequencia: string }> = {
  CUSTO_MEDIO: {
    titulo: "Informar seu preço médio",
    fazer: "Envie o custo médio das cotas à administradora, como o documento indica.",
    consequencia: "Sem isso ela usa outro valor e pode reter imposto a mais.",
  },
  PREFERENCIA: {
    titulo: "Decidir sobre o direito de preferência",
    fazer: "Exerça (na sua corretora) ou deixe passar, de acordo com o documento.",
    consequencia: "Depois do prazo o direito se perde.",
  },
};

const CUES: Record<TipoPrazo, RegExp> = {
  CUSTO_MEDIO: /(custo medio|preco medio|custo de aquisicao)/g,
  PREFERENCIA: /direito de preferencia/g,
};
const VERBO = /\b(inform|envi|encaminh|manifest|exerc|declar|preenc|subscrev)/;
const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DATA = `(\\d{1,2}(?:/\\d{1,2}(?:/\\d{4})?| de (?:${MESES.join("|")})(?: de \\d{4})?))`;
// a data que encerra um prazo: "até [o dia] X" ou o fim de um intervalo "X a Y" / "entre X e Y"
const FIM = [
  new RegExp(`\\bate (?:o )?(?:dia )?${DATA}`, "g"),
  new RegExp(`\\d{1,2}(?:/\\d{1,2}(?:/\\d{4})?| de [a-z]+(?: de \\d{4})?)? (?:a|e) (?:o )?(?:dia )?${DATA}`, "g"),
];

function paraISO(data: string, referencia: string): string | null {
  const num = data.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
  const ext = data.match(/^(\d{1,2}) de ([a-z]+)(?: de (\d{4}))?$/);
  const dia = Number((num ?? ext)?.[1]);
  const mes = num ? Number(num[2]) : MESES.indexOf(ext?.[2] ?? "") + 1;
  let ano = Number((num ?? ext)?.[3] ?? referencia.slice(0, 4));
  if (!(dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12)) return null;
  // sem ano e muito antes do documento: é do ano seguinte
  if (!(num ?? ext)?.[3] && mes < Number(referencia.slice(5, 7)) - 6) ano += 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

const achatar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");

// Um prazo por tipo: a data de encerramento mais repetida perto do assunto
// (empate: a mais tardia). `referencia` = data do documento (AAAA-MM-DD).
export function extrairPrazos(texto: string | null | undefined, referencia: string): Prazo[] {
  const t = achatar(texto ?? "");
  const saida: Prazo[] = [];
  for (const tipo of Object.keys(CUES) as TipoPrazo[]) {
    const votos = new Map<string, Set<number>>();
    for (const cue of t.matchAll(CUES[tipo])) {
      const ini = Math.max(cue.index - 220, 0);
      const janela = t.slice(ini, cue.index + 220);
      if (!VERBO.test(janela)) continue;
      for (const re of FIM) {
        for (const m of janela.matchAll(re)) {
          const iso = paraISO(m[1], referencia);
          if (!iso || iso < referencia.slice(0, 8) + "01") continue;
          if (!votos.has(iso)) votos.set(iso, new Set());
          votos.get(iso)!.add(ini + m.index + m[0].length); // mesma menção conta uma vez
        }
      }
    }
    const melhor = [...votos].sort((a, b) => b[1].size - a[1].size || b[0].localeCompare(a[0]))[0];
    if (melhor) saida.push({ tipo, prazo: melhor[0] });
  }
  return saida;
}

// Para o texto completo do documento: só frases que não deixam dúvida (o
// classificador do resumo curto daria falso positivo aqui).
export function alertaDoTexto(texto: string): "LIQUIDACAO" | "INCORPORACAO" | null {
  const t = achatar(texto);
  // cláusula hipotética ("em caso de liquidação do fundo") não conta
  const afirma = (re: RegExp) => [...t.matchAll(re)].some((m) =>
    !/(em caso|no caso|na hipotese|caso (ocorra|haja|venha)|eventual|possivel|se houver|quando da)[^.;]{0,60}$/.test(t.slice(Math.max(m.index - 90, 0), m.index)));
  if (afirma(/o fundo sera liquidado|liquidacao do fundo|dissolucao do fundo/g)) return "LIQUIDACAO";
  if (afirma(/incorporacao do fundo/g)) return "INCORPORACAO";
  return null;
}
