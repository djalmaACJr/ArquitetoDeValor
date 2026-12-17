import {
  autenticar,
  corsPreFlight,
  db,
  erro,
  extrairId,
  json,
  verificarExistencia,
  type Db,
} from "../_shared/utils.ts";
import { comOrigem } from "../_shared/utils.ts";

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  const id     = extrairId(req, "lembretes");
  const m      = req.method;
  const c      = db(req);
  const params = new URL(req.url).searchParams;

  if (m === "GET"    && !id) return listar(c, params, userId);
  if (m === "POST"   && !id) return criar(c, req, userId);
  if (m === "PUT"    &&  id) return editar(c, req, id, userId);
  if (m === "DELETE" &&  id) return excluir(c, id, userId);

  return erro("Método não suportado", 405);
}));

const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const RE_COR  = /^#[0-9a-fA-F]{6}$/;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const REPETICOES = ["DIARIA", "SEMANAL", "MENSAL", "ANUAL"];

// Valida os campos de agenda (hora_inicio/hora_fim/cor/local) — null limpa.
function validarAgenda(body: Record<string, unknown>, campos: Record<string, unknown>, dataBase?: string, criacao = false): string | null {
  for (const k of ["data_fim", "repete_ate"] as const) {
    if (body[k] === undefined) continue;
    if (body[k] !== null && !(typeof body[k] === "string" && RE_DATA.test(body[k] as string)))
      return `${k} inválida: use AAAA-MM-DD`;
    campos[k] = body[k];
  }
  if (body.repete !== undefined) {
    if (body.repete !== null && !REPETICOES.includes(body.repete as string))
      return "repete inválido: use DIARIA | SEMANAL | MENSAL | ANUAL";
    campos.repete = body.repete;
    if (body.repete === null) campos.repete_ate = null; // sem repetição não há "até"
  }
  const df = campos.data_fim as string | null | undefined;
  if (df && dataBase && df <= dataBase) return "data_fim deve ser depois de data";
  const ra = campos.repete_ate as string | null | undefined;
  if (ra && dataBase && ra < dataBase) return "repete_ate deve ser a partir de data";
  for (const k of ["hora_inicio", "hora_fim"] as const) {
    if (body[k] === undefined) continue;
    if (body[k] !== null && !(typeof body[k] === "string" && RE_HORA.test(body[k] as string)))
      return `${k} inválida: use HH:MM`;
    campos[k] = body[k];
  }
  if (body.cor !== undefined) {
    if (body.cor !== null && !(typeof body.cor === "string" && RE_COR.test(body.cor)))
      return "cor inválida: use #RRGGBB";
    campos.cor = body.cor;
  }
  if (body.local !== undefined) {
    if (body.local !== null && (typeof body.local !== "string" || body.local.length > 200))
      return "local deve ter no máximo 200 caracteres";
    campos.local = body.local ? (body.local as string).trim() || null : null;
  }
  const ini = campos.hora_inicio as string | null | undefined;
  const fim = campos.hora_fim as string | null | undefined;
  if (fim && !ini && !criacao && body.hora_inicio === undefined) return null; // checado pelo banco (editar parcial)
  if (fim && !ini) return "hora_fim exige hora_inicio";
  if (fim && ini && fim <= ini && !df) return "hora_fim deve ser depois de hora_inicio";
  return null;
}

// ── GET /lembretes?mes=YYYY-MM ────────────────────────────────
async function listar(
  c: Db,
  params: URLSearchParams,
  userId: string
): Promise<Response> {
  const mes = params.get("mes"); // "YYYY-MM"

  let q = c
    .from("lembretes")
    .select("*")
    .eq("user_id", userId)
    .order("data", { ascending: true })
    .order("criado_em", { ascending: true });

  if (mes) {
    const [ano, m] = mes.split("-").map(Number);
    const inicio = `${ano}-${String(m).padStart(2, "0")}-01`;
    const fimDate = new Date(ano, m, 0);
    const fim = `${ano}-${String(m).padStart(2, "0")}-${String(fimDate.getDate()).padStart(2, "0")}`;
    q = q.gte("data", inicio).lte("data", fim);
  }

  const { data, error } = await q;
  if (error) return erro(error.message, 500);
  return json({ dados: data ?? [] });
}

// ── POST /lembretes ───────────────────────────────────────────
async function criar(
  c: Db,
  req: Request,
  userId: string
): Promise<Response> {
  const body = await req.json().catch(() => ({}));
  const { data, descricao, lancamento_id } = body;
  const agenda: Record<string, unknown> = {};
  const erroAgenda = validarAgenda(body, agenda, typeof data === "string" ? data : undefined, true);
  if (erroAgenda) return erro(erroAgenda);

  if (!data)      return erro("Campo 'data' é obrigatório");
  if (!descricao) return erro("Campo 'descricao' é obrigatório");
  if (descricao.length > 200) return erro("descricao deve ter no máximo 200 caracteres");

  const { data: criado, error } = await c
    .from("lembretes")
    .insert({
      user_id:       userId,
      data,
      descricao:     descricao.trim(),
      lancamento_id: lancamento_id ?? null,
      status:        "PENDENTE",
      ...agenda,
    })
    .select()
    .single();

  if (error) return erro(error.message, 500);
  return json(criado, 201);
}

// ── PUT /lembretes/:id ────────────────────────────────────────
async function editar(
  c: Db,
  req: Request,
  id: string,
  userId: string
): Promise<Response> {
  const existe = await verificarExistencia(c, "lembretes", id, "Lembrete não encontrado", userId);
  if (existe) return existe;

  const body = await req.json().catch(() => ({}));
  const campos: Record<string, unknown> = {};

  if (body.data      !== undefined) campos.data      = body.data;
  if (body.descricao !== undefined) {
    if (body.descricao.length > 200) return erro("descricao deve ter no máximo 200 caracteres");
    campos.descricao = body.descricao.trim();
  }
  if (body.status !== undefined) {
    if (!["PENDENTE", "CONCLUIDO"].includes(body.status))
      return erro("status inválido: use PENDENTE | CONCLUIDO");
    campos.status = body.status;
  }

  const erroAgenda = validarAgenda(body, campos, typeof body.data === "string" ? body.data : undefined);
  if (erroAgenda) return erro(erroAgenda);

  if (Object.keys(campos).length === 0) return erro("Nenhum campo enviado para atualização");

  const { data: atualizado, error } = await c
    .from("lembretes")
    .update(campos)
    .eq("id", id)
    .eq("user_id", userId)
    .select()
    .single();

  if (error) return erro(error.message, 500);
  return json(atualizado);
}

// ── DELETE /lembretes/:id ─────────────────────────────────────
async function excluir(
  c: Db,
  id: string,
  userId: string
): Promise<Response> {
  const existe = await verificarExistencia(c, "lembretes", id, "Lembrete não encontrado", userId);
  if (existe) return existe;

  const { error } = await c
    .from("lembretes")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) return erro(error.message, 500);
  return json({ ok: true });
}
