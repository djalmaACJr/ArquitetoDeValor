import { montarLote } from "./lote.ts";

const usuarios = [39, 34, 24, 2, 2].map((ativos, i) => ({ userId: `u${i}`, ativos }));
const igual = (a: unknown, b: unknown) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`);
};

Deno.test("montarLote corta pela soma de ativos", () => {
  igual(montarLote(usuarios, 0, 40), ["u0"]);
  igual(montarLote(usuarios, 2, 40), ["u2", "u3", "u4"]);
});

Deno.test("montarLote leva ao menos um usuário e termina no fim da lista", () => {
  igual(montarLote(usuarios, 0, 10), ["u0"]);
  igual(montarLote(usuarios, 5, 40), []);
});
