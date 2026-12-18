// ============================================================
// Arquiteto de Valor — Testes automatizados
// tests/22_compras.test.ts
//
// Assistente de compras (endereços de entrega + pesquisas): CA-CMP01 a CA-CMP12.
// Não chama a IA de verdade (custaria a chave do usuário de teste): cobre CRUD, validação da
// "entrevista", posse e os erros de /executar que acontecem antes da chamada à IA.
// A lógica de ofertas (domínio, link de afiliado, ordenação) tem testes Deno em compras/ofertas.test.ts.
// ============================================================

import { api, apiSemAuth } from "./setup";

const enderecos: string[] = [];
const pesquisas: string[] = [];

describe("Assistente de compras — CA-CMP01 a CA-CMP12", () => {
  afterAll(async () => {
    for (const id of pesquisas) await api(`/compras/pesquisas/${id}`, "DELETE");
    for (const id of enderecos) await api(`/compras/enderecos/${id}`, "DELETE");
  });

  test("CA-CMP01 — sem token → 401", async () => {
    expect((await apiSemAuth("/compras/enderecos")).status).toBe(401);
    expect((await apiSemAuth("/compras/pesquisas")).status).toBe(401);
  });

  test("CA-CMP02 — cria endereço (UF em maiúsculas, CEP só dígitos)", async () => {
    const { status, data } = await api("/compras/enderecos", "POST", {
      apelido: "Jest Casa", cep: "40015-970", cidade: "Salvador", uf: "ba", logradouro: "Rua Teste", numero: "10",
    });
    expect(status).toBe(201);
    expect(data.dados.cep).toBe("40015970");
    expect(data.dados.uf).toBe("BA");
    enderecos.push(data.dados.id);
  });

  test("CA-CMP03 — CEP, UF e apelido inválidos → 400", async () => {
    const base = { apelido: "x", cep: "40015970", cidade: "Salvador", uf: "BA" };
    for (const ruim of [{ cep: "123" }, { uf: "B" }, { apelido: "" }, { cidade: "" }]) {
      const { status } = await api("/compras/enderecos", "POST", { ...base, ...ruim });
      expect(status).toBe(400);
    }
  });

  test("CA-CMP04 — só um endereço principal por usuário", async () => {
    const { status, data } = await api("/compras/enderecos", "POST", {
      apelido: "Jest Trabalho", cep: "01310100", cidade: "São Paulo", uf: "SP", principal: true,
    });
    expect(status).toBe(201);
    enderecos.push(data.dados.id);
    const { data: lista } = await api("/compras/enderecos");
    const meus = (lista.dados as any[]).filter(e => enderecos.includes(e.id));
    expect(meus.filter(e => e.principal)).toHaveLength(1);
    expect(meus.find(e => e.principal).id).toBe(data.dados.id);
  });

  test("CA-CMP05 — cria pesquisa (entrevista) → PENDENTE, sem ofertas", async () => {
    const { status, data } = await api("/compras/pesquisas", "POST", {
      produto: "Jest notebook", detalhes: "16 GB", preco_max: 4000, condicao: "NOVO", prioridade: "PRECO",
      prazo_max_dias: 7, lojas: ["amazon", "kabum"], endereco_id: enderecos[0],
    });
    expect(status).toBe(201);
    expect(data.dados.status).toBe("PENDENTE");
    expect(data.dados.titulo).toBe("Jest notebook");
    expect(data.dados.resultados).toEqual([]);
    pesquisas.push(data.dados.id);
  });

  test("CA-CMP06 — entrevista inválida → 400", async () => {
    const base = { produto: "x", endereco_id: enderecos[0] };
    const ruins = [
      { produto: "" }, { preco_min: 500, preco_max: 100 }, { prioridade: "BARATO" }, { condicao: "RARO" },
      { lojas: ["lojaqualquer"] }, { prazo_max_dias: 500 }, { preco_max: -1 }, { endereco_id: undefined },
    ];
    for (const ruim of ruins) {
      const { status } = await api("/compras/pesquisas", "POST", { ...base, ...ruim });
      expect(status).toBe(400);
    }
  });

  test("CA-CMP07 — endereço que não é seu / não existe → 404", async () => {
    const { status } = await api("/compras/pesquisas", "POST", { produto: "x", endereco_id: "00000000-0000-4000-8000-000000000000" });
    expect(status).toBe(404);
  });

  test("CA-CMP08 — lista traz a pesquisa com as ofertas (vazias)", async () => {
    const { status, data } = await api("/compras/pesquisas");
    expect(status).toBe(200);
    const p = (data.dados as any[]).find(x => x.id === pesquisas[0]);
    expect(p).toBeTruthy();
    expect(Array.isArray(p.resultados)).toBe(true);
  });

  test("CA-CMP09 — executar pesquisa inexistente → 404; sem endereço → 400 (antes de gastar a IA)", async () => {
    expect((await api("/compras/pesquisas/00000000-0000-4000-8000-000000000000/executar", "POST")).status).toBe(404);
    const { data: novoEnd } = await api("/compras/enderecos", "POST", { apelido: "Jest Temp", cep: "20040020", cidade: "Rio", uf: "RJ" });
    const { data: nova } = await api("/compras/pesquisas", "POST", { produto: "Jest sem endereço", endereco_id: novoEnd.dados.id });
    pesquisas.push(nova.dados.id);
    expect((await api(`/compras/enderecos/${novoEnd.dados.id}`, "DELETE")).status).toBe(200);
    const { status, data } = await api(`/compras/pesquisas/${nova.dados.id}/executar`, "POST");
    expect(status).toBe(400);
    expect(String(data.erro)).toMatch(/endereço/i);
  });

  test("CA-CMP11 — GET /compras/fontes diz quais fontes estão disponíveis (e exige login)", async () => {
    expect((await apiSemAuth("/compras/fontes")).status).toBe(401);
    const { status, data } = await api("/compras/fontes");
    expect(status).toBe(200);
    expect(typeof data.dados.mercadolivre).toBe("boolean");
    expect(typeof data.dados.amazon).toBe("boolean");
    expect(typeof data.dados.ia).toBe("boolean");
  });

  test("CA-CMP12 — GET /compras/pesquisas/:id/historico: 401 sem login, lista vazia numa pesquisa nova, 404 se não existe", async () => {
    expect((await apiSemAuth(`/compras/pesquisas/${pesquisas[0]}/historico`)).status).toBe(401);
    const { status, data } = await api(`/compras/pesquisas/${pesquisas[0]}/historico`);
    expect(status).toBe(200);
    expect(data.dados).toEqual([]);
    expect((await api("/compras/pesquisas/00000000-0000-0000-0000-000000000000/historico")).status).toBe(404);
  });

  test("CA-CMP10 — exclui pesquisa e endereço; id inválido → 404", async () => {
    expect((await api(`/compras/pesquisas/${pesquisas[0]}`, "DELETE")).status).toBe(200);
    expect((await api(`/compras/pesquisas/${pesquisas[0]}`, "DELETE")).status).toBe(404);
    expect((await api("/compras/pesquisas/nao-e-uuid", "DELETE")).status).toBe(404);
  });
});
