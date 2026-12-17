// Cron `notificacoes-diario`: envia por Web Push os avisos de HOJE a cada
// navegador que escolheu a hora atual. Usa service_role (job do servidor), sempre
// filtrando por user_id.
import webpush from "npm:web-push@3.6.7";
import { autenticarCron, dbAdmin, erro, hojeBR, horaBR, json } from "../_shared/utils.ts";
import { logError } from "../_shared/logger.ts";
import { montarAvisos } from "../_shared/avisos.ts";
import { endpointValido } from "../notificacoes/destino.ts";

interface Inscricao { user_id: string; endpoint: string; p256dh: string; auth: string; tipos: string[] }

export async function rotaNotificacoesCron(req: Request, m: string): Promise<Response> {
  if (m !== "POST") return erro("Método não suportado", 405);
  const recusado = autenticarCron(req);
  if (recusado) return recusado;

  const publica = Deno.env.get("VAPID_PUBLIC_KEY");
  const privada = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!publica || !privada) return erro("Secrets VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ausentes", 500);
  webpush.setVapidDetails(
    Deno.env.get("VAPID_SUBJECT") ?? "https://arquitetodevalor.com.br", publica, privada,
  );

  const admin = dbAdmin();
  const { data: inscricoes, error } = await admin.from("push_inscricoes")
    .select("user_id, endpoint, p256dh, auth, tipos")
    .eq("hora", horaBR());
  if (error) return erro("Erro ao ler inscrições: " + error.message, 500);

  const porUsuario = new Map<string, Inscricao[]>();
  for (const i of (inscricoes ?? []) as Inscricao[]) {
    // A RPC pode ser chamada direto pelo PostgREST: revalida o destino antes do POST.
    if (!endpointValido(i.endpoint)) continue;
    porUsuario.set(i.user_id, [...(porUsuario.get(i.user_id) ?? []), i]);
  }

  const hoje = hojeBR();
  let enviados = 0, removidos = 0, falhas = 0;
  for (const [userId, destinos] of porUsuario) {
    const [contas, despesas, datasCom, proventos, lembretes] = await Promise.all([
      admin.from("vw_saldo_contas").select("conta_id, nome, tipo, saldo_atual, ativa, dia_pagamento").eq("user_id", userId),
      admin.from("transacoes").select("data, descricao, valor, conta_id, tipo, status, id_par_transferencia")
        .eq("user_id", userId).eq("data", hoje).eq("tipo", "DESPESA"),
      admin.from("inv_dividendos").select("data_com, inv_ativos(ticker)").eq("user_id", userId).eq("data_com", hoje),
      admin.from("inv_dividendos").select("data_pagamento, valor, inv_ativos(ticker)").eq("user_id", userId).eq("data_pagamento", hoje),
      // Lembretes da Agenda que podem cair hoje: o do dia, os de vários dias em curso e as séries que repetem.
      admin.from("lembretes").select("data, data_fim, descricao, hora_inicio, status, repete, repete_ate")
        .eq("user_id", userId).neq("status", "CONCLUIDO").lte("data", hoje)
        .or(`data.eq.${hoje},repete.not.is.null,data_fim.gte.${hoje}`),
    ]);
    const falha = contas.error ?? despesas.error ?? datasCom.error ?? proventos.error ?? lembretes.error;
    if (falha) { logError("Notificações: leitura", falha); falhas++; continue; }

    const avisos = montarAvisos({
      contas: (contas.data ?? []).filter((c) => c.ativa).map((c) => ({
        id: c.conta_id, nome: c.nome, tipo: c.tipo,
        dia_pagamento: c.dia_pagamento, saldo: Number(c.saldo_atual),
      })),
      despesas: despesas.data ?? [],
      datasCom: (datasCom.data ?? []).map((d) => ({
        data_com: d.data_com as string,
        ticker: (d.inv_ativos as unknown as { ticker?: string } | null)?.ticker ?? "ativo",
      })),
      proventos: (proventos.data ?? []).map((d) => ({
        data_pagamento: d.data_pagamento as string, valor: Number(d.valor),
        ticker: (d.inv_ativos as unknown as { ticker?: string } | null)?.ticker ?? "ativo",
      })),
      lembretes: lembretes.data ?? [],
    }, hoje);

    for (const aviso of avisos) {
      for (const d of destinos) {
        if (!d.tipos.includes(aviso.tipo)) continue;
        try {
          await webpush.sendNotification(
            { endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } },
            JSON.stringify(aviso), { TTL: 12 * 60 * 60 },
          );
          enviados++;
        } catch (e) {
          // 404/410: o navegador cancelou a inscrição.
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await admin.from("push_inscricoes").delete().eq("endpoint", d.endpoint);
            removidos++;
          } else { logError("Notificações: envio", e); falhas++; }
        }
      }
    }
  }
  // Tudo falhando (ex.: chaves VAPID inválidas) precisa aparecer como erro no painel.
  if (falhas > 0 && enviados === 0) return erro(`Nenhum aviso enviado (${falhas} falha(s))`, 500)
  return json({ usuarios: porUsuario.size, enviados, removidos, falhas });
}
