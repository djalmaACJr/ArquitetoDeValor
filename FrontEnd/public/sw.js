// Service worker só das notificações: mostra o aviso recebido por push e abre a
// tela ao tocar. Não faz cache (o app continua carregando sempre da rede).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let aviso = {}
  try { aviso = e.data ? e.data.json() : {} } catch { /* corpo não-JSON */ }
  e.waitUntil(self.registration.showNotification(aviso.titulo || 'Arquiteto de Valor', {
    body: aviso.corpo || '', tag: aviso.chave, data: { url: aviso.url || '/' },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || '/', self.location.origin)
  if (url.origin !== self.location.origin) return
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((abas) => {
    const aba = abas[0]
    return aba ? aba.focus().then((a) => a.navigate(url.href)) : self.clients.openWindow(url.href)
  }))
})
