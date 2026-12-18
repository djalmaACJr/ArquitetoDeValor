// CA-LAF — montagem do link de afiliado e catálogo de marketplaces (lib pura).
import { montarLinkAfiliado, MARKETPLACES_AFILIADOS } from "../FrontEnd/src/lib/marketplacesAfiliados";

describe("CA-LAF — link de afiliado", () => {
  test("CA-LAF01 modelo simples com identificador", () => {
    expect(montarLinkAfiliado({ identificador: "meu-20", modelo_link: "{url}?tag={id}" }, "https://www.amazon.com.br/dp/B0ABC"))
      .toBe("https://www.amazon.com.br/dp/B0ABC?tag=meu-20");
  });

  test("CA-LAF02 usa & quando o produto já tem parâmetros", () => {
    expect(montarLinkAfiliado({ identificador: "meu-20", modelo_link: "{url}?tag={id}" }, "https://www.amazon.com.br/dp/B0ABC?th=1"))
      .toBe("https://www.amazon.com.br/dp/B0ABC?th=1&tag=meu-20");
  });

  test("CA-LAF03 deep link com URL codificada (rede de afiliados)", () => {
    const link = montarLinkAfiliado(
      { identificador: "123", modelo_link: "https://www.awin1.com/cread.php?awinmid=9&awinaffid={id}&ued={url_codificada}" },
      "https://loja.com.br/p?a=1&b=2",
    );
    expect(link).toBe("https://www.awin1.com/cread.php?awinmid=9&awinaffid=123&ued=" + encodeURIComponent("https://loja.com.br/p?a=1&b=2"));
  });

  test("CA-LAF04 sem modelo, desativado ou sem id exigido → null", () => {
    expect(montarLinkAfiliado(null, "https://x.com/p")).toBeNull();
    expect(montarLinkAfiliado({ identificador: "a", modelo_link: "" }, "https://x.com/p")).toBeNull();
    expect(montarLinkAfiliado({ identificador: "a", modelo_link: "{url}?tag={id}", ativo: false }, "https://x.com/p")).toBeNull();
    expect(montarLinkAfiliado({ identificador: "", modelo_link: "{url}?tag={id}" }, "https://x.com/p")).toBeNull();
  });

  test("CA-LAF05 produto que não é http(s) ou resultado que não é https → null", () => {
    expect(montarLinkAfiliado({ identificador: "a", modelo_link: "{url}?tag={id}" }, "javascript:alert(1)")).toBeNull();
    expect(montarLinkAfiliado({ identificador: "a", modelo_link: "http://exemplo.com/{id}" }, "https://x.com/p")).toBeNull();
  });

  test("CA-LAF06 catálogo: slugs únicos e cada loja traz passos", () => {
    const slugs = MARKETPLACES_AFILIADOS.map(m => m.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toEqual(expect.arrayContaining(["mercadolivre", "amazon", "shopee", "magalu", "aliexpress"]));
    for (const m of MARKETPLACES_AFILIADOS) expect(m.passos.length).toBeGreaterThan(0);
  });
});
