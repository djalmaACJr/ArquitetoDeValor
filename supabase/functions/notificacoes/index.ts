// Inscrições de notificação do navegador (Web Push). Sempre do próprio usuário:
// nunca honra X-Contexto-User-Id.
//   GET    /notificacoes  → { chave_publica }
//   POST   /notificacoes  { endpoint, p256dh, auth, tipos?, hora? }  (repetir atualiza tipos e hora)
//   DELETE /notificacoes  { endpoint }
import "@supabase/functions-js/edge-runtime.d.ts";
import { autenticar, comOrigem, corsPreFlight, db, erro, json } from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import { TIPOS_AVISO } from "../_shared/avisos.ts";
import { endpointValido } from "./destino.ts";

Deno.serve((req: Request) => comOrigem(req, async () => {
  if (req.method === "OPTIONS") return corsPreFlight();

  const auth = await autenticar(req);
  if (auth instanceof Response) return auth;
  const userId = auth;

  if (req.method === "GET") {
    return json({ chave_publica: Deno.env.get("VAPID_PUBLIC_KEY") ?? null });
  }

  const corpo = await req.json().catch(() => ({}));
  if (!endpointValido(corpo?.endpoint)) return erro("endpoint de notificação inválido", 400);
  const c = db(req);

  if (req.method === "POST") {
    const { p256dh, auth: chave } = corpo;
    const ok = (v: unknown) => typeof v === "string" && v.length > 0 && v.length <= 200;
    if (!ok(p256dh) || !ok(chave)) return erro("chaves da inscrição inválidas", 400);
    const tipos = corpo.tipos ?? TIPOS_AVISO;
    if (!Array.isArray(tipos) || !tipos.every((t) => (TIPOS_AVISO as readonly string[]).includes(t))) {
      return erro("tipos de aviso inválidos", 400);
    }
    // Hora cheia de Brasília; ausente mantém a que já estava.
    const hora = corpo.hora ?? null;
    if (hora !== null && !(Number.isInteger(hora) && hora >= 0 && hora <= 23)) {
      return erro("hora do aviso inválida (0 a 23)", 400);
    }
    const { error } = await c.rpc("fn_registrar_push", {
      p_endpoint: corpo.endpoint, p_p256dh: p256dh, p_auth: chave, p_tipos: [...new Set(tipos)], p_hora: hora,
    });
    if (error) { logError("Registrar push", error); return erro("Erro ao ativar notificações", 500); }
    return json({ ativo: true }, 201);
  }

  if (req.method === "DELETE") {
    const { error } = await c.from("push_inscricoes").delete()
      .eq("endpoint", corpo.endpoint).eq("user_id", userId);
    if (error) { logError("Remover push", error); return erro("Erro ao desativar notificações", 500); }
    return json({ ativo: false });
  }

  return erro("Método não suportado", 405);
}));
