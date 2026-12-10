// CA-PRV — previsão de caixa (lib pura, sem rede).
import { preverCaixa } from "../FrontEnd/src/lib/previsaoCaixa";

const tx = (data: string, tipo: "RECEITA" | "DESPESA", valor: number, conta_id = "a") =>
  ({ data, tipo, valor, conta_id, descricao: "x" });
const base = { saldoBase: { a: 100, b: 50 }, hoje: "2027-01-10", fim: "2027-02-28" };

describe("preverCaixa", () => {
  it("CA-PRV01 — saldo de hoje inclui o que já houve no mês", () => {
    const r = preverCaixa({ ...base, contaIds: ["a"], lancamentos: [tx("2027-01-05", "DESPESA", 30)] });
    expect(r.saldoHoje).toBe(70);
    expect(r.dias[0].data).toBe("2027-01-10");
    expect(r.dias[r.dias.length - 1].data).toBe("2027-02-28");
  });
  it("CA-PRV02 — aponta o primeiro dia negativo e o menor saldo", () => {
    const r = preverCaixa({ ...base, contaIds: ["a"], lancamentos: [
      tx("2027-01-15", "DESPESA", 150), tx("2027-01-20", "DESPESA", 10), tx("2027-02-05", "RECEITA", 500),
    ] });
    expect(r.primeiroNegativo?.data).toBe("2027-01-15");
    expect(r.menor.saldo).toBe(-60);
    expect(r.saldoFinal).toBe(440);
  });
  it("CA-PRV03 — ignora contas não selecionadas; transferência entre selecionadas se anula", () => {
    const lancamentos = [tx("2027-01-12", "DESPESA", 40, "a"), tx("2027-01-12", "RECEITA", 40, "b")];
    expect(preverCaixa({ ...base, contaIds: ["a", "b"], lancamentos }).saldoFinal).toBe(150);
    expect(preverCaixa({ ...base, contaIds: ["a"], lancamentos }).saldoFinal).toBe(60);
  });
});
