// CA-PFI — datas "fixas" de proventos de FII: regra descoberta pelo histórico e projeção (lib pura).
import { descobrirRegra, projetarDatasFii, ehDiaUtil } from "../FrontEnd/src/lib/projecaoProventosFii";

// 2027: pagamento no dia 15 (ou próximo dia útil) e Data COM no último dia útil do mês anterior.
const hist = [
  { data_pagamento: "2027-01-15", data_com: "2026-12-30" },
  { data_pagamento: "2027-02-15", data_com: "2027-01-29" },
  { data_pagamento: "2027-03-15", data_com: "2027-02-26" },
  { data_pagamento: "2027-04-15", data_com: "2027-03-31" },
  { data_pagamento: "2027-05-17", data_com: "2027-04-30" },   // dia 15 foi sábado
  { data_pagamento: "2027-06-15", data_com: "2027-05-31" },
];

describe("projeção de proventos de FII", () => {
  it("CA-PFI01 — dias úteis: fim de semana e feriado nacional", () => {
    expect(ehDiaUtil("2027-05-15")).toBe(false);      // sábado
    expect(ehDiaUtil("2027-02-08")).toBe(false);      // Carnaval
    expect(ehDiaUtil("2027-12-31")).toBe(false);
    expect(ehDiaUtil("2027-05-17")).toBe(true);
  });

  it("CA-PFI02 — descobre dia fixo (com ajuste) e último dia útil", () => {
    expect(descobrirRegra(hist.map(h => h.data_pagamento))).toEqual({ tipo: "FIXO", dia: 15, ajuste: "proximo" });
    expect(descobrirRegra(hist.map(h => h.data_com))).toEqual({ tipo: "ULTIMO_UTIL" });
  });

  it("CA-PFI03 — descobre n-ésimo dia útil; poucas amostras ou datas soltas não viram regra", () => {
    // 3º dia útil: 6/jan, 3/fev, 3/mar, 5/abr, 5/mai (não cabe num dia fixo)
    expect(descobrirRegra(["2027-01-06", "2027-02-03", "2027-03-03", "2027-04-05", "2027-05-05"])).toEqual({ tipo: "NESIMO_UTIL", n: 3 });
    expect(descobrirRegra(["2027-01-15", "2027-02-15"])).toBeNull();
    expect(descobrirRegra(["2027-01-03", "2027-02-19", "2027-03-08", "2027-04-27"])).toBeNull();
  });

  it("CA-PFI04 — projeta pagamento e Data COM dos próximos meses, sem repetir mês já lançado", () => {
    const r = projetarDatasFii(hist, "2027-06-20", 4);
    expect(r.filter(x => x.tipo === "pagamento").map(x => x.data)).toEqual(["2027-07-15", "2027-08-16", "2027-09-15", "2027-10-15"]);
    expect(r.filter(x => x.tipo === "datacom").map(x => x.data)).toEqual(["2027-06-30", "2027-07-30", "2027-08-31", "2027-09-30", "2027-10-29"]);
    expect(r[0].regra).toBeTruthy();
  });

  it("CA-PFI05 — pagamento trimestral só projeta nos meses certos", () => {
    const tri = [{ data_pagamento: "2027-01-15" }, { data_pagamento: "2027-04-15" }, { data_pagamento: "2027-07-15" }];
    const r = projetarDatasFii(tri, "2027-08-01", 6);
    expect(r.map(x => x.data)).toEqual(["2027-10-15", "2028-01-17"]);   // 15/01/2028 é sábado
  });

  it("CA-PFI06 — sem histórico recente (ativo vendido) ou sem Data COM no histórico não projeta o que não sabe", () => {
    expect(projetarDatasFii(hist, "2028-03-01")).toEqual([]);
    expect(projetarDatasFii(hist.map(h => ({ data_pagamento: h.data_pagamento })), "2027-06-20", 2).every(x => x.tipo === "pagamento")).toBe(true);
    expect(projetarDatasFii([], "2027-06-20")).toEqual([]);
  });
});
