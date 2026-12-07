//   deno test --node-modules-dir=auto --allow-env --allow-net=none desempenho.test.ts
import { assertAlmostEquals, assertEquals } from "jsr:@std/assert@1";
import { calcularDesempenho, fluxoDasOperacoes, rentabilidadeComProventos } from "./desempenho.ts";

Deno.test("compra abaixo do preço médio não vira perda", () => {
  const fluxo = fluxoDasOperacoes([{ tipo_operacao: "COMPRA", quantidade: 10, valor: 800 }], 10);
  // 10 cotas a 80 (=800) viram 20 a 80 (=1600); PM seria 90
  assertEquals(calcularDesempenho(1600, 20, 90, { valor_mercado: 800, quantidade: 10 }, fluxo).rentabilidade_mes, 0);
});

Deno.test("venda sai pelo valor recebido; rendimento em tokens é ganho", () => {
  assertEquals(fluxoDasOperacoes([{ tipo_operacao: "VENDA", quantidade: 5, valor: 450 }], -5), -450);
  assertEquals(fluxoDasOperacoes([{ tipo_operacao: "RENDIMENTO", quantidade: 1, valor: 0 }], 1), 0);
});

Deno.test("operações que não explicam a quantidade → estimativa pelo preço médio", () => {
  assertEquals(fluxoDasOperacoes([], 3), null);
  assertEquals(calcularDesempenho(280, 10, 25.5, { valor_mercado: 255, quantidade: 10 }, null),
    { variacao_percentual: 9.8039, rentabilidade_mes: 25 });
});

Deno.test("rentabilidade com proventos compõe os meses", () => {
  const meses = [
    { mes_ano: "2026-01", rentabilidade_mes: 0.0001, variacao_percentual: 0.00001 },
    { mes_ano: "2026-02", rentabilidade_mes: -100, variacao_percentual: -10 },
  ];
  const r = rentabilidadeComProventos(meses, new Map([["2026-01", 100], ["2026-02", 50]]));
  assertAlmostEquals(r!, 4.5, 0.01); // 1,10 × 0,95
  assertEquals(rentabilidadeComProventos([], new Map()), null);
});

Deno.test("dividendo do 1º mês de posse (variação 0%) não é descartado", () => {
  // 1º mês: sem "mês anterior" pra comparar, calcularDesempenho força
  // variacao_percentual=0 — mas o FII já paga o aluguel desse mês mesmo
  // assim. Antes, esse mês inteiro (preço E proventos) era descartado.
  const meses = [
    { mes_ano: "2026-01", rentabilidade_mes: 0, variacao_percentual: 0, valor_mercado: 1000 },
  ];
  const r = rentabilidadeComProventos(meses, new Map([["2026-01", 10]]));
  assertAlmostEquals(r!, 1, 0.01); // 10 / 1000 × 100

  // Sem valor_mercado (dado indisponível) ou sem dividendo nenhum: mantém o
  // comportamento antigo de descartar o mês (não dá pra compor sem base).
  assertEquals(rentabilidadeComProventos(
    [{ mes_ano: "2026-01", rentabilidade_mes: 0, variacao_percentual: 0 }],
    new Map([["2026-01", 10]]),
  ), null);
  assertEquals(rentabilidadeComProventos(
    [{ mes_ano: "2026-01", rentabilidade_mes: 0, variacao_percentual: 0, valor_mercado: 1000 }],
    new Map(),
  ), null);
});
