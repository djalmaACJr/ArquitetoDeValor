import { assertEquals } from "jsr:@std/assert@1";
import {
  diasAte, lerBuscaAmazon, lerBuscaML, lerFreteML, montarBuscaAmazon, montarBuscaML, montarFreteML,
} from "./fontes.ts";
import type { Criterios } from "./ofertas.ts";

const base: Criterios = { produto: "notebook gamer", condicao: "QUALQUER", prioridade: "EQUILIBRIO" };

Deno.test("montarBuscaML: termo, limite e faixa de preço", () => {
  const u = new URL(montarBuscaML({ ...base, preco_min: 1000.4, preco_max: 3000.2 }));
  assertEquals(u.origin + u.pathname, "https://api.mercadolibre.com/sites/MLB/search");
  assertEquals(u.searchParams.get("q"), "notebook gamer");
  assertEquals(u.searchParams.get("price"), "1000-3001");
  assertEquals(new URL(montarBuscaML(base)).searchParams.has("price"), false);
  assertEquals(new URL(montarBuscaML({ ...base, preco_max: 500 })).searchParams.get("price"), "*-500");
});

const respostaML = {
  results: [
    { id: "MLB1234567890", title: "Notebook Gamer X", price: 3499.9, permalink: "https://produto.mercadolivre.com.br/MLB-1234567890-notebook", condition: "new", shipping: { free_shipping: true }, seller: { nickname: "LOJA_OFICIAL" } },
    { id: "MLB2222222222", title: "Notebook Usado", price: 1800, permalink: "https://produto.mercadolivre.com.br/MLB-2222222222-x", condition: "used", shipping: { free_shipping: false } },
    { id: "MLB3333333333", title: "Link de outro site", price: 10, permalink: "https://malicioso.example.com/x", condition: "new" },
    { id: "MLB4444444444", title: "Sem preço", price: null, permalink: "https://produto.mercadolivre.com.br/MLB-4444444444-x", condition: "new" },
    { id: "../x", title: "Id inválido", price: 10, permalink: "https://produto.mercadolivre.com.br/y", condition: "new" },
    { id: "MLB5555555555", title: "Http puro", price: 10, permalink: "http://produto.mercadolivre.com.br/y", condition: "new" },
  ],
};

Deno.test("lerBuscaML: aceita só https do domínio da loja, com preço e id válidos", () => {
  const itens = lerBuscaML(respostaML, base);
  assertEquals(itens.map((i) => i.id), ["MLB1234567890", "MLB2222222222"]);
  assertEquals(itens[0].oferta.frete, 0);        // frete grátis
  assertEquals(itens[1].oferta.frete, null);     // a consultar por CEP
  assertEquals(itens[0].oferta.observacao, "Vendedor: LOJA_OFICIAL");
  assertEquals(itens[1].oferta.observacao, "Usado");
});

Deno.test("lerBuscaML: respeita a condição pedida e entrada inesperada vira lista vazia", () => {
  assertEquals(lerBuscaML(respostaML, { ...base, condicao: "NOVO" }).map((i) => i.id), ["MLB1234567890"]);
  assertEquals(lerBuscaML(respostaML, { ...base, condicao: "USADO" }).map((i) => i.id), ["MLB2222222222"]);
  assertEquals(lerBuscaML(null, base), []);
  assertEquals(lerBuscaML({ results: "x" }, base), []);
});

Deno.test("frete do Mercado Livre: endereço, menor custo e prazo em dias", () => {
  assertEquals(montarFreteML("MLB123", "01310100"), "https://api.mercadolibre.com/items/MLB123/shipping_options?zip_code=01310100");
  const f = lerFreteML({ options: [
    { cost: 29.9, estimated_delivery_time: { date: "2026-12-21T00:00:00.000-03:00" } },
    { cost: 15.5, estimated_delivery_time: { date: "2026-12-28T00:00:00.000-03:00" } },
    { cost: "x" },
  ] }, "2026-12-18");
  assertEquals(f, { frete: 15.5, prazo_dias: 10 });
  assertEquals(lerFreteML({ options: [] }, "2026-12-18"), null);
  assertEquals(lerFreteML(null, "2026-12-18"), null);
});

Deno.test("diasAte: data no passado ou inválida vira null", () => {
  assertEquals(diasAte("2026-12-18", "2026-12-18"), 0);
  assertEquals(diasAte("2026-12-17", "2026-12-18"), null);
  assertEquals(diasAte("lixo", "2026-12-18"), null);
  assertEquals(diasAte(undefined, "2026-12-18"), null);
});

