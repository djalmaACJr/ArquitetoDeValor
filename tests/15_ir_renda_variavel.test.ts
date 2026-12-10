// tests/15_ir_renda_variavel.test.ts — CA-IRV01..08 (lib pura, sem rede)
import { estimarIRVenda } from "../FrontEnd/src/lib/irRendaVariavel";
import { estimarResgateRF } from "../FrontEnd/src/lib/irRendaFixa";

const base = { exterior: false, quantidade: 100, preco: 30, precoMedio: 20, vendasNoMes: 0 };

describe("IR estimado na venda (renda variável)", () => {
  test("CA-IRV01 — ações até R$ 20 mil no mês são isentas", () => {
    const r = estimarIRVenda({ ...base, tipoAtivo: "ACOES" });
    expect(r.isento).toBe(true);
    expect(r.ir).toBe(0);
  });

  test("CA-IRV02 — vendas do mês acima de R$ 20 mil tributam 15%", () => {
    const r = estimarIRVenda({ ...base, tipoAtivo: "ACOES", vendasNoMes: 18_000 });
    expect(r.ir).toBe(150);
    expect(r.liquido).toBe(2850);
  });

  test("CA-IRV03 — FII paga 20% sem isenção", () => {
    expect(estimarIRVenda({ ...base, tipoAtivo: "FII" }).ir).toBe(200);
  });

  test("CA-IRV04 — exterior paga 15% sem isenção", () => {
    expect(estimarIRVenda({ ...base, tipoAtivo: "STOCKS", exterior: true }).ir).toBe(150);
  });

  test("CA-IRV05 — prejuízo não gera imposto", () => {
    const r = estimarIRVenda({ ...base, tipoAtivo: "FII", precoMedio: 40 });
    expect(r.lucro).toBe(-1000);
    expect(r.ir).toBe(0);
  });
});

describe("IR estimado no resgate de renda fixa", () => {
  test("CA-IRV06 — alíquota pelo prazo do aporte", () => {
    const r = estimarResgateRF([{ custo: 1000, dias: 800 }], 1100, 1100, false);
    expect(r.ir).toBe(15);
    expect(r.liquido).toBe(1085);
  });

  test("CA-IRV07 — isento não paga IR; parcial é proporcional", () => {
    const r = estimarResgateRF([{ custo: 1000, dias: 100 }], 1100, 550, true);
    expect(r.rendimento).toBe(50);
    expect(r.ir).toBe(0);
  });

  test("CA-IRV08 — antes de 30 dias há IOF e o IR incide sobre o restante", () => {
    const r = estimarResgateRF([{ custo: 1000, dias: 15 }], 1100, 5000, false);
    expect(r.iof).toBe(50);
    expect(r.ir).toBe(11.25);
  });
});
