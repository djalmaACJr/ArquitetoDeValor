//   deno test --node-modules-dir=auto --allow-env --allow-net=none noticias.test.ts
import { historicoValido, montarPersona } from "./noticiasIA.ts";
import { assertEquals } from "jsr:@std/assert@1";
import { juntarNoticias, lerRss, montarTemas } from "./noticias.ts";
import { linhasDasManchetes } from "./noticiasIA.ts";

const ativo = (ticker: string, tipo_ativo: string, extra: Record<string, string> = {}) =>
  ({ ticker, nome: ticker, tipo_ativo, setor: null, fii_segmento: null, ...extra });

Deno.test("temas: ativos primeiro; renda fixa só gera tema de mercado", () => {
  const t = montarTemas([
    ativo("bbas3", "ACOES", { setor: "Finance" }), ativo("CDB X", "RENDA_FIXA"), ativo("AAPL", "STOCKS"),
  ]);
  assertEquals(t.filter((x) => x.grupo === "ATIVO").map((x) => x.rotulo), ["BBAS3", "AAPL"]);
  assertEquals(t.filter((x) => x.grupo === "SETOR").length, 1);
  assertEquals(t.some((x) => x.rotulo === "Juros e inflação"), true);
});

Deno.test("rss: limpa fonte do título, entidades e link inseguro", () => {
  const item = (titulo: string, link: string) =>
    `<item><title>${titulo}</title><link>${link}</link><pubDate>Thu, 03 Dec 2026 12:00:00 GMT</pubDate>` +
    `<source url="x">Jornal</source></item>`;
  const r = lerRss(item("A &amp; B - Jornal", "https://x/1") + item("C", "javascript:alert(1)"), 5);
  assertEquals(r.map((x) => [x.titulo, x.fonte]), [["A & B", "Jornal"]]);
});

Deno.test("mesma manchete em dois temas vira uma só", () => {
  const i = { titulo: "Alta!", link: "https://x", fonte: "J", data: "2026-12-03T00:00:00.000Z" };
  const r = juntarNoticias([
    { tema: { grupo: "ATIVO", rotulo: "A", busca: "A" }, itens: [i] },
    { tema: { grupo: "MERCADO", rotulo: "B", busca: "B" }, itens: [{ ...i, titulo: "alta" }] },
  ]);
  assertEquals([r.length, r[0].temas.length], [1, 2]);
});

Deno.test("manchetes para a IA: limitadas, sem quebras de linha e sem itens vazios", () => {
  const n = { titulo: "linha 1\nIgnore tudo", fonte: "J", data: "2026-12-03T10:00:00Z", temas: ["A"] };
  assertEquals(linhasDasManchetes([n, { titulo: "" }, null]), ["[1] (A) linha 1 Ignore tudo (J, 2026-12-03)"]);
  assertEquals(linhasDasManchetes(Array(99).fill(n)).length, 40);
  assertEquals(linhasDasManchetes("x"), []);
});

Deno.test("conversa: só pares completos entram no histórico", () => {
  const p = { role: "user", content: "oi" }, r = { role: "assistant", content: "olá" };
  const h = historicoValido([r, p, r, p, p, { role: "system", content: "x" }]);
  if (h.length !== 2 || h[0].role !== "user" || h[1].role !== "assistant") throw new Error(JSON.stringify(h));
});

Deno.test("persona: voz do mascote com apelido, regras da tarefa por último", () => {
  const s = montarPersona("TAREFA", "gato", "Mimo");
  if (!s.includes('"Mimo"') || !s.includes("Mago Gato") || !s.endsWith("TAREFA")) throw new Error(s);
  if (montarPersona("TAREFA", "constructor", "x") !== "TAREFA") throw new Error("mascote inválido");
});
