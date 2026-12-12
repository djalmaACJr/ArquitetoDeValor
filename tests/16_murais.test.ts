// ============================================================
// Arquiteto de Valor — Testes automatizados
// tests/16_murais.test.ts
//
// Cobre critérios de aceite: CA-MUR01 a CA-MUR31
// Módulo "Murais": notas estilo post-it em quadros kanban
// (murais → colunas → notas). 100% pessoal, sem usuários agregados.
// ============================================================

import { api, apiSemAuth, clienteServiceRole } from "./setup";

let contaId:     string;
let categoriaId: string;
let objetivoId:  string;
let txId:        string;
let ativoId:     string;
/** Só preenchido quando SUPABASE_SERVICE_ROLE_KEY está configurada no .env
 *  (precisa escrever direto em inv_relatorios_fii, tabela compartilhada
 *  sem INSERT para `authenticated`) — os testes de relatorio_id pulam
 *  graciosamente sem ela, mesmo critério de outros helpers em setup.ts. */
let relatorioId: number | null = null;

let muralId:   string;
let colunaId:  string;
let coluna2Id: string;
let notaId:    string;
let nota2Id:   string;

function dataFutura(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toISOString().split("T")[0];
}

async function limparMuraisJest(): Promise<void> {
  const { data } = await api("/murais");
  const todos: any[] = data?.dados ?? [];
  for (const mu of todos.filter((mu: any) => (mu.nome as string)?.startsWith("Jest Mural"))) {
    await api(`/murais/${mu.id}`, "DELETE");
  }
}

