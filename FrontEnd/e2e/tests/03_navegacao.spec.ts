// e2e/tests/06_navegacao.spec.ts
import { test, expect } from '@playwright/test'
import { abrirModuloMenu } from './helpers'

test.describe('Navegação e Persistência de Estado', () => {

  test('E2E-NAV01 — menu lateral navega para todas as páginas', async ({ page }) => {
    await page.goto('/')

    // Desde a v12.0 o menu mostra só os itens do módulo ativo: `modulo`
    // troca de módulo antes de clicar no link.
    const rotas: { link: RegExp; url: string; modulo?: Parameters<typeof abrirModuloMenu>[1] }[] = [
      { link: /lançamentos|extrato/i, url: '/lancamentos' },
      { link: /^contas$/i,            url: '/contas'      },
      { link: /^categorias$/i,        url: '/categorias'  },
      { link: /^relatórios$/i,        url: '/relatorios'  },
      { link: /gerenciar dados/i,     url: '/importexport', modulo: 'Ferramentas' },
      { link: /notícias/i,            url: '/noticias',     modulo: 'Portfólio' },
      { link: /^orçamento$/i,         url: '/',             modulo: 'Orçamento' },
    ]

    for (const rota of rotas) {
      if (rota.modulo) await abrirModuloMenu(page, rota.modulo)
      await page.getByRole('link', { name: rota.link }).first().click()
      await expect(page).toHaveURL(new RegExp(rota.url.replace('/', '\\/')))
      await page.waitForTimeout(300)
    }
  })

  test('E2E-NAV02 — mês do extrato persiste ao ir para contas e voltar', async ({ page }) => {
    await page.goto('/lancamentos')
    await page.waitForLoadState('domcontentloaded')

    // O botão do mês é o vizinho do "Mês anterior" no MonthPicker. Um seletor
    // por texto ("/2") também casa com botões de data de outros componentes
    // (avisos de proventos) e, ao voltar à página, devolvia esse antes de o
    // MonthPicker renderizar.
    const btnMes = page.locator('button[aria-label="Mês anterior"] + button')

    // Avançar um mês (o botão só tem ícone: localizar pelo aria-label)
    const btnProximo = page.getByRole('button', { name: /próximo mês/i }).first()
    await expect(btnProximo).toBeVisible({ timeout: 10_000 })
    await btnProximo.click()
    await page.waitForTimeout(1000) // espera carregamento com muitos dados

    const mes = await btnMes.textContent({ timeout: 10_000 })

    await page.getByRole('link', { name: /contas/i }).click()
    await page.waitForLoadState('domcontentloaded')
    
    await page.getByRole('link', { name: /lançamentos|extrato/i }).click()
    await page.waitForLoadState('domcontentloaded')

    // Espera o MonthPicker renderizar antes de ler o mês
    await expect(btnMes).toBeVisible({ timeout: 10_000 })
    const mesApos = await btnMes.textContent()
    expect(mes).toBe(mesApos)
  })

  test('E2E-NAV03 — mês do dashboard persiste ao ir para relatórios e voltar', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    // Voltar um mês via botão com aria-label do MonthPicker
    const btnAnterior = page.getByRole('button', { name: /mês anterior/i }).first()
    if (await btnAnterior.isVisible({ timeout: 5000 })) {
      await btnAnterior.click()
      await page.waitForTimeout(1000) // espera carregamento
    }
    
    const mes = await page.locator('button:has-text("/2")').first().textContent({ timeout: 10_000 })

    await page.getByRole('link', { name: /relatórios/i }).click()
    await page.waitForLoadState('domcontentloaded')
    
    await page.getByRole('link', { name: /^orçamento$/i }).click()
    await page.waitForLoadState('domcontentloaded')
    // RelatoriosPage tem 2 MonthPickers; aguarda até restar apenas 1 (dashboard)
    await expect(page.locator('[aria-label="Mês anterior"]')).toHaveCount(1, { timeout: 5000 })

    const mesApos = await page.locator('button:has-text("/2")').first().textContent({ timeout: 10_000 })
    expect(mes).toBe(mesApos)
  })

  test('E2E-NAV04 — sidebar recolhe e expande', async ({ page }) => {
    await page.goto('/')

    const btnRecolher = page.locator('button[title*="ecolher"], button[title*="Recolher"]')
    if (await btnRecolher.isVisible()) {
      await btnRecolher.click()
      // Menu recolhido — labels de texto não devem estar visíveis
      await expect(page.getByText('Painel principal')).not.toBeVisible()

      // Expandir novamente
      const btnExpandir = page.locator('button[title*="xpandir"], button[title*="Expandir"]')
      await btnExpandir.click()
      await expect(page.getByText('Painel principal')).toBeVisible()
    } else {
      test.skip()
    }
  })

  test('E2E-NAV05 — clicar em conta no dashboard vai para extrato filtrado', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    // Bloco "Minhas contas" → primeiro card de conta. (Antes o seletor exigia o
    // TIPO da conta no 2º <p>, mas o card mostra "% do total" no lugar dele em
    // vários casos — o teste era pulado em silêncio. Agora falha se não achar.)
    const bloco = page.locator('div.rounded-xl').filter({ has: page.getByText('Minhas contas', { exact: true }) }).last()
    await expect(bloco).toBeVisible({ timeout: 10_000 })
    const primeiraConta = bloco.locator('div.cursor-pointer.rounded-lg').first()
    await expect(primeiraConta).toBeVisible({ timeout: 10_000 })

    await primeiraConta.click()
    await page.waitForLoadState('domcontentloaded')
    await expect(page).toHaveURL(/.*lancamentos.*/)
  })
})