Deno.test("montarBuscaAmazon: Brasil, tag, termo e condição", () => {
  const b = montarBuscaAmazon({ ...base, condicao: "NOVO" }, "meutag-20");
  assertEquals(b.partnerTag, "meutag-20");
  assertEquals(b.marketplace, "www.amazon.com.br");
  assertEquals(b.keywords, "notebook gamer");
  assertEquals(b.condition, "New");
  assertEquals(montarBuscaAmazon(base, "t").condition, "Any");
});

const respostaAmazon = {
  searchResult: { items: [
    { asin: "B0ABCDEFGH", detailPageURL: "https://www.amazon.com.br/dp/B0ABCDEFGH?tag=meutag-20&linkCode=osi",
      itemInfo: { title: { displayValue: "Notebook Amazon" } },
      offersV2: { listings: [
        { price: { money: { amount: 4100, currency: "BRL" } }, condition: { value: "New" } },
        { isBuyBoxWinner: true, price: { money: { amount: 3999.9, currency: "BRL" } }, condition: { value: "New" } },
      ] } },
    { asin: "B0USADO000", detailPageURL: "https://www.amazon.com.br/dp/B0USADO000?tag=meutag-20",
      itemInfo: { title: { displayValue: "Usado" } },
      offersV2: { listings: [{ price: { money: { amount: 900 } }, condition: { value: "Used" } }] } },
    { asin: "B0SEMPRECO", itemInfo: { title: { displayValue: "Sem oferta" } }, offersV2: { listings: [] } },
    { asin: "B0OUTROSIT", detailPageURL: "https://phishing.example.com/dp/B0OUTROSIT",
      itemInfo: { title: { displayValue: "Link de outro site" } },
      offersV2: { listings: [{ price: { money: { amount: 10 } }, condition: { value: "New" } }] } },
  ] },
};

Deno.test("lerBuscaAmazon: preço da oferta vencedora e link de afiliado intocado", () => {
  const o = lerBuscaAmazon(respostaAmazon, { ...base, condicao: "NOVO" });
  assertEquals(o.map((x) => x.titulo), ["Notebook Amazon", "Link de outro site"]);
  assertEquals(o[0].preco, 3999.9);
  assertEquals(o[0].url, "https://www.amazon.com.br/dp/B0ABCDEFGH");
  assertEquals(o[0].url_afiliado_pronta, "https://www.amazon.com.br/dp/B0ABCDEFGH?tag=meutag-20&linkCode=osi");
  assertEquals(o[1].url_afiliado_pronta, null);   // detailPageURL de domínio estranho é descartado
});

Deno.test("lerBuscaAmazon: pedido de usado não consulta Amazon e lixo vira lista vazia", () => {
  assertEquals(lerBuscaAmazon(respostaAmazon, { ...base, condicao: "USADO" }), []);
  assertEquals(lerBuscaAmazon(null, base), []);
  assertEquals(lerBuscaAmazon({ searchResult: {} }, base), []);
});

Deno.test("foto do produto: só https do CDN da própria loja (http do ML vira https)", () => {
  const ml = lerBuscaML({ results: [
    { id: "MLB1111111111", title: "A", price: 10, permalink: "https://produto.mercadolivre.com.br/a", condition: "new", thumbnail: "http://http2.mlstatic.com/D_123-I.jpg" },
    { id: "MLB2222222222", title: "B", price: 10, permalink: "https://produto.mercadolivre.com.br/b", condition: "new", thumbnail: "https://evil.example.com/x.jpg" },
  ] }, base);
  assertEquals(ml[0].oferta.imagem_url, "https://http2.mlstatic.com/D_123-I.jpg");
  assertEquals(ml[1].oferta.imagem_url, null);

  const am = lerBuscaAmazon({ searchResult: { items: [{
    asin: "B012345678", itemInfo: { title: { displayValue: "T" } },
    offersV2: { listings: [{ price: { money: { amount: 50 } }, condition: { value: "New" } }] },
    images: { primary: { medium: { url: "https://m.media-amazon.com/images/I/abc.jpg" } } },
  }] } }, base);
  assertEquals(am[0].imagem_url, "https://m.media-amazon.com/images/I/abc.jpg");
});
