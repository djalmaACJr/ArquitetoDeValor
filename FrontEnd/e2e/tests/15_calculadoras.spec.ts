// e2e/tests/15_calculadoras.spec.ts
// Calculadoras de Ferramentas (fora do módulo de Investimentos) — E2E-CAL01 a E2E-CAL07.
// Cálculo puro (sem dados do usuário): os valores exatos são cobertos no Jest
// (tests/15_comparador_decisao, 15_calculadora_financeira, 15_antecipacao_parcelas, 15_hp12c); aqui só a tela.
import { test, expect } from '@playwright/test'
import { vigiarErrosDeRender } from './helpers'

test.describe('Calculadoras (comparadores, financeira, antecipação e HP-12C)', () => {

  // O card "Anúncio de provento (CVM)" depende da carteira da conta e fica no
  // canto inferior direito, por cima dos botões das calculadoras.
  test.beforeEach(async ({ page }) => {
    await page.route('**/investimentos/anuncios-proventos*', (r) => r.fulfill({ json: { dados: [] } }))
  })

  test('E2E-CAL01 — links antigos /investimentos/calculadoras redirecionam e o módulo não tem mais o item', async ({ page }) => {
    await page.goto('/investimentos/calculadoras/atualizacao-monetaria')
    await expect(page).toHaveURL(/\/calculadoras\/atualizacao-monetaria$/)
    await expect(page.getByRole('navigation', { name: 'Calculadoras' })).toBeVisible({ timeout: 10_000 })
    await page.goto('/investimentos')
    await expect(page.locator('[data-tutorial="investimentos-nav"]').getByRole('link', { name: 'Calculadoras' })).toHaveCount(0)
  })

  test('E2E-CAL02 — as abas listam as 7 calculadoras e navegam entre elas', async ({ page }) => {
    const erros = vigiarErrosDeRender(page)
    await page.goto('/calculadoras/parcelado-vista')
    const abas = page.getByRole('navigation', { name: 'Calculadoras' })
    for (const nome of ['Renda fixa', 'Atualização monetária', 'À vista × parcelado', 'Alugar × comprar', 'Financeira', 'Antecipar parcelas', 'HP-12C']) {
      await expect(abas.getByRole('link', { name: nome })).toBeVisible()
    }
    await abas.getByRole('link', { name: 'Alugar × comprar' }).click()
    await expect(page).toHaveURL(/\/calculadoras\/aluguel-compra$/)
    expect(erros()).toEqual([])
  })

  test('E2E-CAL03 — à vista × parcelado mostra veredito, juros embutidos e a tabela mês a mês', async ({ page }) => {
    await page.goto('/calculadoras/parcelado-vista')
    await expect(page.getByTestId('parcelado-veredito')).toContainText(/Parcelar compensa|Pagar à vista compensa|Empate/)
    await expect(page.getByTestId('parcelado-taxa-embutida')).toContainText('% a.m.')
    await expect(page.getByTestId('parcelado-saldo-final')).toContainText('R$')
    // sem parcelas o cálculo não se aplica: mostra o aviso em vez do resultado
    await page.getByLabel('Número de parcelas').fill('0')
    await expect(page.getByTestId('parcelado-resultado')).toContainText('Informe o preço à vista')
  })

  test('E2E-CAL04 — alugar × comprar: veredito, valorização de equilíbrio, tabela anual e financiamento', async ({ page }) => {
    await page.goto('/calculadoras/aluguel-compra')
    await expect(page.getByTestId('aluguel-veredito')).toContainText(/Comprar compensa|Alugar e aplicar compensa|Empate/)
    await expect(page.getByTestId('aluguel-equilibrio')).toContainText('% a.a.')
    await expect(page.getByTestId('aluguel-tabela').locator('tbody tr')).toHaveCount(10)   // horizonte padrão: 10 anos
    await expect(page.getByRole('columnheader', { name: 'Saldo devedor' })).toHaveCount(0)
    await page.getByRole('checkbox', { name: /comprar financiado/i }).check()
    await expect(page.getByRole('columnheader', { name: 'Saldo devedor' })).toBeVisible()
    await page.getByLabel('Horizonte em anos').fill('5')
    await expect(page.getByTestId('aluguel-tabela').locator('tbody tr')).toHaveCount(5)
  })

  test('E2E-CAL05 — calculadora financeira: calcula FV e troca a incógnita para a taxa', async ({ page }) => {
    await page.goto('/calculadoras/financeira')
    // padrão: PV −1.000, PMT −200, n 24, i 1% a.m. → FV ≈ R$ 6.664,43
    await expect(page.getByTestId('financeira-valor')).toContainText('6.664,4')
    await page.getByRole('button', { name: 'Calcular' }).last().click()   // última linha = taxa (i)
    await page.getByLabel('Valor futuro (FV)').fill('7000')               // o FV volta a ser dado de entrada
    await expect(page.getByTestId('financeira-valor')).toContainText('% a.m.')
    // sem solução (sinais incoerentes): avisa em vez de mostrar número
    await page.getByLabel('Valor presente (PV)').fill('1000')
    await page.getByLabel('Parcela por período (PMT)').fill('200')
    await expect(page.getByTestId('financeira-resultado')).toContainText('Não há solução')
  })

  test('E2E-CAL06 — antecipar parcelas: economia, comparação com aplicar e quitar todas', async ({ page }) => {
    await page.goto('/calculadoras/antecipacao')
    await expect(page.getByTestId('antecipacao-economia')).toContainText('R$')
    await expect(page.getByTestId('antecipacao-comparacao')).toBeVisible()
    const antes = await page.getByTestId('antecipacao-paga-hoje').innerText()
    await page.getByRole('button', { name: /quitar todas/i }).click()
    await expect(page.getByTestId('antecipacao-paga-hoje')).not.toHaveText(antes)
    await page.getByLabel('Quantas parcelas antecipar').fill('99')
    await expect(page.getByTestId('antecipacao-resultado')).toContainText('mais parcelas do que as que faltam')
  })

  test('E2E-CAL07 — HP-12C: exemplo guiado editável e teclado do computador', async ({ page }) => {
    await page.goto('/calculadoras/hp12c')
    const visor = page.getByTestId('hp-visor')
    await expect(visor).toHaveText('0,00')

    // exemplo "Valor futuro" com os valores padrão: 1000 CHS PV 12 n 1 i FV
    await page.getByTestId('hp-exemplo-executar').first().click()
    await expect(visor).toHaveText('1126,83')

    // altera o valor aplicado do exemplo e executa de novo
    await page.getByLabel('Valor futuro: Valor aplicado (R$)').fill('2000')
    await page.getByLabel('Valor futuro: Meses').fill('24')
    await page.getByLabel('Valor futuro: Taxa (% a.m.)').fill('2')
    await page.getByTestId('hp-exemplo-executar').first().click()
    await expect(visor).toHaveText('3216,87')

    // valor inválido desabilita o botão
    await page.getByLabel('Valor futuro: Meses').fill('abc')
    await expect(page.getByTestId('hp-exemplo-executar').first()).toBeDisabled()

    // teclado do computador: 3 ENTER 4 + 5 × → 35
    await page.getByTestId('hp-reiniciar').click()
    await page.keyboard.type('3')
    await page.keyboard.press('Enter')
    await page.keyboard.type('4+5*')
    await expect(visor).toHaveText('35,00')

    // teclas na tela: g BEG acende o anunciador
    await page.getByTestId('hp-tecla-G').click()
    await page.getByTestId('hp-tecla-7').click()
    await expect(page.getByTestId('hp-anunciadores')).toContainText('BEGIN')
  })
})
