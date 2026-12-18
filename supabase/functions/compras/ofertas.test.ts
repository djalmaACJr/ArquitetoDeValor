import { assertEquals } from "jsr:@std/assert@1";
import {
  detectarMarketplace, lerNumero, extrairJson, lerRespostaIA, montarLinkAfiliado,
  ordenarOfertas, filtrarPorCriterios, montarPedido, montarPersona, LOJAS, type Oferta, type Criterios,
} from "./ofertas.ts";

Deno.test("detecta o marketplace pelo domínio e subdomínio, sem cair em domínio parecido", () => {
  assertEquals(detectarMarketplace("https://www.amazon.com.br/dp/B0"), "amazon");
  assertEquals(detectarMarketplace("https://produto.mercadolivre.com.br/MLB-123"), "mercadolivre");
  assertEquals(detectarMarketplace("https://www.kabum.com.br/produto/1"), "kabum");
  assertEquals(detectarMarketplace("https://amazon.com.br.golpe.com/x"), null);
  assertEquals(detectarMarketplace("https://naoamazon.com.br/x"), null);
  assertEquals(detectarMarketplace("não é url"), null);
});

Deno.test("lê números em formatos de preço", () => {
  assertEquals(lerNumero(12.5), 12.5);
  assertEquals(lerNumero("R$ 1.234,56"), 1234.56);
  assertEquals(lerNumero("1234.56"), 1234.56);
  assertEquals(lerNumero("1.234.567"), 1234567);
  assertEquals(lerNumero(-3), null);
  assertEquals(lerNumero("grátis"), null);
  assertEquals(lerNumero(null), null);
});

Deno.test("extrai JSON com cerca, com texto em volta e com chaves dentro de strings", () => {
  assertEquals(extrairJson('Aqui:\n```json\n{"a":1}\n```'), { a: 1 });
  assertEquals(extrairJson('texto {"a":"x}y","b":{"c":2}} fim'), { a: "x}y", b: { c: 2 } });
  assertEquals(extrairJson("sem json"), null);
});

Deno.test("resposta da IA: descarta sem https/título, duplicadas e URL com senha", () => {
  const r = lerRespostaIA(JSON.stringify({
    resumo: "Achei 2.",
    ofertas: [
      { titulo: "A", url: "https://www.amazon.com.br/dp/1", preco: "R$ 100,00", frete: 0, prazo_dias: 3 },
      { titulo: "A de novo", url: "https://www.amazon.com.br/dp/1", preco: 90 },
      { titulo: "B", url: "http://loja.com/b", preco: 50 },
      { titulo: "C", url: "javascript:alert(1)", preco: 50 },
      { titulo: "D", url: "https://user:senha@loja.com/d", preco: 50 },
      { titulo: "", url: "https://loja.com/e", preco: 50 },
      { titulo: "F", url: "https://loja.com/f", preco: "abc", prazo_dias: 9999 },
    ],
  }));
  assertEquals(r.resumo, "Achei 2.");
  assertEquals(r.ofertas.map((o) => o.titulo), ["A", "F"]);
  assertEquals(r.ofertas[0].preco, 100);
  assertEquals(r.ofertas[1].preco, null);
  assertEquals(r.ofertas[1].prazo_dias, null);
});

Deno.test("link de afiliado: modelo, & quando já há parâmetros, e recusas", () => {
  const cfg = { marketplace: "amazon", identificador: "meu-20", modelo_link: "{url}?tag={id}", ativo: true, peso: 5 };
  assertEquals(montarLinkAfiliado(cfg, "https://www.amazon.com.br/dp/B0"), "https://www.amazon.com.br/dp/B0?tag=meu-20");
  assertEquals(montarLinkAfiliado(cfg, "https://www.amazon.com.br/dp/B0?th=1"), "https://www.amazon.com.br/dp/B0?th=1&tag=meu-20");
  assertEquals(montarLinkAfiliado({ ...cfg, ativo: false }, "https://x.com/p"), null);
  assertEquals(montarLinkAfiliado({ ...cfg, identificador: null }, "https://x.com/p"), null);
  assertEquals(montarLinkAfiliado({ ...cfg, modelo_link: null }, "https://x.com/p"), null);
  assertEquals(montarLinkAfiliado(null, "https://x.com/p"), null);
});

