// e2e/tests/auth.setup.ts
// Faz login uma vez e salva o estado da sessão para todos os testes
import { test as setup, expect } from '@playwright/test'

const AUTH_FILE = './fixtures/auth.json'

setup('autenticar', async ({ page }) => {
  await page.goto('/login')

  // Preenche email
  await page.getByPlaceholder(/seu@email.com/i).fill('convidado@arquitetodevalor.com')
  
  // Preenche senha (campo não tem placeholder útil, usa type="password")
  await page.locator('input[type="password"]').fill('Senha@123')
  
  // Clica no botão Entrar
  await page.getByRole('button', { name: 'Entrar' }).click()

  // Aguarda redirecionar para o dashboard
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 })

  // Dispensa os avisos de login de agregados ("Agregado saiu"/"aceitou") que já existiam: eles ficam
  // no canto inferior direito e cobrem os botões de editar/excluir das listas (clique interceptado).
  // Vínculos deixados por suítes anteriores só somem com a chave de administrador (que a CI não tem);
  // dispensar aqui faz o corte ser "agora" — avisos de eventos NOVOS dentro da suíte continuam aparecendo.
  await page.evaluate(() => {
    const agora = new Date().toISOString()
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? ''
      if (!/^sb-.*-auth-token$/.test(k)) continue
      const uid = JSON.parse(localStorage.getItem(k) ?? '{}')?.user?.id
      if (!uid) continue
      localStorage.setItem(`arqvalor:agregado-saiu-visto:${uid}`, agora)
      localStorage.setItem(`arqvalor:agregado-aceito-visto:${uid}`, agora)
    }
  })

  // Dispensa avisos de prazo (⏰ "Você precisa agir") e de FII em
  // migração/liquidação (🚨) que JÁ existiam antes da suíte. A conta de
  // teste tem posições REAIS e pode ser atingida por um fato relevante de
  // mercado a qualquer momento, fora do nosso controle (ex.: RBRR11 entrou
  // em liquidação em 01/12/2026 e travou 8 testes nada relacionados —
  // E2E-EX05/06/10/11/12, E2E-TRF04/05, E2E-SIM10 — porque os dois avisos
  // ficam fixos no canto inferior direito, cobrindo os botões de editar/
  // excluir das listas). Mesmo raciocínio do bloco de agregados acima:
  // resolvemos aqui o que já está pendente "agora"; um evento realmente
  // NOVO durante a suíte (dados de fato relevante não mudam em segundos)
  // continuaria aparecendo normalmente.
  await page.evaluate(async (anonKey) => {
    const tokenKey = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))
    if (!tokenKey) return
    const sessao = JSON.parse(localStorage.getItem(tokenKey) ?? '{}')
    const token = sessao?.access_token
    const uid   = sessao?.user?.id
    const ref   = tokenKey.match(/^sb-(.+)-auth-token$/)?.[1]
    if (!token || !uid || !ref || !anonKey) return
    const base    = `https://${ref}.supabase.co/functions/v1`
    const headers = { Authorization: `Bearer ${token}`, apikey: anonKey, 'Content-Type': 'application/json' }

    // Prazos que exigem ação (AvisoPrazoAcao): marca cada um já pendente
    // como feito — o mesmo que clicar "Já fiz" em cada card.
    try {
      const r = await fetch(`${base}/investimentos/prazos`, { headers })
      const { dados } = await r.json()
      for (const p of (dados ?? [])) {
        await fetch(`${base}/investimentos/prazos`, {
          method: 'POST', headers, body: JSON.stringify({ chave: p.chave }),
        })
      }
    } catch { /* feature fora do ar não deve travar o setup */ }

    // FII em migração/liquidação (AvisoFiiMigracao): "visto" é só
    // localStorage por uid (useAlertasFii.ts) — grava a mesma chave que o
    // botão "Dispensar" gravaria.
    try {
      const r = await fetch(`${base}/investimentos/alertas-fii`, { headers })
      const { dados } = await r.json()
      const ids = (dados ?? []).map((a: { id: number }) => a.id)
      if (ids.length > 0) localStorage.setItem(`arqvalor:alertas-fii-vistos:${uid}`, JSON.stringify(ids))
    } catch { /* idem */ }
  }, process.env.VITE_SUPABASE_ANON_KEY)

  // Salva estado (cookies + localStorage com token Supabase)
  await page.context().storageState({ path: AUTH_FILE })
})