describe("Murais — CA-MUR01 a CA-MUR31", () => {

  beforeAll(async () => {
    const { data: contas } = await api("/contas") as { data: { dados: Record<string, unknown>[] } };
    expect(contas.dados.length).toBeGreaterThan(0);
    contaId = (contas.dados[0].conta_id ?? contas.dados[0].id) as string;

    const { data: cats } = await api("/categorias?apenas_pai=true") as { data: { dados: Record<string, unknown>[] } };
    expect(cats.dados.length).toBeGreaterThan(0);
    categoriaId = cats.dados[0].id as string;

    const { data: tx } = await api("/transacoes", "POST", {
      data:         dataFutura(10),
      descricao:    "Jest TX Vinculada Mural",
      valor:        42.00,
      tipo:         "DESPESA",
      status:       "PENDENTE",
      conta_id:     contaId,
      categoria_id: categoriaId,
    }) as { data: Record<string, unknown> };
    txId = tx.id as string;

    const { data: obj } = await api("/objetivos", "POST", {
      tipo:           "PROJETO",
      // Prefixo "Jest OBJ": o DELETE /objetivos do afterAll é só soft-delete,
      // a linha fica — a limpeza prévia (PADRAO_OBJETIVO) a apaga depois.
      nome:           "Jest OBJ Vinculado Mural",
      valor_meta:     1000,
      data_inicio:    dataFutura(0),
      data_fim:       dataFutura(30),
      contas_projeto: [contaId],
    }) as { data: { dados: Record<string, unknown> } };
    objetivoId = obj.dados.id as string;

    const { data: ativo } = await api("/investimentos/ativos", "POST", {
      ticker: "JESTMUR1", nome: "Jest Ativo Vinculado Mural", tipo_ativo: "FII",
    }) as { data: { dados: Record<string, unknown> } };
    ativoId = ativo.dados.id as string;

    const admin = clienteServiceRole();
    if (admin) {
      const { data: rel } = await admin
        .from("inv_relatorios_fii")
        .insert({
          id: 900000000 + Math.floor(Math.random() * 1000000),
          fundo_nome: "Jest Fundo Mural",
          fundo_pregao: "JESTMUR1",
          url_documento: "https://example.com/jest-mural.pdf",
          data_entrega: new Date().toISOString(),
        })
        .select("id")
        .single();
      relatorioId = (rel?.id as number) ?? null;
    }

    await limparMuraisJest();
  });

  afterAll(async () => {
    await limparMuraisJest();
    if (txId)       await api(`/transacoes/${txId}?escopo=SOMENTE_ESTE`, "DELETE");
    if (objetivoId)  await api(`/objetivos/${objetivoId}`, "DELETE");
    if (ativoId)     await api(`/investimentos/ativos/${ativoId}`, "DELETE");
    if (relatorioId) {
      const admin = clienteServiceRole();
      if (admin) await admin.from("inv_relatorios_fii").delete().eq("id", relatorioId);
    }
  });

  // ── CA-MUR01 ──────────────────────────────────────────────
  test("CA-MUR01 — POST /murais cria mural e retorna 201", async () => {
    const { status, data } = await api("/murais", "POST", { nome: "Jest Mural Principal", descricao: "desc" });
    expect(status).toBe(201);
    expect(data.dados).toHaveProperty("id");
    expect(data.dados.nome).toBe("Jest Mural Principal");
    muralId = data.dados.id as string;
  });

  // ── CA-MUR02 ──────────────────────────────────────────────
  test("CA-MUR02 — POST /murais sem nome retorna 400", async () => {
    const { status } = await api("/murais", "POST", { descricao: "sem nome" });
    expect(status).toBe(400);
  });

  // ── CA-MUR03 ──────────────────────────────────────────────
  test("CA-MUR03 — GET /murais lista o mural criado", async () => {
    const { status, data } = await api("/murais");
    expect(status).toBe(200);
    const lista: any[] = data.dados ?? [];
    expect(lista.find((m: any) => m.id === muralId)).toBeDefined();
  });

  // ── CA-MUR04 ──────────────────────────────────────────────
  test("CA-MUR04 — GET /murais/:id retorna detalhe com colunas vazias", async () => {
    const { status, data } = await api(`/murais/${muralId}`);
    expect(status).toBe(200);
    expect(data.dados.id).toBe(muralId);
    expect(Array.isArray(data.dados.colunas)).toBe(true);
    expect(data.dados.colunas.length).toBe(0);
  });

  // ── CA-MUR05 ──────────────────────────────────────────────
  test("CA-MUR05 — GET /murais/:id inexistente retorna 404", async () => {
    const { status } = await api("/murais/00000000-0000-0000-0000-000000000000");
    expect(status).toBe(404);
  });

  // ── CA-MUR06 ──────────────────────────────────────────────
  test("CA-MUR06 — PUT /murais/:id edita nome/descricao", async () => {
    const { status, data } = await api(`/murais/${muralId}`, "PUT", { nome: "Jest Mural Editado" });
    expect(status).toBe(200);
    expect(data.dados.nome).toBe("Jest Mural Editado");
  });

  // ── CA-MUR07 ──────────────────────────────────────────────
  test("CA-MUR07 — POST /murais/:id/colunas cria a 1ª coluna com ordem 0", async () => {
    const { status, data } = await api(`/murais/${muralId}/colunas`, "POST", { nome: "A Fazer" });
    expect(status).toBe(201);
    expect(data.dados.ordem).toBe(0);
    colunaId = data.dados.id as string;
  });

  // ── CA-MUR08 ──────────────────────────────────────────────
  test("CA-MUR08 — POST /murais/:id/colunas cria a 2ª coluna com ordem 1", async () => {
    const { status, data } = await api(`/murais/${muralId}/colunas`, "POST", { nome: "Feito", cor: "#22c55e" });
    expect(status).toBe(201);
    expect(data.dados.ordem).toBe(1);
    coluna2Id = data.dados.id as string;
  });

  // ── CA-MUR09 ──────────────────────────────────────────────
  test("CA-MUR09 — POST /murais/:id/colunas com cor inválida retorna 400", async () => {
    const { status } = await api(`/murais/${muralId}/colunas`, "POST", { nome: "X", cor: "vermelho" });
    expect(status).toBe(400);
  });

  // ── CA-MUR10 ──────────────────────────────────────────────
  test("CA-MUR10 — POST /murais/:id/colunas em mural de outro contexto (inexistente) retorna 404", async () => {
    const { status } = await api("/murais/00000000-0000-0000-0000-000000000000/colunas", "POST", { nome: "X" });
    expect(status).toBe(404);
  });

  // ── CA-MUR11 ──────────────────────────────────────────────
  test("CA-MUR11 — PUT /murais/colunas/:id edita nome e cor", async () => {
    const { status, data } = await api(`/murais/colunas/${colunaId}`, "PUT", { nome: "A Fazer (editado)", cor: "#3b82f6" });
    expect(status).toBe(200);
    expect(data.dados.nome).toBe("A Fazer (editado)");
    expect(data.dados.cor).toBe("#3b82f6");
  });

  // ── CA-MUR12 ──────────────────────────────────────────────
  test("CA-MUR12 — POST /murais/colunas/:id/notas com texto vazio retorna 400", async () => {
    const { status } = await api(`/murais/colunas/${colunaId}/notas`, "POST", { texto: "  " });
    expect(status).toBe(400);
  });

  // ── CA-MUR13 ──────────────────────────────────────────────
  test("CA-MUR13 — POST /murais/colunas/:id/notas com transacao_id inexistente retorna 404", async () => {
    const { status } = await api(`/murais/colunas/${colunaId}/notas`, "POST", {
      texto: "nota com vínculo inválido",
      transacao_id: "00000000-0000-0000-0000-000000000000",
    });
    expect(status).toBe(404);
  });

  // ── CA-MUR14 ──────────────────────────────────────────────
  test("CA-MUR14 — POST /murais/colunas/:id/notas cria nota com cor default e ordem 0", async () => {
    const { status, data } = await api(`/murais/colunas/${colunaId}/notas`, "POST", { texto: "Jest Nota 1" });
    expect(status).toBe(201);
    expect(data.dados.cor).toBe("#fef08a");
    expect(data.dados.ordem).toBe(0);
    notaId = data.dados.id as string;
  });

  // ── CA-MUR15 ──────────────────────────────────────────────
  test("CA-MUR15 — POST /murais/colunas/:id/notas aceita transacao_id e objetivo_id juntos", async () => {
    const { status, data } = await api(`/murais/colunas/${colunaId}/notas`, "POST", {
      texto: "Jest Nota 2 — com vínculos",
      transacao_id: txId,
      objetivo_id: objetivoId,
      prazo: dataFutura(5),
      cor: "#fca5a5",
    });
    expect(status).toBe(201);
    expect(data.dados.transacao_id).toBe(txId);
    expect(data.dados.objetivo_id).toBe(objetivoId);
    expect(data.dados.ordem).toBe(1);
    nota2Id = data.dados.id as string;
  });

  // ── CA-MUR16 ──────────────────────────────────────────────
  test("CA-MUR16 — PUT /murais/notas/:id edita texto/cor/prazo", async () => {
    const { status, data } = await api(`/murais/notas/${notaId}`, "PUT", {
      texto: "Jest Nota 1 (editada)",
      cor: "#86efac",
    });
    expect(status).toBe(200);
    expect(data.dados.texto).toBe("Jest Nota 1 (editada)");
    expect(data.dados.cor).toBe("#86efac");
  });

  // ── CA-MUR17 ──────────────────────────────────────────────
  test("CA-MUR17 — PUT /murais/notas/:id com texto vazio retorna 400", async () => {
    const { status } = await api(`/murais/notas/${notaId}`, "PUT", { texto: "" });
    expect(status).toBe(400);
  });

  // ── CA-MUR18 ──────────────────────────────────────────────
  test("CA-MUR18 — GET /murais/:id retorna colunas com notas aninhadas", async () => {
    const { status, data } = await api(`/murais/${muralId}`);
    expect(status).toBe(200);
    const col1 = data.dados.colunas.find((c: any) => c.id === colunaId);
    expect(col1).toBeDefined();
    expect(col1.notas.length).toBe(2);
    expect(col1.notas.map((n: any) => n.id)).toEqual(expect.arrayContaining([notaId, nota2Id]));
  });

  // ── CA-MUR19 ──────────────────────────────────────────────
  test("CA-MUR19 — PUT /murais/notas/:id/mover move nota para a 2ª coluna", async () => {
    const { status } = await api(`/murais/notas/${notaId}`, "PUT", { }); // no-op, garante id válido
    expect(status).toBe(200);

    const { status: stMover } = await api(`/murais/notas/${notaId}/mover`, "PUT", {
      coluna_id: coluna2Id,
      ordem: 0,
    });
    expect(stMover).toBe(200);

    const { data } = await api(`/murais/${muralId}`);
    const colDestino = data.dados.colunas.find((c: any) => c.id === coluna2Id);
    const colOrigem  = data.dados.colunas.find((c: any) => c.id === colunaId);
    expect(colDestino.notas.map((n: any) => n.id)).toContain(notaId);
    expect(colOrigem.notas.map((n: any) => n.id)).not.toContain(notaId);
    // A nota que ficou na coluna de origem (nota2) deve ter sido renumerada para ordem 0.
    expect(colOrigem.notas.find((n: any) => n.id === nota2Id)?.ordem).toBe(0);
  });

  // ── CA-MUR20 ──────────────────────────────────────────────
  test("CA-MUR20 — PUT /murais/notas/:id/mover com coluna_id inexistente retorna 404", async () => {
    const { status } = await api(`/murais/notas/${notaId}/mover`, "PUT", {
      coluna_id: "00000000-0000-0000-0000-000000000000",
      ordem: 0,
    });
    expect(status).toBe(404);
  });

  // ── CA-MUR21 ──────────────────────────────────────────────
  test("CA-MUR21 — PUT /murais/:id/colunas/ordem reordena as colunas", async () => {
    const { status } = await api(`/murais/${muralId}/colunas/ordem`, "PUT", {
      ordem: [coluna2Id, colunaId],
    });
    expect(status).toBe(200);

    const { data } = await api(`/murais/${muralId}`);
    const ordenadas = [...data.dados.colunas].sort((a: any, b: any) => a.ordem - b.ordem);
    expect(ordenadas[0].id).toBe(coluna2Id);
    expect(ordenadas[1].id).toBe(colunaId);
  });

  // ── CA-MUR22 ──────────────────────────────────────────────
  test("CA-MUR22 — PUT /murais/:id/colunas/ordem com array incompleto retorna erro", async () => {
    const { status } = await api(`/murais/${muralId}/colunas/ordem`, "PUT", {
      ordem: [colunaId], // falta coluna2Id
    });
    expect(status).toBeGreaterThanOrEqual(400);
  });

  // ── CA-MUR23 ──────────────────────────────────────────────
  test("CA-MUR23 — POST /murais/colunas/:id/notas com ativo_id inexistente retorna 404", async () => {
    const { status } = await api(`/murais/colunas/${colunaId}/notas`, "POST", {
      texto: "nota com ativo inválido",
      ativo_id: "00000000-0000-0000-0000-000000000000",
    });
    expect(status).toBe(404);
  });

  // ── CA-MUR24 ──────────────────────────────────────────────
  test("CA-MUR24 — POST /murais/colunas/:id/notas com relatorio_id inexistente retorna 404", async () => {
    const { status } = await api(`/murais/colunas/${colunaId}/notas`, "POST", {
      texto: "nota com relatório inválido",
      relatorio_id: 999999999,
    });
    expect(status).toBe(404);
  });

  // ── CA-MUR25 ──────────────────────────────────────────────
  test("CA-MUR25 — POST /murais/colunas/:id/notas aceita ativo_id e relatorio_id válidos", async () => {
    const { status, data } = await api(`/murais/colunas/${colunaId}/notas`, "POST", {
      texto: "Jest Nota — mural B3",
      ativo_id: ativoId,
      relatorio_id: relatorioId,
    });
    expect(status).toBe(201);
    expect(data.dados.ativo_id).toBe(ativoId);
    if (relatorioId) expect(data.dados.relatorio_id).toBe(relatorioId);
    await api(`/murais/notas/${data.dados.id}`, "DELETE");
  });

  // ── CA-MUR26 ──────────────────────────────────────────────
  test("CA-MUR26 — DELETE /murais/notas/:id exclui a nota", async () => {
    const { status } = await api(`/murais/notas/${nota2Id}`, "DELETE");
    expect(status).toBe(200);

    const { data } = await api(`/murais/${muralId}`);
    const todasNotas = data.dados.colunas.flatMap((c: any) => c.notas.map((n: any) => n.id));
    expect(todasNotas).not.toContain(nota2Id);
  });

  // ── CA-MUR27 ──────────────────────────────────────────────
  test("CA-MUR27 — DELETE /murais/:id exclui mural com colunas/notas em cascata", async () => {
    const { status } = await api(`/murais/${muralId}`, "DELETE");
    expect(status).toBe(200);

    const { status: stGet } = await api(`/murais/${muralId}`);
    expect(stGet).toBe(404);

    // Coluna e nota remanescente não devem mais existir (cascade).
    const { status: stColuna } = await api(`/murais/colunas/${colunaId}`, "PUT", { nome: "x" });
    expect(stColuna).toBe(404);
    const { status: stNota } = await api(`/murais/notas/${notaId}`, "PUT", { texto: "x" });
    expect(stNota).toBe(404);

    muralId = ""; // evita double-delete no afterAll
  });

  // ── CA-MUR28..30 — GET /murais/notas (listagem direta por vínculo) ──
  // Alimenta a exibição "Notas" na própria página do ativo/objetivo
  // (DetalheInvestimentoPage/ObjetivoDetalhe via NotasVinculadas.tsx),
  // sem precisar abrir o mural "B3"/"Objetivos".
  test("CA-MUR28 — GET /murais/notas sem nenhum filtro retorna 400", async () => {
    const { status } = await api("/murais/notas");
    expect(status).toBe(400);
  });

  test("CA-MUR29 — GET /murais/notas?ativo_id=&objetivo_id= lista a nota vinculada aos dois", async () => {
    const { data: mu } = await api("/murais", "POST", { nome: "Jest Mural Notas Vinculadas" }) as { data: { dados: Record<string, unknown> } };
    const muId = mu.dados.id as string;
    const { data: col } = await api(`/murais/${muId}/colunas`, "POST", { nome: "Notas" }) as { data: { dados: Record<string, unknown> } };
    const { data: nota } = await api(`/murais/colunas/${col.dados.id as string}/notas`, "POST", {
      texto: "Jest Nota — listagem por vínculo",
      ativo_id: ativoId,
      objetivo_id: objetivoId,
    }) as { data: { dados: Record<string, unknown> } };
    const novaNotaId = nota.dados.id as string;

    const { status: stAtivo, data: dAtivo } = await api(`/murais/notas?ativo_id=${ativoId}`);
    expect(stAtivo).toBe(200);
    expect((dAtivo.dados ?? []).map((n: any) => n.id)).toContain(novaNotaId);

    const { status: stObjetivo, data: dObjetivo } = await api(`/murais/notas?objetivo_id=${objetivoId}`);
    expect(stObjetivo).toBe(200);
    expect((dObjetivo.dados ?? []).map((n: any) => n.id)).toContain(novaNotaId);

    await api(`/murais/${muId}`, "DELETE");
  });

  test("CA-MUR30 — GET /murais/notas sem autenticação retorna 401", async () => {
    const { status } = await apiSemAuth(`/murais/notas?ativo_id=${ativoId}`);
    expect(status).toBe(401);
  });

  // ── CA-MUR31 (sem autenticação) ──────────────────────────
  test("CA-MUR31 — POST /murais sem autenticação retorna 401", async () => {
    const { status } = await apiSemAuth("/murais", "POST", { nome: "sem auth" });
    expect(status).toBe(401);
  });
});
