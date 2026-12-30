// Frequência de uma série de recorrência a partir das datas das parcelas.
// Usa o intervalo mais comum entre parcelas vizinhas (uma parcela movida ou
// excluída não muda o resultado). Mês e ano são testados antes de semana:
// fev→mar tem 28 dias e continua sendo mensal.
export function detectarFrequencia(
  parcelas: { nr_parcela: number; data: string }[],
): { frequencia: string; intervalo: number } | null {
  const ordem = [...parcelas].sort((a, b) => a.nr_parcela - b.nr_parcela);
  const gaps: number[] = [];
  for (let i = 1; i < ordem.length; i++) {
    if (ordem[i].nr_parcela - ordem[i - 1].nr_parcela !== 1) continue;
    gaps.push(Math.round((Date.parse(ordem[i].data) - Date.parse(ordem[i - 1].data)) / 86_400_000));
  }
  if (gaps.length === 0) return null;

  // Intervalo idêntico e múltiplo de 7 (a cada 4 ou 13 semanas): nenhuma série
  // mensal repete o mesmo número assim.
  if (gaps.length > 1 && gaps[0] > 0 && gaps[0] % 7 === 0 && gaps.every((g) => g === gaps[0]))
    return { frequencia: "SEMANAL", intervalo: gaps[0] / 7 };

  const vezes = (g: number) => gaps.filter((x) => x === g).length;
  const dias = gaps.reduce((melhor, g) => (vezes(g) > vezes(melhor) ? g : melhor), gaps[0]);

  if (dias === 1)                 return { frequencia: "DIARIA",  intervalo: 1 };
  if (dias >= 28 && dias <= 31)   return { frequencia: "MENSAL",  intervalo: 1 };
  if (dias >= 59 && dias <= 62)   return { frequencia: "MENSAL",  intervalo: 2 };
  if (dias >= 89 && dias <= 93)   return { frequencia: "MENSAL",  intervalo: 3 };
  if (dias >= 181 && dias <= 184) return { frequencia: "MENSAL",  intervalo: 6 };
  if (dias >= 365 && dias <= 366) return { frequencia: "ANUAL",   intervalo: 1 };
  if (dias > 0 && dias % 7 === 0) return { frequencia: "SEMANAL", intervalo: dias / 7 };
  return { frequencia: "MENSAL", intervalo: 1 };
}

const ultimoDia = (ano: number, mes: number) => new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();

// Data da parcela a `offset` períodos da base. Em MENSAL/ANUAL, quando o mês
// não tem o dia, usa o último dia do mês (31/01 → 28/02 → 31/03).
// `dia` é o dia pretendido da série, quando a base já é uma parcela encurtada
// (ver diaAncora); por padrão, o dia da própria base.
export function calcularDataParcela(base: string, frequencia: string, offset: number, dia?: number): string {
  const d = new Date(base + "T12:00:00Z");
  if (frequencia === "DIARIA" || frequencia === "SEMANAL") {
    d.setUTCDate(d.getUTCDate() + offset * (frequencia === "SEMANAL" ? 7 : 1));
  } else if ((frequencia === "MENSAL" || frequencia === "ANUAL") && offset !== 0) {
    const alvo = dia ?? d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + offset * (frequencia === "ANUAL" ? 12 : 1));
    d.setUTCDate(Math.min(alvo, ultimoDia(d.getUTCFullYear(), d.getUTCMonth())));
  }
  return d.toISOString().split("T")[0];
}

// Dia pretendido de uma série mensal/anual, para continuar a contar a partir de
// `base` sem perder o dia original: numa série do dia 31, a base 28/02 devolve
// 31. Só há dúvida quando a base cai no último dia do mês; aí vale o dia da
// parcela mais próxima num mês mais longo (de 31 dias, se houver) — a mais
// próxima, e não a maioria, porque o dia pode ter mudado no meio da série.
export function diaAncora(base: string, serie: { nr_parcela: number; data: string }[]): number {
  const partes = (data: string) => {
    const [ano, mes, dia] = data.split("-").map(Number);
    return { dia, ultimo: ultimoDia(ano, mes - 1) };
  };
  const { dia, ultimo } = partes(base);
  if (dia !== ultimo) return dia;
  const freq = detectarFrequencia(serie)?.frequencia;
  if (freq !== "MENSAL" && freq !== "ANUAL") return dia;

  const distancia = (data: string) => Math.abs(Date.parse(data) - Date.parse(base));
  const longas = serie
    .filter((p) => partes(p.data).ultimo > ultimo)
    .sort((a, b) => distancia(a.data) - distancia(b.data) || b.nr_parcela - a.nr_parcela);
  const ref = longas.find((p) => partes(p.data).ultimo === 31) ?? longas[0];
  return ref ? Math.max(dia, partes(ref.data).dia) : dia;
}
