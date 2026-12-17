// Liga/desliga as notificações. App Android: locais, agendadas no aparelho.
// Navegador: Web Push (o servidor envia, mesmo com a aba fechada).
import { Capacitor } from '@capacitor/core'
import { apiFetch, apiMutate } from './api'
import { TIPOS_AVISO, type Aviso, type TipoAviso } from '../../../supabase/functions/_shared/avisos'

const nativo = () => Capacitor.isNativePlatform()
// Preferência deste aparelho, por usuário (fica fora da limpeza de logout).
const chave = (uid: string) => `arqvalor:notificacoes:${uid}`
const chaveTipos = (uid: string) => `arqvalor:notificacoes-tipos:${uid}`
const chaveHora = (uid: string) => `arqvalor:notificacoes-hora:${uid}`
const EVENTO = 'arqvalor:notificacoes'
const HORA_PADRAO = 9

/** Tipos marcados neste aparelho (sem escolha salva = todos). */
export function tiposMarcados(uid: string): TipoAviso[] {
  try {
    const salvo: unknown = JSON.parse(localStorage.getItem(chaveTipos(uid)) ?? 'null')
    // Lista pura = escolha salva antes de existir "proventos": o tipo novo entra ligado.
    if (Array.isArray(salvo)) return TIPOS_AVISO.filter((t) => salvo.includes(t) || (t === 'proventos' && salvo.length > 0))
    const obj = salvo as { tipos?: unknown; v?: number } | null
    const escolha = obj?.tipos
    // Escolha salva antes de existir "lembretes" (sem `v`): o tipo novo entra ligado, se havia algum aviso marcado.
    if (Array.isArray(escolha)) return TIPOS_AVISO.filter((t) => escolha.includes(t) || (t === 'lembretes' && !obj?.v && escolha.length > 0))
  } catch { /* valor ilegível: volta ao padrão */ }
  return [...TIPOS_AVISO]
}

/** Hora cheia (0 a 23) em que este aparelho recebe os avisos. */
export function horaDoAviso(uid: string): number {
  const salvo = localStorage.getItem(chaveHora(uid))
  const hora = Number(salvo)
  return salvo !== null && Number.isInteger(hora) && hora >= 0 && hora <= 23 ? hora : HORA_PADRAO
}

/** Para o React saber quando a preferência muda (useSyncExternalStore). */
export function assinarPreferencia(aoMudar: () => void) {
  window.addEventListener(EVENTO, aoMudar)
  return () => window.removeEventListener(EVENTO, aoMudar)
}
const avisarMudanca = () => window.dispatchEvent(new Event(EVENTO))

async function enviarInscricao(sub: PushSubscription, tipos: TipoAviso[], hora: number): Promise<string | null> {
  const json = sub.toJSON()
  const res = await apiMutate('/notificacoes', 'POST', {
    endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth, tipos, hora,
  })
  return res.ok ? null : res.erro ?? 'Erro ao salvar as notificações.'
}

/** No navegador a escolha vive também no servidor; no app, só no aparelho. */
async function atualizarInscricao(tipos: TipoAviso[], hora: number): Promise<string | null> {
  if (nativo()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return 'Inscrição não encontrada. Desligue e ligue as notificações.'
  return enviarInscricao(sub, tipos, hora)
}

export async function salvarHora(uid: string, hora: number): Promise<string | null> {
  const falha = await atualizarInscricao(tiposMarcados(uid), hora)
  if (falha) return falha
  localStorage.setItem(chaveHora(uid), String(hora))
  avisarMudanca()
  return null
}

export async function salvarTipos(uid: string, tipos: TipoAviso[]): Promise<string | null> {
  const falha = await atualizarInscricao(tipos, horaDoAviso(uid))
  if (falha) return falha
  localStorage.setItem(chaveTipos(uid), JSON.stringify({ tipos, v: 2 }))
  avisarMudanca()
  return null
}

export function notificacoesSuportadas(): boolean {
  if (nativo()) return Capacitor.isPluginAvailable('LocalNotifications')
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export const notificacoesLigadas = (uid: string) => localStorage.getItem(chave(uid)) === '1'

function bytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i)
  return out
}

export async function ligarNotificacoes(uid: string): Promise<string | null> {
  if (nativo()) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const p = await LocalNotifications.requestPermissions()
    if (p.display !== 'granted') return 'Permissão de notificação negada. Libere nas configurações do aparelho.'
  } else {
    if (await Notification.requestPermission() !== 'granted') return 'Permissão de notificação negada no navegador.'
    const cfg = await apiFetch<{ chave_publica: string | null }>('/notificacoes')
    if (!cfg.ok || !cfg.dados?.chave_publica) return 'Notificações do navegador ainda não estão configuradas no servidor.'
    const reg = await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: bytes(cfg.dados.chave_publica),
    })
    const falha = await enviarInscricao(sub, tiposMarcados(uid), horaDoAviso(uid))
    if (falha) { await sub.unsubscribe(); return falha }
  }
  localStorage.setItem(chave(uid), '1')
  avisarMudanca()
  return null
}

export async function desligarNotificacoes(uid: string): Promise<void> {
  localStorage.removeItem(chave(uid))
  avisarMudanca()
  if (nativo()) { await agendarNoAparelho([]); return }
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await apiMutate('/notificacoes', 'DELETE', { endpoint: sub.endpoint })
  await sub.unsubscribe()
}

/** Para os avisos neste aparelho sem esquecer a escolha (logout pelo botão Sair). */
export async function suspenderNotificacoes(): Promise<void> {
  if (!notificacoesSuportadas()) return
  if (nativo()) { await agendarNoAparelho([]); return }
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await apiMutate('/notificacoes', 'DELETE', { endpoint: sub.endpoint })
  await sub.unsubscribe()
}

/** Navegador, após o login: a inscrição passa a ser de quem entrou — ou deixa de existir. */
export async function sincronizarNotificacoes(uid: string): Promise<void> {
  if (nativo() || !notificacoesSuportadas()) return // no app, o AgendadorNotificacoes cuida disso
  if (!notificacoesLigadas(uid)) {
    const reg = await navigator.serviceWorker.getRegistration()
    await (await reg?.pushManager.getSubscription())?.unsubscribe()
    return
  }
  if (Notification.permission === 'granted') await ligarNotificacoes(uid)
}

/** Android: troca tudo o que estava agendado pelos avisos informados. */
export async function agendarNoAparelho(avisos: Aviso[], hora = HORA_PADRAO): Promise<void> {
  if (!nativo() || !notificacoesSuportadas()) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const pendentes = await LocalNotifications.getPending()
  if (pendentes.notifications.length) await LocalNotifications.cancel({ notifications: pendentes.notifications })
  const agora = Date.now()
  const futuras = avisos.flatMap((a, i) => {
    const [y, m, d] = a.data.split('-').map(Number)
    const at = new Date(y, m - 1, d, hora)
    return at.getTime() > agora ? [{ id: i + 1, title: a.titulo, body: a.corpo, schedule: { at, allowWhileIdle: true } }] : []
  })
  if (futuras.length) await LocalNotifications.schedule({ notifications: futuras })
}
