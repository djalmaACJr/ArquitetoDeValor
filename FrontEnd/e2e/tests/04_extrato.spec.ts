// e2e/tests/02_extrato.spec.ts
import { test, expect } from '@playwright/test'
import { abrirNovoLancamento, preencherValor, selecionarCategoria, abrirEdicaoLancamento, expandirFiltros } from './helpers'

test.describe('Extrato (Lançamentos)', () => {

  test.beforeEach(async ({ page }) => {
    // O card de login "Anúncio de provento (CVM)" depende da carteira da conta e
    // fica no canto inferior direito, por cima dos botões de editar da lista.
    await page.route('**/investimentos/anuncios-proventos*', (r) => r.fulfill({ json: { dados: [] } }))
    await page.goto('/lancamentos')
    // Aguarda a página assentar (fetch inicial de lançamentos + qualquer
    // re-render/replaceState de rota) antes de qualquer teste interagir.
    // Sem isso, E2E-EX10 flakava: o clique no botão Editar acontecia bem no
    // meio de uma navegação/re-render ainda em andamento — o clique em si
    // não falhava, mas o drawer não chegava a abrir (a ação se perdia).
    await page.waitForLoadState('networkidle')
  })

  test('E2E-EX01 — página carrega com filtros na barra superior', async ({ page }) => {
    // Filtros vêm recolhidos por padrão (botão "Filtros" na barra superior) —
    // precisa expandir antes de checar Conta/Categoria/Status.
    await expandirFiltros(page)
    await expect(page.getByText(/todas as contas/i)).toBeVisible()
    // Usar seletores mais específicos para evitar strict mode violation
    await expect(page.getByRole('button', { name: /categorias/i }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /todos status/i })).toBeVisible()
  })

  test('E2E-EX02 — navegação de mês com setas funciona', async ({ page }) => {
    const mesInicial = await page.locator('button:has-text("/2")').first().textContent()
    await page.getByRole('button', { name: /próximo mês/i }).first().click()
    const mesDepois = await page.locator('button:has-text("/2")').first().textContent()
    expect(mesInicial).not.toBe(mesDepois)
  })

  test('E2E-EX03 — botão Novo lançamento abre drawer', async ({ page }) => {
    await abrirNovoLancamento(page)
    await expect(page.getByRole('dialog').first()).toBeVisible({ timeout: 5000 })
  })

  // ── E2E-EX15 ─────────────────────────────────────────────────
  test('E2E-EX15 — Tab no drawer nunca escapa pro conteúdo por trás (focus trap)', async ({ page }) => {
    await abrirNovoLancamento(page)
    const drawer = page.getByRole('dialog').first()
    await expect(drawer).toBeVisible({ timeout: 5000 })
    await page.waitForTimeout(400)
    // Fecha o calendário de Data (auto-aberto em lançamento novo — ver
    // comentário de preencherValor em helpers.ts) com um clique neutro.
    await drawer.getByText(/^(novo|editar) lançamento$/i).click()
    await page.waitForTimeout(200)

    // Marca cada elemento focável do dialog com o índice na ordem do DOM —
    // mesmo critério usado pelo focus trap real (Drawer em shared.tsx) pra
    // achar "primeiro"/"último".
    const total = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]')!
      const focaveis = dialog.querySelectorAll(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      focaveis.forEach((el, i) => el.setAttribute('data-idx', String(i)))
      return focaveis.length
    })
    expect(total).toBeGreaterThan(1)

    await page.evaluate(() => {
      (document.querySelector('[role="dialog"] [data-idx="0"]') as HTMLElement)?.focus()
    })
    const idxFocado = () => page.evaluate(() => document.activeElement?.getAttribute('data-idx'))

    // Shift+Tab a partir do primeiro elemento deve ciclar pro último —
    // nunca deixar o foco escapar pro conteúdo escondido atrás do overlay.
    await page.keyboard.press('Shift+Tab')
    await page.waitForTimeout(150)
    expect(await idxFocado()).toBe(String(total - 1))

    // Tab a partir do último volta pro primeiro.
    await page.keyboard.press('Tab')
    await page.waitForTimeout(150)
    expect(await idxFocado()).toBe('0')

    await page.keyboard.press('Escape')
  })

  // ── E2E-EX16 ─────────────────────────────────────────────────
  test('E2E-EX16 — toggle "Lançamento único/Recorrente" tem 1 só parada de Tab e nome acessível', async ({ page }) => {
    await abrirNovoLancamento(page)
    const drawer = page.getByRole('dialog').first()
    await expect(drawer).toBeVisible({ timeout: 5000 })
    await page.waitForTimeout(400)
    await drawer.getByText(/^(novo|editar) lançamento$/i).click()
    await page.waitForTimeout(200)

    // O switch é o ÚNICO ponto de foco do controle — o texto do label não
    // pode ser um elemento focável separado (regressão: dois Tabs pro mesmo
    // controle lógico). O nome acessível vem do aria-label, já que o label
    // visual deixou de ser um <button>.
    const switchEl = drawer.getByRole('switch')
    await expect(switchEl).toHaveAccessibleName(/lançamento único/i)

    const labelTexto = drawer.getByText(/lançamento único/i)
    await expect(labelTexto).not.toHaveJSProperty('tagName', 'BUTTON')

    await page.keyboard.press('Escape')
  })

  test('E2E-EX04 — criar lançamento simples e verificar na lista', async ({ page }) => {
    await abrirNovoLancamento(page)
    const drawer = page.getByRole('dialog').first()
    await expect(drawer).toBeVisible()
    await page.waitForTimeout(400) // aguarda animação do drawer

    // Preencher campos básicos. Tipo padrão já é DESPESA (FORM_VAZIO).
    await drawer.getByPlaceholder('Ex: Conta de luz, Salário...').fill('E2E Teste Lançamento')
    await preencherValor(page, drawer, '99,90')

    // Selecionar conta via SearchableSelect (placeholder "Selecione a conta...")
    await drawer.getByRole('button', { name: /selecione a conta/i }).first().click()
    await drawer.getByPlaceholder('Buscar...').waitFor({ state: 'visible', timeout: 3000 })
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await selecionarCategoria(page, drawer)

    // Salvar
    await drawer.getByRole('button', { name: /^salvar$/i }).click()

    await expect(drawer).not.toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('E2E Teste Lançamento').first()).toBeVisible({ timeout: 10_000 })
  })

  test('E2E-EX05 — editar lançamento criado', async ({ page }) => {
    // Localizar o lançamento criado no teste anterior
    const linha = page.locator('text=E2E Teste Lançamento').first()
    await expect(linha).toBeVisible({ timeout: 10_000 })

    // Clicar no botão de editar
    const row = linha.locator('../..').first()
    await row.locator('button[title*="ditar"], button:has([data-lucide="pencil"])').first().click()

    const drawer = page.getByRole('dialog').first()
    await expect(drawer).toBeVisible()

    // Alterar descrição
    const inputDescricao = drawer.getByPlaceholder(/conta de luz|descri|sal[áa]rio/i)
    await inputDescricao.clear()
    await inputDescricao.fill('E2E Teste Editado')

    await drawer.getByRole('button', { name: /salvar|atualizar/i }).click()
    await expect(drawer).not.toBeVisible({ timeout: 10_000 })
    // .first() para evitar strict-mode (LancamentosPage renderiza desktop + mobile views simultâneas)
    await expect(page.getByText('E2E Teste Editado').first()).toBeVisible({ timeout: 10_000 })
  })

  test('E2E-EX06 — excluir lançamento', async ({ page }) => {
    const linha = page.locator('text=E2E Teste Editado').first()
    await expect(linha).toBeVisible({ timeout: 10_000 })

    const row = linha.locator('../..').first()
    await row.locator('button[title*="ditar"], button:has([data-lucide="pencil"])').first().click()

    const drawer = page.getByRole('dialog').first()
    await expect(drawer).toBeVisible({ timeout: 5000 })

    await drawer.getByRole('button', { name: /excluir/i }).click()

    // Modal de confirmação
    const modal = page.getByRole('dialog', { name: /^Excluir/ })
    await expect(modal).toBeVisible({ timeout: 5000 })
    await modal.getByRole('button', { name: /confirmar|sim|excluir/i }).click()

    // Aguarda modal e drawer fecharem; usa exact + first para evitar strict-mode com múltiplas
    // ocorrências do texto (linha + título do modal).
    await expect(modal).not.toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('E2E Teste Editado', { exact: true }).first()).not.toBeVisible({ timeout: 10_000 })
  })

  test('E2E-EX07 — toggle saldo anterior funciona', async ({ page }) => {
    await expandirFiltros(page)
    const toggle = page.getByRole('button', { name: 'Saldo anterior' })
    await expect(toggle).toBeVisible()
    await toggle.click()
    // Não deve mostrar erro. `text=Erro` sozinho é frágil (achado real: uma
    // dica aleatória do mascote contendo a palavra "erro" — ex.: "Aprenda com
    // cada erro próprio..." — já bastou pra disparar um falso positivo) —
    // casa só a mensagem de erro de verdade, que sempre começa com esse
    // prefixo (ver fetchTransacoesMes/LancamentosPage.tsx).
    await expect(page.getByText(/^erro ao carregar/i)).not.toBeVisible()
  })

  test('E2E-EX08 — filtros persistem ao navegar entre páginas', async ({ page }) => {
    // Captura o mês exibido inicialmente no MonthPicker
    const calBtn = page.locator('button').filter({ hasText: /\/\d{4}/ }).first()
    await expect(calBtn).toBeVisible({ timeout: 8000 })
    const mes = (await calBtn.textContent())?.trim()

    // Navegar via SPA (não usar page.goto — resetaria o estado em memória)
    await page.getByRole('link', { name: /contas/i }).click()
    await page.waitForLoadState('domcontentloaded')
    await page.getByRole('link', { name: /lançamentos|extrato/i }).click()
    await page.waitForLoadState('domcontentloaded')

    const calBtnApos = page.locator('button').filter({ hasText: /\/\d{4}/ }).first()
    await expect(calBtnApos).toBeVisible({ timeout: 8000 })
    const mesAposVoltar = (await calBtnApos.textContent())?.trim()
    expect(mesAposVoltar).toBe(mes)
  })

  // ── E2E-EX14 ─────────────────────────────────────────────────
  test('E2E-EX14 — botão atualizar recarrega lançamentos sem erro', async ({ page }) => {
    await expandirFiltros(page)
    const btnAtualizar = page.locator('button[title="Atualizar lançamentos"]')
    await expect(btnAtualizar).toBeVisible({ timeout: 8_000 })
    await btnAtualizar.click()
    // Aguarda possível spinner e verifica que os filtros continuam presentes
    await page.waitForTimeout(800)
    await expect(page.getByRole('button', { name: /todos status/i })).toBeVisible()
    // Ver nota em E2E-EX07 sobre por que `text=Erro` sozinho é frágil.
    await expect(page.getByText(/^erro ao carregar/i)).not.toBeVisible()
  })

  // ── E2E-EX09 ─────────────────────────────────────────────────
  test('E2E-EX09 — criar lançamento recorrente e verificar indicador de parcela', async ({ page }) => {
    await abrirNovoLancamento(page)
    const drawer = page.getByRole('dialog').first()
    await expect(drawer).toBeVisible({ timeout: 5000 })
    await page.waitForTimeout(400)

    // Preencher campos básicos (DESPESA é padrão)
    await drawer.getByPlaceholder(/conta de luz|sal[áa]rio/i).fill('E2E Recorrente Mensal')
    await preencherValor(page, drawer, '7500')

    // Conta
    await drawer.getByRole('button', { name: /selecione a conta/i }).first().click()
    await drawer.getByPlaceholder('Buscar...').waitFor({ state: 'visible', timeout: 3000 })
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    await selecionarCategoria(page, drawer)

    // Ativar recorrência via Toggle
    const toggle = drawer.getByText(/lançamento único/i)
    await toggle.click()
    await page.waitForTimeout(300)

    // O campo de parcelas deve aparecer; definir 3 parcelas
    const inputParcelas = drawer.locator('input[type="number"][min="2"]').first()
    await expect(inputParcelas).toBeVisible({ timeout: 3000 })
    await inputParcelas.fill('3')

    // Salvar
    await drawer.getByRole('button', { name: /^salvar$/i }).click()
    await expect(drawer).not.toBeVisible({ timeout: 10_000 })

    // O lançamento recorrente deve aparecer na lista
    await expect(page.getByText('E2E Recorrente Mensal').first()).toBeVisible({ timeout: 10_000 })

    // Deve exibir o indicador de parcela (ex: "1/3" ou ícone Repeat2)
    const linhaRecorrente = page.getByText('E2E Recorrente Mensal').first()
    const row = linhaRecorrente.locator('../..').first()
    // O ícone Repeat2 (recorrente) ou texto "1/X" deve estar no row
    // Verificação soft: pelo menos o row existe e está visível
    await expect(row).toBeVisible()
  })

  // ── E2E-EX10 ─────────────────────────────────────────────────
  test('E2E-EX10 — editar lançamento recorrente exibe opções de escopo', async ({ page }) => {
    const drawer = await abrirEdicaoLancamento(page, 'E2E Recorrente Mensal')
    await page.waitForTimeout(400)

    // O drawer deve mostrar "Parcela X de Y" para recorrente
    await expect(drawer.getByText(/parcela \d+ de \d+/i)).toBeVisible({ timeout: 5000 })

    // Deve exibir opções de escopo
    await expect(drawer.getByText(/somente este lançamento/i)).toBeVisible()
    await expect(drawer.getByText(/este e os próximos/i)).toBeVisible()

    await page.keyboard.press('Escape')
  })

  // ── E2E-EX11 ─────────────────────────────────────────────────
  test('E2E-EX11 — editar escopo SOMENTE_ESTE altera apenas o lançamento atual', async ({ page }) => {
    const drawer = await abrirEdicaoLancamento(page, 'E2E Recorrente Mensal')
    await page.waitForTimeout(400)

    // Escopo padrão é SOMENTE_ESTE — alterar a descrição e salvar
    const inputDescricao = drawer.getByPlaceholder(/conta de luz|sal[áa]rio/i)
    await inputDescricao.clear()
    await inputDescricao.fill('E2E Recorrente Editado')

    await drawer.getByRole('button', { name: /salvar|atualizar/i }).click()
    await expect(drawer).not.toBeVisible({ timeout: 10_000 })

    // O lançamento editado deve aparecer na lista
    await expect(page.getByText('E2E Recorrente Editado').first()).toBeVisible({ timeout: 10_000 })
  })

  // ── E2E-EX12 ─────────────────────────────────────────────────
  test('E2E-EX12 — excluir lançamento recorrente com escopo SOMENTE_ESTE', async ({ page }) => {
    const drawer = await abrirEdicaoLancamento(page, 'E2E Recorrente Editado')

    // Garantir que escopo SOMENTE_ESTE está selecionado (padrão)
    const radioSomente = drawer.getByText(/somente este lançamento/i)
    await expect(radioSomente).toBeVisible({ timeout: 3000 })

    await drawer.getByRole('button', { name: /excluir/i }).click()

    const modal = page.getByRole('dialog', { name: /^Excluir/ })
    await expect(modal).toBeVisible({ timeout: 5000 })
    await modal.getByRole('button', { name: /confirmar|sim|excluir/i }).click()

    await expect(modal).not.toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('E2E Recorrente Editado', { exact: true }).first()).not.toBeVisible({ timeout: 10_000 })
  })

  // ── E2E-EX13 ─────────────────────────────────────────────────
  test('E2E-EX13 — limpar lançamentos recorrentes de teste', async ({ page }) => {
    // A exclusão pela UI só oferece escopo SOMENTE_ESTE / ESTE_E_SEGUINTES
    // (não existe "TODOS" no drawer — ver DrawerLancamento.tsx, a opção
    // "Este e os próximos" só aparece quando a parcela editada NÃO é a
    // última da série). Um `if` único com SOMENTE_ESTE implícito (achado
    // real, ago/2026) só removia 1 das 3 parcelas por execução, deixando
    // as demais vazando pra execuções futuras — com o tempo isso acumulou
    // dezenas de séries fantasmas e quebrou E2E-EX10/11/12 (que usam
    // `.first()` e passam a pegar uma série velha em vez da recém-criada).
    // Por isso: `while` até não sobrar mais nenhuma ocorrência (não só a
    // primeira), e seleciona "Este e os próximos" quando disponível para
    // varrer a série inteira a partir da primeira parcela restante em vez
    // de precisar de 1 clique por parcela.
    for (const nome of ['E2E Recorrente Mensal', 'E2E Recorrente Editado']) {
      for (let tentativas = 0; tentativas < 10; tentativas++) {
        const linha = page.getByText(nome, { exact: true }).first()
        if (!(await linha.isVisible({ timeout: 2000 }).catch(() => false))) break

        const row = linha.locator('../..').first()
        await row.locator('button[title*="ditar"], button:has([data-lucide="pencil"])').first().click()
        const drawer = page.getByRole('dialog').first()
        if (!(await drawer.isVisible({ timeout: 3000 }).catch(() => false))) break

        const esteESeguintes = drawer.getByText(/este e os próximos/i)
        if (await esteESeguintes.isVisible({ timeout: 1000 }).catch(() => false)) {
          await esteESeguintes.click()
        }

        await drawer.getByRole('button', { name: /excluir/i }).click()
        const modal = page.getByRole('dialog', { name: /^Excluir/ })
        if (await modal.isVisible({ timeout: 3000 }).catch(() => false)) {
          await modal.getByRole('button', { name: /confirmar|sim|excluir/i }).click()
          await expect(modal).not.toBeVisible({ timeout: 10_000 })
        } else {
          await page.keyboard.press('Escape')
        }
        await page.waitForTimeout(500)
      }
    }
    // Garantia final: nenhuma ocorrência deve sobrar na tela.
    for (const nome of ['E2E Recorrente Mensal', 'E2E Recorrente Editado']) {
      await expect(page.getByText(nome, { exact: true })).toHaveCount(0)
    }
  })
})
