// CA-FRQ — detecção da frequência de uma série (lib pura, sem rede).
import { detectarFrequencia } from "../supabase/functions/_shared/frequencia";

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
