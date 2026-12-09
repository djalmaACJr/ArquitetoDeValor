// Validação de POST /investimentos/cron-report (rotaCronReport). Só cobre os
// caminhos que respondem ANTES de gravar em cron_execucoes (secret, método,
// corpo, whitelist de job, tamanho do resumo) — nenhum deles toca o banco.
import { rotaCronReport } from "./admin.ts";

const SECRET = "segredo-de-teste";
Deno.env.set("BACKUP_REPORT_SECRET", SECRET);

const igual = (a: unknown, b: unknown) => { if (a !== b) throw new Error(`${a} != ${b}`); };

function req(corpo: unknown, opts: { secret?: string | null; method?: string } = {}): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.secret !== null) headers["x-cron-secret"] = opts.secret ?? SECRET;
  return new Request("http://localhost/investimentos/cron-report", {
    method: opts.method ?? "POST",
    headers,
    body: opts.method === "GET" ? undefined : (typeof corpo === "string" ? corpo : JSON.stringify(corpo)),
  });
}

Deno.test("cron-report: sem secret ou com secret errado → 401", async () => {
  igual((await rotaCronReport(req({ job_nome: "backup-db", status: "sucesso" }, { secret: null }))).status, 401);
  igual((await rotaCronReport(req({ job_nome: "backup-db", status: "sucesso" }, { secret: "errado" }))).status, 401);
});

Deno.test("cron-report: método diferente de POST → 405", async () => {
  igual((await rotaCronReport(req({}, { method: "GET" }))).status, 405);
});

Deno.test("cron-report: corpo inválido ou incompleto → 400", async () => {
  igual((await rotaCronReport(req("não é json"))).status, 400);
  igual((await rotaCronReport(req({ status: "sucesso" }))).status, 400);
  igual((await rotaCronReport(req({ job_nome: "backup-db", status: "talvez" }))).status, 400);
});

Deno.test("cron-report: job fora da whitelist (ex.: job interno) → 400", async () => {
  const r = await rotaCronReport(req({ job_nome: "snapshot-diario", status: "erro", erro: "forjado" }));
  igual(r.status, 400);
});

Deno.test("cron-report: resumo acima do limite → 400", async () => {
  const r = await rotaCronReport(req({ job_nome: "backup-db", status: "sucesso", resumo: { lixo: "x".repeat(5000) } }));
  igual(r.status, 400);
});

// ── POST /investimentos/backup-disparar ──────────────────────────────────────
import { rotaBackupDisparar } from "./admin.ts";
import type { Db } from "./shared.ts";

// Db falso: só o que a rota usa (from("usuarios").select().eq().maybeSingle()).
function dbFalso(admin: boolean | null): Db {
  const cadeia = { select: () => cadeia, eq: () => cadeia, maybeSingle: () => Promise.resolve({ data: admin === null ? null : { admin }, error: null }) };
  return { from: () => cadeia } as unknown as Db;
}

async function comFetch(
  respostas: { status: number; corpo?: unknown }[],
  fn: (chamadas: { url: string; method: string }[]) => Promise<void>,
) {
  const original = globalThis.fetch;
  const chamadas: { url: string; method: string }[] = [];
  let i = 0;
  globalThis.fetch = ((url: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(url), method: init?.method ?? "GET" });
    const r = respostas[Math.min(i++, respostas.length - 1)];
    return Promise.resolve(new Response(r.corpo === undefined ? null : JSON.stringify(r.corpo), { status: r.status }));
  }) as typeof fetch;
  try { await fn(chamadas); } finally { globalThis.fetch = original; }
}

Deno.test("backup-disparar: só POST e só admin", async () => {
  igual((await rotaBackupDisparar(dbFalso(true), "GET", "u1")).status, 405);
  igual((await rotaBackupDisparar(dbFalso(false), "POST", "u1")).status, 403);
  igual((await rotaBackupDisparar(dbFalso(null), "POST", "u1")).status, 403);
});

Deno.test("backup-disparar: sem GITHUB_DISPATCH_TOKEN → 503", async () => {
  Deno.env.delete("GITHUB_DISPATCH_TOKEN");
  igual((await rotaBackupDisparar(dbFalso(true), "POST", "u1")).status, 503);
});

Deno.test("backup-disparar: dispara (204) quando não há backup em andamento", async () => {
  Deno.env.set("GITHUB_DISPATCH_TOKEN", "tok");
  await comFetch([{ status: 200, corpo: { workflow_runs: [{ status: "completed" }] } }, { status: 204 }], async (ch) => {
    const r = await rotaBackupDisparar(dbFalso(true), "POST", "u1");
    igual(r.status, 200);
    igual(ch.length, 2);
    igual(ch[1].method, "POST");
    igual(ch[1].url.endsWith("/actions/workflows/backup-db.yml/dispatches"), true);
  });
});

Deno.test("backup-disparar: backup já em andamento → 409 sem disparar", async () => {
  Deno.env.set("GITHUB_DISPATCH_TOKEN", "tok");
  await comFetch([{ status: 200, corpo: { workflow_runs: [{ status: "in_progress" }] } }], async (ch) => {
    igual((await rotaBackupDisparar(dbFalso(true), "POST", "u1")).status, 409);
    igual(ch.length, 1);
  });
});

Deno.test("backup-disparar: GitHub recusa (token sem permissão) → 502", async () => {
  Deno.env.set("GITHUB_DISPATCH_TOKEN", "tok");
  await comFetch([{ status: 200, corpo: { workflow_runs: [] } }, { status: 403 }], async () => {
    igual((await rotaBackupDisparar(dbFalso(true), "POST", "u1")).status, 502);
  });
});
