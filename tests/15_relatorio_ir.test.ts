// CA-DIR — relatório de apoio ao Imposto de Renda (lib pura, sem rede).
import { montarRelatorioIR, type OperacaoIR } from "../FrontEnd/src/lib/relatorioIR";

let n = 0;
function op(tipo: OperacaoIR["tipo"], data: string, quantidade: number, preco: number, extra: Partial<OperacaoIR> = {}): OperacaoIR {
  return {
    ativoId: "A", ticker: "ABCD3", nome: "ABCD", tipoAtivo: "ACOES", exterior: false, tipo, data, quantidade,
    custo: quantidade * preco, valor: quantidade * preco, criadoEm: String(++n).padStart(4, "0"), idPar: null, ...extra,
  };
}
const rel = (ops: OperacaoIR[], ano = 2027) => montarRelatorioIR(ops, [], ano, "2027-12-31");

describe("montarRelatorioIR", () => {
  it("CA-DIR01 — custo médio e posição em 31/12 dos dois anos", () => {
    const r = rel([op("COMPRA", "2026-05-01", 100, 10), op("COMPRA", "2027-02-01", 100, 20), op("VENDA", "2027-03-01", 50, 30)]);
    expect(r.bens[0]).toMatchObject({ quantidade: 150, custo: 2250, custoAnterior: 1000 });
    expect(r.meses[0].acoes).toEqual({ vendas: 1500, resultado: 750 });
  });
  it("CA-DIR02 — venda de ações até R$ 20 mil é isenta; acima, 15% com DARF", () => {
    const r = rel([op("COMPRA", "2027-01-01", 3000, 10), op("VENDA", "2027-02-01", 100, 30), op("VENDA", "2027-03-01", 1000, 30)]);
    expect(r.meses[0]).toMatchObject({ acoesIsentas: true, irRendaVariavel: 0 });
    expect(r.meses[1]).toMatchObject({ acoesIsentas: false, irRendaVariavel: 3000, darfRendaVariavel: 3000 });
  });
  it("CA-DIR03 — prejuízo de ano anterior compensa o lucro de FII (20%)", () => {
    const fii = { ativoId: "F", ticker: "XPTO11", tipoAtivo: "FII" as const };
    const r = rel([
      op("COMPRA", "2026-01-01", 100, 100, fii), op("VENDA", "2026-06-01", 50, 80, fii), op("VENDA", "2027-04-01", 50, 140, fii),
    ]);
    expect(r.meses[0]).toMatchObject({ prejuizoUsado: 1000, irRendaVariavel: 200 });
    expect(r.prejuizoFII).toBe(0);
  });
  it("CA-DIR04 — DARF abaixo de R$ 10 acumula para o mês seguinte", () => {
    const etf = { ativoId: "E", ticker: "BOVA11", tipoAtivo: "ETF" as const };
    const r = rel([op("COMPRA", "2027-01-01", 100, 10, etf), op("VENDA", "2027-02-01", 1, 50, etf), op("VENDA", "2027-03-01", 1, 50, etf)]);
    expect(r.meses.map((m) => m.darfRendaVariavel)).toEqual([0, 12]);
  });
  it("CA-DIR05 — transferência de conta não vira venda; troca de ativo leva o custo", () => {
    const r = rel([
      op("COMPRA", "2027-01-01", 10, 100),
      op("VENDA", "2027-02-01", 10, 100, { idPar: "p1" }), op("COMPRA", "2027-02-01", 10, 100, { idPar: "p1" }),
      op("VENDA", "2027-03-01", 10, 100, { idPar: "p2" }), op("COMPRA", "2027-03-01", 5, 200, { idPar: "p2", ativoId: "B", ticker: "NOVO3" }),
    ]);
    expect(r.meses).toEqual([]);
    expect(r.bens.map((b) => [b.ticker, b.quantidade, b.custo])).toEqual([["NOVO3", 5, 1000]]);
  });
  it("CA-DIR07 — liquidação por valor diferente do custo apura o ganho", () => {
    const r = rel([
      op("COMPRA", "2027-01-01", 500, 100),
      op("VENDA", "2027-03-01", 500, 160, { idPar: "p1" }),
      op("COMPRA", "2027-03-01", 10, 3000, { idPar: "p1", ativoId: "B", ticker: "NOVO3" }),
    ]);
    expect(r.meses[0]).toMatchObject({ acoes: { vendas: 80000, resultado: 30000 }, darfRendaVariavel: 4500 });
  });
  it("CA-DIR06 — exterior é anual a 15% e proventos somam por tipo e ativo", () => {
    const usd = { ativoId: "U", ticker: "VOO", tipoAtivo: "ETF" as const, exterior: true };
    const r = montarRelatorioIR(
      [op("COMPRA", "2027-01-01", 10, 100, usd), op("VENDA", "2027-05-01", 10, 200, usd)],
      [{ ticker: "VOO", tipo: "Dividendos", valor: 10, data: "2027-02-01" }, { ticker: "VOO", tipo: "Dividendos", valor: 5.5, data: "2027-06-01" }],
      2027, "2027-12-31");
    expect(r.exterior).toEqual({ resultado: 1000, prejuizoUsado: 0, ir: 150 });
    expect(r.meses).toEqual([]);
    expect(r.proventos).toEqual([{ ticker: "VOO", tipo: "Dividendos", valor: 15.5 }]);
  });
});
