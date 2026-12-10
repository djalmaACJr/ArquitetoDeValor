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
