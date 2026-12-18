// CA-HPR — histórico de preços do assistente de compras (lib pura).
import { agruparExecucoes, seriesPorOferta, variacaoMenor, custo } from "../FrontEnd/src/lib/historicoPrecos";
import type { PontoHistoricoCompra } from "../FrontEnd/src/types";

const p = (coletado_em: string, url: string, preco: number, frete: number | null = null): PontoHistoricoCompra =>
  ({ coletado_em, url_original: url, titulo: "Produto " + url, loja: "Loja", preco, frete });

const D1 = "2026-12-01T10:00:00Z", D2 = "2026-12-08T10:00:00Z", D3 = "2026-12-15T10:00:00Z";
const pontos = [
  p(D2, "https://a", 900, 50), p(D2, "https://b", 1000),
  p(D1, "https://a", 1000, 50), p(D1, "https://b", 1100), p(D1, "https://c", 700),
  p(D3, "https://a", 850, 50),
];

describe("CA-HPR — histórico de preços", () => {
  test("CA-HPR01 custo soma o frete só quando conhecido", () => {
    expect(custo({ preco: 100, frete: 20 })).toBe(120);
    expect(custo({ preco: 100, frete: null })).toBe(100);
  });

  test("CA-HPR02 agrupa por execução em ordem do tempo, com menor preço e média", () => {
    const e = agruparExecucoes(pontos);
    expect(e.map(x => x.quando)).toEqual([D1, D2, D3]);
    expect(e.map(x => x.menor)).toEqual([700, 950, 900]);
    expect(e[0].qtd).toBe(3);
    expect(e[1].media).toBe(975);
  });

  test("CA-HPR03 séries individuais só de ofertas vistas em 2+ execuções, alinhadas às execuções", () => {
    const e = agruparExecucoes(pontos);
    const s = seriesPorOferta(pontos, e);
    expect(s.map(x => x.url)).toEqual(["https://a", "https://b"]); // c só aparece uma vez
    expect(s[0].valores).toEqual([1050, 950, 900]);
    expect(s[1].valores).toEqual([1100, 1000, null]);
    expect(s[0].ultimo).toBe(900);
  });

  test("CA-HPR04 variação do menor preço: primeira × última execução", () => {
    expect(variacaoMenor(agruparExecucoes(pontos))).toBeCloseTo(((900 - 700) / 700) * 100, 5);
    expect(variacaoMenor(agruparExecucoes([p(D1, "https://a", 10)]))).toBeNull();
    expect(variacaoMenor([])).toBeNull();
  });
});
