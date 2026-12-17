// ============================================================
// Arquiteto de Valor — Edge Function: agenda_externas v1
// Agendas do Google / Outlook / Hotmail vistas dentro da Agenda (só leitura),
// por endereço ICS que o próprio usuário cola. CRUD + GET /eventos, que busca
// os arquivos no servidor (CORS) e devolve o texto .ics; o frontend interpreta
// com lib/ics.ts. A `url` é credencial: nunca vai para log. Módulo 100%
// pessoal — sem resolverContexto/usuários agregados.
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import {
  json, erro, db, autenticar, verificarExistencia, corsPreFlight, comOrigem, type Db,
} from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import { normalizarUrl, validarUrlExterna, ipPrivado } from "./destino.ts";

const LIMITE_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS   = 12_000;
const CACHE_MS     = 5 * 60_000;
const MAX_AGENDAS  = 10;
const cache = new Map<string, { em: number; ics: string }>();

function validar(body: Record<string, unknown>, campos: Record<string, unknown>, criando: boolean): string | null {
  if (criando || body.nome !== undefined) {
    const nome = typeof body.nome === "string" ? body.nome.trim() : "";
    if (!nome) return "nome é obrigatório";
    if (nome.length > 80) return "nome deve ter no máximo 80 caracteres";
    campos.nome = nome;
  }
  if (criando || body.url !== undefined) {
    if (typeof body.url !== "string" || !body.url.trim()) return "endereço da agenda é obrigatório";
    const url = normalizarUrl(body.url);
    const e = validarUrlExterna(url);
    if (e) return e;
    campos.url = url;
  }
  if (body.cor !== undefined) {
    if (typeof body.cor !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(body.cor)) return "cor deve estar no formato #RRGGBB";
    campos.cor = body.cor;
  }
  if (body.ativo !== undefined) {
    if (typeof body.ativo !== "boolean") return "ativo deve ser verdadeiro ou falso";
    campos.ativo = body.ativo;
  }
  return null;
}

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const partes = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx    = partes.indexOf("agenda_externas");
  const id     = idx >= 0 ? partes[idx + 1] ?? null : null;
  const m      = req.method;
  const c      = db(req);

  try {
    if (!id) {
      if (m === "GET")  return await listar(c, userId);
      if (m === "POST") return await criar(c, await req.json().catch(() => ({})), userId);
      return erro("Método não suportado", 405);
    }
    if (id === "eventos" && m === "GET") return await eventos(c, userId);
    if (m === "PUT")    return await editar(c, id, await req.json().catch(() => ({})), userId);
    if (m === "DELETE") return await excluir(c, id, userId);
    return erro("Método não suportado", 405);
  } catch (e) {
    logError("Handler principal agenda_externas", e);
    return erro("Erro interno", 500);
  }
}));

async function listar(c: Db, userId: string) {
  const { data, error } = await c.from("agenda_externas").select("*").eq("user_id", userId)
    .order("criado_em", { ascending: true });
  if (error) return erro(error.message, 500);
  return json({ dados: data ?? [] });
}

async function criar(c: Db, body: Record<string, unknown>, userId: string) {
  const campos: Record<string, unknown> = {};
  const err = validar(body, campos, true);
  if (err) return erro(err);
  const { count } = await c.from("agenda_externas").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if ((count ?? 0) >= MAX_AGENDAS) return erro(`Limite de ${MAX_AGENDAS} agendas externas`);
  const { data, error } = await c.from("agenda_externas").insert({ user_id: userId, ...campos }).select().single();
  if (error) return erro(error.message, 500);
  return json({ dados: data }, 201);
}

async function editar(c: Db, id: string, body: Record<string, unknown>, userId: string) {
  const naoEncontrado = await verificarExistencia(c, "agenda_externas", id, "Agenda não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;
  const campos: Record<string, unknown> = {};
  const err = validar(body, campos, false);
  if (err) return erro(err);
  if (Object.keys(campos).length === 0) return erro("Nenhum campo enviado para atualização");
  const { data, error } = await c.from("agenda_externas").update(campos).eq("id", id).eq("user_id", userId).select().single();
  if (error) return erro(error.message, 500);
  return json({ dados: data });
}

async function excluir(c: Db, id: string, userId: string) {
  const naoEncontrado = await verificarExistencia(c, "agenda_externas", id, "Agenda não encontrada", userId);
  if (naoEncontrado) return naoEncontrado;
  const { error } = await c.from("agenda_externas").delete().eq("id", id).eq("user_id", userId);
  if (error) return erro(error.message, 500);
  return json({ ok: true });
}

// ── Busca dos arquivos .ics ───────────────────────────────────

async function resolveSeguro(host: string): Promise<boolean> {
  try {
    const ips: string[] = [];
    for (const tipo of ["A", "AAAA"] as const) {
      try { ips.push(...await Deno.resolveDns(host, tipo)); } catch { /* sem registro desse tipo */ }
    }
    return ips.length > 0 && !ips.some(ipPrivado);
  } catch { return false; }
}

/** Busca o .ics seguindo até 3 redirecionamentos, revalidando o destino a cada salto. */
async function buscarIcs(urlInicial: string): Promise<string> {
  let url = urlInicial;
  for (let salto = 0; salto <= 3; salto++) {
    const e = validarUrlExterna(url);
    if (e) throw new Error(e);
    if (!(await resolveSeguro(new URL(url).hostname))) throw new Error("endereço não permitido");
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "Accept": "text/calendar, text/plain;q=0.9, */*;q=0.5", "User-Agent": "ArquitetoDeValor-Agenda/1" },
    });
    if (r.status >= 300 && r.status < 400) {
      const prox = r.headers.get("location");
      if (!prox) throw new Error("redirecionamento inválido");
      url = new URL(prox, url).toString();
      continue;
    }
    if (!r.ok) throw new Error(`a agenda respondeu ${r.status} — confira se o endereço ainda vale`);
    const declarado = Number(r.headers.get("content-length") ?? 0);
    if (declarado > LIMITE_BYTES) throw new Error("arquivo muito grande");
    const leitor = r.body?.getReader();
    if (!leitor) throw new Error("resposta vazia");
    const partes: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.length;
      if (total > LIMITE_BYTES) { await leitor.cancel(); throw new Error("arquivo muito grande"); }
      partes.push(value);
    }
    const texto = new TextDecoder().decode(await new Blob(partes).arrayBuffer());
    if (!texto.includes("BEGIN:VCALENDAR")) throw new Error("o endereço não devolveu uma agenda (.ics)");
    return texto;
  }
  throw new Error("redirecionamentos demais");
}

async function eventos(c: Db, userId: string) {
  const { data, error } = await c.from("agenda_externas").select("id, nome, cor, url")
    .eq("user_id", userId).eq("ativo", true).order("criado_em", { ascending: true });
  if (error) return erro(error.message, 500);
  const agendas = await Promise.all((data ?? []).map(async (a: { id: string; nome: string; cor: string; url: string }) => {
    const base = { id: a.id, nome: a.nome, cor: a.cor };
    const hit = cache.get(a.url);
    if (hit && Date.now() - hit.em < CACHE_MS) return { ...base, ics: hit.ics };
    try {
      const ics = await buscarIcs(a.url);
      cache.set(a.url, { em: Date.now(), ics });
      return { ...base, ics };
    } catch (e) {
      // Nunca loga a url (é a credencial da agenda).
      return { ...base, erro: (e as Error).message ?? "falha ao buscar a agenda" };
    }
  }));
  return json({ dados: agendas });
}
