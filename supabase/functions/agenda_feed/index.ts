// ============================================================
// Arquiteto de Valor — Edge Function: agenda_feed v1
// Assinatura da Agenda no Google Agenda / Outlook (iCalendar).
//
//   GET    /agenda_feed/<token>.ics   PÚBLICO (sem JWT): o link secreto é a credencial.
//   GET    /agenda_feed/link          devolve o link do usuário (ou null)
//   POST   /agenda_feed/link          cria o link (ou troca o token, revogando o anterior)
//   DELETE /agenda_feed/link          desativa o link
//
// Módulo 100% pessoal — nunca honra X-Contexto-User-Id/resolverContexto.
// dbAdmin() (service_role) é necessário só aqui, porque Google/Outlook buscam o
// calendário sem JWT: o usuário vem do token, nunca de um parâmetro do cliente.
// ============================================================
import "@supabase/functions-js/edge-runtime.d.ts";
import {
  json, erro, autenticar, corsPreFlight, comOrigem, dbAdmin,
} from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import { montarIcs, type LembreteIcs } from "./ics.ts";

const RE_TOKEN = /^[0-9a-f]{64}$/;
const LIMITE_EVENTOS = 5000;

function novoToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

function urlDoFeed(token: string): string {
  const base = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
  return `${base}/functions/v1/agenda_feed/${token}.ics`;
}

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const partes = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = partes.indexOf("agenda_feed");
  const recurso = idx >= 0 ? partes[idx + 1] ?? "" : "";

  try {
    // ── Público: o calendário em si ────────────────────────
    if (recurso.endsWith(".ics")) {
      if (req.method !== "GET" && req.method !== "HEAD") return erro("Método não suportado", 405);
      return await servirCalendario(recurso.slice(0, -4));
    }

    // ── Autenticado: gestão do link ────────────────────────
    if (recurso !== "link") return erro("Rota não encontrada", 404);
    const auth = await autenticar(req);
    if (auth instanceof Response) return auth;
    const userId = auth;

    if (req.method === "GET")    return await lerLink(userId);
    if (req.method === "POST")   return await gerarLink(userId);
    if (req.method === "DELETE") return await removerLink(userId);
    return erro("Método não suportado", 405);
  } catch (e) {
    logError("agenda_feed", e);
    return erro("Erro interno", 500);
  }
}));

async function servirCalendario(token: string): Promise<Response> {
  // Token inexistente e token malformado respondem igual: nada a descobrir.
  const naoEncontrado = () => new Response("Calendário não encontrado", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!RE_TOKEN.test(token)) return naoEncontrado();

  const c = dbAdmin();
  const { data: feed } = await c.from("agenda_feeds").select("user_id").eq("token", token).maybeSingle();
  if (!feed) return naoEncontrado();

  const { data, error } = await c
    .from("lembretes")
    .select("id, data, data_fim, descricao, status, hora_inicio, hora_fim, local, repete, repete_ate, atualizado_em")
    .eq("user_id", feed.user_id)
    .order("data", { ascending: true })
    .limit(LIMITE_EVENTOS);
  if (error) { logError("agenda_feed", error); return new Response("Erro ao gerar o calendário", { status: 500 }); }

  // Os avisos automáticos do cron de proventos não são compromissos do usuário.
  const lembretes = ((data ?? []) as LembreteIcs[]).filter((l) => !l.descricao.includes("(busca automática):"));
  return new Response(montarIcs(lembretes), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="arquiteto-de-valor.ics"',
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}

async function lerLink(userId: string): Promise<Response> {
  const { data, error } = await dbAdmin().from("agenda_feeds").select("token").eq("user_id", userId).maybeSingle();
  if (error) return erro(error.message, 500);
  return json({ dados: { url: data ? urlDoFeed(data.token) : null } });
}

async function gerarLink(userId: string): Promise<Response> {
  const token = novoToken();
  const { error } = await dbAdmin().from("agenda_feeds").upsert({ user_id: userId, token }, { onConflict: "user_id" });
  if (error) return erro(error.message, 500);
  return json({ dados: { url: urlDoFeed(token) } }, 201);
}

async function removerLink(userId: string): Promise<Response> {
  const { error } = await dbAdmin().from("agenda_feeds").delete().eq("user_id", userId);
  if (error) return erro(error.message, 500);
  return json({ dados: { url: null } });
}
