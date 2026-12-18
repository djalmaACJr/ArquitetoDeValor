// CA-FOF — filtros dos resultados do assistente de compras (lib pura).
import { filtrarOfertas, opcoesDe, FILTROS_VAZIOS, temFiltro } from "../FrontEnd/src/lib/filtrosOfertas";
import type { ResultadoCompra } from "../FrontEnd/src/types";

const o = (p: Partial<ResultadoCompra>): ResultadoCompra => ({
  id: Math.random().toString(), ordem: 0, titulo: "x", loja: "Amazon", marketplace: "amazon",
  url_original: "https://x", url_afiliado: null, preco: 100, frete: null, prazo_dias: null,
  observacao: null, imagem_url: null, marca: null, modelo: null, ...p,
});

const lista = [
  o({ loja: "Amazon", marca: "Dell", modelo: "Inspiron 15", preco: 3000, frete: 0 }),
  o({ loja: "Mercado Livre", marca: "dell", modelo: "Vostro", preco: 2500 }),
  o({ loja: "Mercado Livre", marca: "Lenovo", modelo: "IdeaPad", preco: 2800, frete: 0 }),
  o({ loja: "Amazon", marca: null, preco: 1900 }),
];

describe("CA-FOF — filtros de ofertas", () => {
  test("CA-FOF01 opções ignoram maiúsculas/acentos e contam", () => {
    const m = opcoesDe(lista, r => r.marca);
    expect(m).toEqual([{ valor: "Dell", qtd: 2 }, { valor: "Lenovo", qtd: 1 }]);
  });

  test("CA-FOF02 filtra por marca (sem diferenciar caixa), loja e modelo", () => {
    expect(filtrarOfertas(lista, { ...FILTROS_VAZIOS, marcas: ["DELL"] })).toHaveLength(2);
    expect(filtrarOfertas(lista, { ...FILTROS_VAZIOS, lojas: ["Amazon"], marcas: ["Dell"] })).toHaveLength(1);
    expect(filtrarOfertas(lista, { ...FILTROS_VAZIOS, modelos: ["IdeaPad"] })).toHaveLength(1);
  });

  test("CA-FOF03 oferta sem marca some quando há filtro de marca", () => {
    expect(filtrarOfertas(lista, { ...FILTROS_VAZIOS, marcas: ["Dell", "Lenovo"] })).toHaveLength(3);
  });

  test("CA-FOF04 frete grátis e preço máximo", () => {
    expect(filtrarOfertas(lista, { ...FILTROS_VAZIOS, freteGratis: true })).toHaveLength(2);
    expect(filtrarOfertas(lista, { ...FILTROS_VAZIOS, precoAte: 2800 })).toHaveLength(3);
  });

  test("CA-FOF05 sem filtros devolve tudo e temFiltro reflete o estado", () => {
    expect(filtrarOfertas(lista, FILTROS_VAZIOS)).toHaveLength(4);
    expect(temFiltro(FILTROS_VAZIOS)).toBe(false);
    expect(temFiltro({ ...FILTROS_VAZIOS, precoAte: 10 })).toBe(true);
  });
});
