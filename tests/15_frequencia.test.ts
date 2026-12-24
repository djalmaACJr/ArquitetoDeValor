// CA-FRQ — frequência, datas e dia de referência de uma série (lib pura, sem rede).
import { calcularDataParcela, detectarFrequencia, diaAncora } from "../supabase/functions/_shared/frequencia";

const serie = (...datas: string[]) => datas.map((data, i) => ({ nr_parcela: i + 1, data }));

describe("detectarFrequencia", () => {
  it("CA-FRQ01 — fev→mar (28 dias) é mensal", () => {
    expect(detectarFrequencia(serie("2027-02-10", "2027-03-10"))).toEqual({ frequencia: "MENSAL", intervalo: 1 });
  });
  it("CA-FRQ02 — a cada 4 semanas continua semanal", () => {
    expect(detectarFrequencia(serie("2027-01-04", "2027-02-01", "2027-03-01"))).toEqual({ frequencia: "SEMANAL", intervalo: 4 });
  });
  it("CA-FRQ03 — trimestral com intervalo de 91 dias é mensal x3", () => {
    expect(detectarFrequencia(serie("2027-04-01", "2027-07-01", "2027-10-01"))).toEqual({ frequencia: "MENSAL", intervalo: 3 });
  });
  it("CA-FRQ04 — uma parcela movida não muda a frequência", () => {
    expect(detectarFrequencia(serie("2027-01-10", "2027-03-02", "2027-03-10", "2027-04-10", "2027-05-10")))
      .toEqual({ frequencia: "MENSAL", intervalo: 1 });
  });
  it("CA-FRQ05 — semanal, quinzenal e anual", () => {
    expect(detectarFrequencia(serie("2027-01-04", "2027-01-11"))).toEqual({ frequencia: "SEMANAL", intervalo: 1 });
    expect(detectarFrequencia(serie("2027-01-04", "2027-01-18"))).toEqual({ frequencia: "SEMANAL", intervalo: 2 });
    expect(detectarFrequencia(serie("2027-01-04", "2028-01-04"))).toEqual({ frequencia: "ANUAL", intervalo: 1 });
  });
  it("CA-FRQ06 — sem parcelas vizinhas devolve null", () => {
    expect(detectarFrequencia([{ nr_parcela: 1, data: "2027-01-10" }, { nr_parcela: 3, data: "2027-03-10" }])).toBeNull();
  });
});

describe("calcularDataParcela", () => {
  const datas = (base: string, freq: string, n: number, dia?: number) =>
    Array.from({ length: n }, (_, i) => calcularDataParcela(base, freq, i, dia));

  it("CA-FRQ07 — mensal no dia 31 usa o último dia dos meses curtos e volta ao 31", () => {
    expect(datas("2027-01-31", "MENSAL", 5)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31"]);
    expect(datas("2028-01-30", "MENSAL", 3)).toEqual(["2028-01-30", "2028-02-29", "2028-03-30"]);
  });
  it("CA-FRQ08 — anual em 29/02 cai em 28/02 fora do bissexto", () => {
    expect(datas("2028-02-29", "ANUAL", 5)).toEqual(["2028-02-29", "2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });
  it("CA-FRQ09 — dia comum, virada de ano, offset negativo, diária e semanal", () => {
    expect(datas("2027-11-10", "MENSAL", 3)).toEqual(["2027-11-10", "2027-12-10", "2028-01-10"]);
    expect(calcularDataParcela("2027-03-31", "MENSAL", -1)).toBe("2027-02-28");
    expect(calcularDataParcela("2027-01-15", "MENSAL", -2)).toBe("2026-11-15");
    expect(calcularDataParcela("2027-02-27", "DIARIA", 2)).toBe("2027-03-01");
    expect(calcularDataParcela("2027-02-27", "SEMANAL", 1)).toBe("2027-03-06");
  });
});

describe("diaAncora", () => {
  it("CA-FRQ10 — parcela encurtada recupera o dia original da série", () => {
    const s = serie("2027-01-31", "2027-02-28");
    expect(diaAncora("2027-02-28", s)).toBe(31);
    expect(calcularDataParcela("2027-02-28", "MENSAL", 1, diaAncora("2027-02-28", s))).toBe("2027-03-31");
    expect(diaAncora("2027-06-30", serie("2027-04-30", "2027-05-31", "2027-06-30"))).toBe(31);
    expect(diaAncora("2027-02-28", serie("2026-12-30", "2027-01-30", "2027-02-28"))).toBe(30);
  });
  it("CA-FRQ12 — dia alterado no meio da série: vale o mais recente", () => {
    const antigas = Array.from({ length: 13 }, (_, i) => calcularDataParcela("2025-12-31", "MENSAL", i));
    expect(diaAncora("2027-02-28", serie(...antigas, "2027-01-28", "2027-02-28"))).toBe(28);
    const do28 = Array.from({ length: 13 }, (_, i) => calcularDataParcela("2025-12-28", "MENSAL", i));
    expect(diaAncora("2027-02-28", serie(...do28, "2027-01-31", "2027-02-28"))).toBe(31);
    expect(diaAncora("2029-02-28", serie("2028-02-29", "2029-02-28"))).toBe(29); // anual
  });
  it("CA-FRQ11 — sem evidência de outro dia, mantém o dia da base", () => {
    expect(diaAncora("2027-02-28", serie("2027-01-28", "2027-02-28"))).toBe(28);
    expect(diaAncora("2027-02-28", serie("2027-02-28"))).toBe(28);
    expect(diaAncora("2027-02-10", serie("2027-01-10", "2027-02-10"))).toBe(10);
    // semanal: o fim do mês é coincidência
    expect(diaAncora("2027-02-28", serie("2027-01-31", "2027-02-07", "2027-02-14", "2027-02-21", "2027-02-28"))).toBe(28);
  });
});
