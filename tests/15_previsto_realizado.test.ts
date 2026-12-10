// CA-PRV — previsto × realizado (lib pura, sem rede).
import { compararPrevistoRealizado, type LancamentoPR } from "../FrontEnd/src/lib/previstoRealizado";

let n = 0;
const l = (extra: Partial<LancamentoPR>): LancamentoPR => ({
  id: String(++n), data: "2027-01-10", descricao: "Luz", valor: 100, tipo: "DESPESA", status: "PAGO",
  valor_projetado: null, categoria_nome: "Casa", ...extra,
});

describe("compararPrevistoRealizado", () => {
  it("CA-PRR01 — soma pagos por categoria; em aberto fica fora da diferença", () => {
    const r = compararPrevistoRealizado([
      l({ valor: 120.1, valor_projetado: 100 }), l({ valor: 50.2, valor_projetado: 60 }),
      l({ valor: 80, status: "PROJECAO" }),
    ], "DESPESA", "categoria");
    expect(r.linhas).toHaveLength(1);
    expect(r.linhas[0].itens.map((i) => i.pago)).toEqual([120.1, 50.2, null]);
    expect(r.total).toEqual({ projetado: 160, pago: 170.3, diferenca: 10.3, emAberto: 80 });
  });
  it("CA-PRR02 — pago sem projeção é informado à parte; transferência e outro tipo saem", () => {
    const r = compararPrevistoRealizado([
      l({ valor: 40 }), l({ status: "PENDENTE" }), l({ valor_projetado: 10, id_par_transferencia: "p" }),
      l({ valor_projetado: 10, tipo: "RECEITA" }),
    ], "DESPESA", "lancamento");
    expect(r.linhas).toEqual([]);
    expect(r.pagoSemProjecao).toBe(40);
  });
  it("CA-PRR03 — parcela antecipada fica fora da comparação", () => {
    const r = compararPrevistoRealizado([
      l({ valor: 1000, valor_projetado: 100, tipo_recorrencia: "PARCELA" }),
    ], "DESPESA", "categoria");
    expect(r.linhas).toEqual([]);
    expect(r.pagoSemProjecao).toBe(1000);
  });
});