const o = (titulo: string, preco: number | null, frete: number | null, prazo: number | null, marketplace: string | null = null) =>
  ({ titulo, loja: null, url: "https://x.com/" + titulo, preco, frete, prazo_dias: prazo, observacao: null, marketplace }) as Oferta & { marketplace: string | null };

Deno.test("ordenação por preço total, por prazo e equilíbrio; sem preço vai para o fim", () => {
  const lista = [o("caro-rapido", 120, 0, 1), o("barato-lento", 100, 10, 20), o("sem-preco", null, null, 2), o("meio", 105, 5, 5)];
  const sem = new Map<string, number>();
  assertEquals(ordenarOfertas(lista, "PRECO", sem).map((x) => x.titulo), ["barato-lento", "meio", "caro-rapido", "sem-preco"]);
  assertEquals(ordenarOfertas(lista, "PRAZO", sem).map((x) => x.titulo), ["caro-rapido", "sem-preco", "meio", "barato-lento"].filter((t) => t !== "sem-preco").concat(["sem-preco"]));
  assertEquals(ordenarOfertas(lista, "EQUILIBRIO", sem)[0].titulo, "meio");
});

Deno.test("peso do marketplace só desempata ofertas parecidas", () => {
  const lista = [o("a", 100, 0, null, "amazon"), o("b", 101, 0, null, "shopee")];
  const pesos = new Map([["shopee", 10], ["amazon", 1]]);
  assertEquals(ordenarOfertas(lista, "PRECO", pesos)[0].titulo, "b"); // 1% de diferença: o peso decide
  const longe = [o("a", 100, 0, null, "amazon"), o("b", 130, 0, null, "shopee")];
  assertEquals(ordenarOfertas(longe, "PRECO", pesos)[0].titulo, "a"); // 30% de diferença: o preço manda
});

Deno.test("filtra pelo que o usuário pediu", () => {
  const c: Criterios = { produto: "x", condicao: "NOVO", prioridade: "PRECO", preco_max: 100, prazo_max_dias: 7 };
  const r = filtrarPorCriterios([o("ok", 90, 0, 5), o("caro", 120, 0, 5), o("lento", 90, 0, 15), o("sem-dados", null, null, null)], c);
  assertEquals(r.map((x) => x.titulo), ["ok", "sem-dados"]);
});

Deno.test("o pedido para a IA leva só CEP/cidade/UF", () => {
  const p = montarPedido({ produto: "Notebook", condicao: "NOVO", prioridade: "EQUILIBRIO", preco_max: 3000 },
    { cep: "40015970", cidade: "Salvador", uf: "BA" });
  assertEquals(p.includes("Salvador/BA, CEP 40015-970"), true);
  assertEquals(p.includes("até R$ 3000,00"), true);
});

Deno.test("lerRespostaIA: imagem só quando for https", () => {
  const r = lerRespostaIA(JSON.stringify({ ofertas: [
    { titulo: "A", url: "https://loja.com/a", imagem: "https://cdn.loja.com/a.jpg" },
    { titulo: "B", url: "https://loja.com/b", imagem: "http://cdn.loja.com/b.jpg" },
    { titulo: "C", url: "https://loja.com/c", imagem: "javascript:alert(1)" },
  ] }));
  assertEquals(r.ofertas.map((o) => o.imagem_url), ["https://cdn.loja.com/a.jpg", null, null]);
});

Deno.test("montarPersona: com lojas escolhidas, pesquisa SOMENTE nelas", () => {
  const amazon = LOJAS.filter((l) => l.slug === "amazon");
  assertEquals(montarPersona(amazon, true).includes("SOMENTE nestas lojas: Amazon"), true);
  assertEquals(montarPersona(amazon).includes("Dê preferência"), true);
});
