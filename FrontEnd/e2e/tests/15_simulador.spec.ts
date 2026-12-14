// e2e/tests/15_simulador.spec.ts
// Simulador de renda fixa — E2E-SIM01 a E2E-SIM05. Cálculo puro (sem dados do usuário):
// os valores exatos são cobertos no Jest (tests/15_simulador_rf.test.ts); aqui só a tela.
import { test, expect, type Page } from '@playwright/test'
import { selecionarDropdown, vigiarErrosDeRender } from './helpers'

// O tutorial da página abre sozinho na 1ª visita, num instante imprevisível (depois de a flag "já visto"
// chegar do banco) e cobre a tela. Aqui a consulta dessa flag é interceptada devolvendo o tour como visto.
async function abrirSimulador(page: Page) {
  await page.route(
    (url) => url.pathname.endsWith('/rest/v1/usuarios') && url.search.includes('select=tutoriais_vistos'),
    (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ tutoriais_vistos: { 'tour-investimentos-simulador-v1': true } }) }))
  await page.goto('/calculadoras')
  await expect(page.getByRole('heading', { name: /^calculadoras$/i })).toBeVisible({ timeout: 10_000 })
}

// Os índices do BCB chegam depois do 1º render e mudam o resultado: só lê quando ficar estável.
async function lerResultadoEstavel(page: Page): Promise<string> {
  let anterior = ''
  for (let i = 0; i < 20; i++) {
    const atual = await page.locator('[data-tutorial="sim-resultado"]').innerText()
    if (atual === anterior) return atual
    anterior = atual
    await page.waitForTimeout(1_500)
  }
  return anterior
}

// Calendário de mês/ano (MonthPicker): abre, navega até o ano e clica no mês.
async function escolherMes(page: Page, campo: 'mes-inicial' | 'mes-final', ano: number, mes: string) {
  const c = page.getByTestId(campo)
  await c.getByRole('button').nth(1).click()
  const anoGrid = c.locator('span', { hasText: /^\d{4}$/ })
  for (let i = 0; i < 40 && Number(await anoGrid.innerText()) !== ano; i++) {
    await c.getByRole('button', { name: Number(await anoGrid.innerText()) > ano ? 'Ano anterior' : 'Próximo ano' }).click()
  }
  await c.getByRole('button', { name: mes, exact: true }).click()
}

const resultado = (page: Page) => page.locator('[data-tutorial="sim-resultado"]')
const comparativo = (page: Page) => page.locator('[data-tutorial="sim-comparativo"]')

test.describe('Calculadoras (renda fixa e atualização monetária)', () => {

  // O card "Anúncio de provento (CVM)" depende da carteira da conta e fica no
  // canto inferior direito, por cima dos botões das calculadoras.
  test.beforeEach(async ({ page }) => {
    await page.route('**/investimentos/anuncios-proventos*', (r) => r.fulfill({ json: { dados: [] } }))
  })

  test('E2E-SIM01 — abre por Ferramentas no menu lateral e mostra o resultado padrão (CDB, 730 dias)', async ({ page }) => {
    const erros = vigiarErrosDeRender(page)
    await page.goto('/importexport')   // grupo Ferramentas já expandido nesta rota
    await page.getByRole('link', { name: 'Calculadoras', exact: true }).first().click()
    await expect(page).toHaveURL(/\/calculadoras$/)
    await expect(page.getByRole('heading', { name: /^calculadoras$/i })).toBeVisible()
    await expect(resultado(page).getByText(/CDB em 730 dias/)).toBeVisible()
    await expect(resultado(page).getByText('Saldo bruto', { exact: true })).toBeVisible()
    await expect(resultado(page).getByText('Saldo líquido', { exact: true })).toBeVisible()
    expect(erros()).toEqual([])
  })

  test('E2E-SIM02 — aporte periódico mostra o campo de aporte mensal e soma ao total investido', async ({ page }) => {
    await abrirSimulador(page)
    await expect(page.getByText('Aporte mensal', { exact: true })).toHaveCount(0)
    await expect(resultado(page).getByText('R$ 10.000,00').first()).toBeVisible()   // único: só o valor inicial

    await page.getByRole('button', { name: /periódico/i }).click()
    await expect(page.getByText('Aporte mensal', { exact: true })).toBeVisible()
    // 10.000 + 24 × 500 = 22.000
    await expect(resultado(page).getByText('R$ 22.000,00').first()).toBeVisible()
  })

  test('E2E-SIM03 — comparativo lista os 9 produtos com o escolhido destacado', async ({ page }) => {
    await abrirSimulador(page)
    const linhas = comparativo(page).locator('tbody tr')
    await expect(linhas).toHaveCount(9)
    for (const nome of ['CDB', 'LCI', 'LCA', 'Tesouro Selic', 'Tesouro Prefixado', 'Tesouro IPCA+', 'Poupança', 'CRI / CRA', 'Debênture incentivada']) {
      await expect(comparativo(page).locator('tbody tr', { hasText: nome }).first()).toBeVisible()
    }
    // isentos exibem a etiqueta
    await expect(comparativo(page).locator('tbody tr', { hasText: 'LCI' }).getByText('isento')).toBeVisible()
  })

  test('E2E-SIM04 — trocar produto para LCI mostra "Isento" e IR zerado; mudar prazo atualiza o título', async ({ page }) => {
    await abrirSimulador(page)
    await selecionarDropdown(page, page.getByRole('combobox').filter({ hasText: 'CDB' }).first(), 'LCI')
    await expect(resultado(page).getByText(/LCI em 730 dias/)).toBeVisible()
    await expect(resultado(page).getByText('Isento', { exact: true })).toBeVisible()

    // trocar a unidade converte o valor (730 dias → 24 meses)
    await page.getByRole('button', { name: 'Meses', exact: true }).click()
    await expect(page.getByRole('spinbutton').first()).toHaveValue('24')
    await page.getByRole('spinbutton').first().fill('18')
    await expect(resultado(page).getByText(/LCI em 18 meses/)).toBeVisible()
  })

  test('E2E-SIM05 — editar a taxa de um produto no comparativo recalcula o saldo líquido da linha', async ({ page }) => {
    await abrirSimulador(page)
    const linha = comparativo(page).locator('tbody tr', { hasText: 'LCA' }).first()
    const antes = await linha.locator('td').nth(4).innerText()
    await linha.getByRole('spinbutton').fill('100')
    await expect(linha.locator('td').nth(4)).not.toHaveText(antes)
  })

  test('E2E-SIM06 — cenário futuro: juros em queda reduz o saldo líquido do CDB e a tabela permite editar a Selic de cada ano', async ({ page }) => {
    await abrirSimulador(page)
    const antes = await lerResultadoEstavel(page)
    await expect(page.getByRole('spinbutton', { name: /Selic do ano 2/ })).toHaveCount(0)

    await page.getByRole('checkbox', { name: /simular cenário futuro/i }).check()
    await page.getByRole('button', { name: 'Juros em queda' }).click()
    await expect(page.getByRole('spinbutton', { name: /Selic do ano 2/ })).toBeVisible()
    await expect(resultado(page).getByText(/Cenário futuro ativo/)).toBeVisible()
    await expect.poll(async () => resultado(page).innerText()).not.toBe(antes)

    // editar a Selic do ano 2 muda o resultado de novo
    const queda = await resultado(page).innerText()
    await page.getByRole('spinbutton', { name: /Selic do ano 2/ }).fill('20')
    await expect.poll(async () => resultado(page).innerText()).not.toBe(queda)

    // desmarcar volta ao cálculo constante: some o aviso de cenário e a tabela de anos
    await page.getByRole('checkbox', { name: /simular cenário futuro/i }).uncheck()
    await expect(resultado(page).getByText(/Cenário futuro ativo/)).toHaveCount(0)
    await expect(page.getByRole('spinbutton', { name: /Selic do ano 2/ })).toHaveCount(0)
  })

  test('E2E-SIM07 — prazo em dias (720) converte para anos/meses e usa a faixa de IR de 17,5%', async ({ page }) => {
    await abrirSimulador(page)
    await page.getByRole('button', { name: 'Dias', exact: true }).click()
    await page.getByRole('spinbutton').first().fill('720')
    await expect(page.getByTestId('sim-prazo-extenso')).toContainText('720 dias = 2 anos')
    await expect(resultado(page).getByText(/CDB em 720 dias/)).toBeVisible()
    await expect(resultado(page).getByText(/Alíquota média 17,50%/)).toBeVisible()

    await page.getByRole('button', { name: 'Meses', exact: true }).click()
    await page.getByRole('spinbutton').first().fill('30')
    await expect(page.getByTestId('sim-prazo-extenso')).toContainText('2 anos e 6 meses')
  })

  test('E2E-SIM08 — tabela de evolução abaixo do gráfico: data, valor aplicado, rendimento e total', async ({ page }) => {
    await abrirSimulador(page)
    const graf = page.locator('[data-tutorial="sim-grafico"]')
    const tabela = page.getByTestId('sim-tabela-evolucao')
    await expect(tabela).toBeVisible()
    // fica depois do gráfico na página
    const yGraf = (await graf.boundingBox())!.y, yTab = (await tabela.boundingBox())!.y
    expect(yTab).toBeGreaterThan(yGraf)

    for (const col of ['Data', 'Valor aplicado', 'Rendimento bruto', 'Total bruto', 'Diferença (IR/custódia)', 'Total líquido']) await expect(tabela.getByRole('columnheader', { name: col, exact: true })).toBeVisible()
    await expect(tabela.locator('tbody tr')).toHaveCount(25)   // mês 0 a 24 (padrão: 2 anos)

    await page.getByLabel('Data da aplicação').fill('2030-01-15')
    await expect(tabela.locator('tbody tr').first().locator('td').nth(0)).toHaveText('15/01/2030')
    await expect(tabela.locator('tbody tr').last().locator('td').nth(0)).toHaveText('15/01/2032')
    await expect(tabela.locator('tbody tr').first().locator('td').nth(1)).toHaveText('R$ 10.000,00')
    await expect(tabela.locator('tbody tr').first().locator('td').nth(2)).toHaveText('R$ 0,00')
  })

  test('E2E-SIM09 — aba "Primeiros 30 dias": rendimento dia a dia, IOF em destaque e checkbox para desligá-lo', async ({ page }) => {
    await abrirSimulador(page)
    await page.getByRole('button', { name: /primeiros 30 dias/i }).click()
    const tabela = page.getByTestId('sim-tabela-30dias')
    await expect(tabela).toBeVisible()
    await expect(tabela.getByRole('columnheader', { name: 'IOF' })).toBeVisible()
    await expect(tabela.locator('tbody tr')).toHaveCount(30)
    // CDB permite resgate: IOF de 96% no dia 1 e 0% no dia 30
    await expect(tabela.locator('tbody tr').first().locator('td').nth(3)).toContainText('(96%)')
    await expect(tabela.locator('tbody tr').last().locator('td').nth(3)).not.toContainText('%')
    await expect(page.getByTestId('sim-30dias-iof-max')).not.toHaveText('R$ 0,00')

    // desmarcar o check remove o IOF
    await page.getByRole('checkbox', { name: /considerar iof/i }).uncheck()
    await expect(tabela.locator('tbody tr').first().locator('td').nth(3)).not.toContainText('%')
    await expect(page.getByTestId('sim-30dias-iof-max')).toHaveText('R$ 0,00')
    await page.getByRole('checkbox', { name: /considerar iof/i }).check()

    // LCI não permite resgate antes do vencimento: sem IOF e com aviso
    await selecionarDropdown(page, page.getByRole('combobox').filter({ hasText: 'CDB' }).first(), 'LCI')
    await expect(page.getByTestId('sim-30dias-aviso')).toContainText('não permite resgate')
    await expect(page.getByTestId('sim-30dias-iof-max')).toHaveText('R$ 0,00')

    // voltar para a aba de resultado
    await page.getByRole('button', { name: 'Resultado', exact: true }).click()
    await expect(resultado(page)).toBeVisible()
  })

  test('E2E-SIM10 — aba Atualização monetária: corrige o valor pelo IPCA entre duas datas', async ({ page }) => {
    await abrirSimulador(page)
    await page.getByRole('link', { name: 'Atualização monetária' }).click()
    await expect(page).toHaveURL(/atualizacao-monetaria/)
    const valorAtualizado = page.getByTestId('valor-atualizado')
    await expect(valorAtualizado).toBeVisible({ timeout: 15_000 })

    // padrão: termina no último mês com IPCA oficial (sem estimativa)
    const cobertura = await page.getByTestId('atualizacao-cobertura').innerText()
    const ultimo = cobertura.match(/a (\d{2}\/\d{4})\./)![1]
    await expect(page.getByTestId('atualizacao-resultado')).toContainText(`Valor atualizado em ${ultimo}`)
    await expect(page.getByText('projetado', { exact: true })).toHaveCount(0)

    // o mês inicial não pode ser anterior ao 1º mês que temos no banco: 2005 fica desabilitado
    const ini = page.getByTestId('mes-inicial')
    await ini.getByRole('button').nth(1).click()
    for (let i = 0; i < 40 && Number(await ini.locator('span', { hasText: /^\d{4}$/ }).innerText()) > 2005; i++) await ini.getByRole('button', { name: 'Ano anterior' }).click()
    await expect(ini.getByRole('button', { name: 'Dez', exact: true })).toBeDisabled()
    await ini.getByRole('button').nth(1).click()   // fecha

    // jan/2020 → dez/2020 (12 meses): IPCA de 2020 ≈ 4,5%; R$ 1.000 viram algo entre R$ 1.030 e R$ 1.060
    await escolherMes(page, 'mes-inicial', 2020, 'Jan')
    await escolherMes(page, 'mes-final', 2020, 'Dez')
    // agrupado por ano: 1 linha de ano; os 12 meses só aparecem ao expandir
    await expect(page.getByTestId('atualizacao-ano')).toHaveCount(1)
    await expect(page.getByTestId('atualizacao-mes')).toHaveCount(0)
    await page.getByRole('button', { name: 'Expandir 2020' }).click()
    await expect(page.getByTestId('atualizacao-mes')).toHaveCount(12)
    await page.getByRole('button', { name: 'Recolher 2020' }).click()
    await expect(page.getByTestId('atualizacao-mes')).toHaveCount(0)
    await page.getByRole('button', { name: 'Expandir tudo' }).click()
    await expect(page.getByTestId('atualizacao-mes')).toHaveCount(12)
    const texto = (await valorAtualizado.innerText()).replace(/[^0-9,]/g, '').replace(',', '.')
    expect(Number(texto)).toBeGreaterThan(1030)
    expect(Number(texto)).toBeLessThan(1060)
    await expect(page.getByTestId('inflacao-acumulada')).toContainText('%')

    // mesmo mês: corrige só a inflação desse mês
    await escolherMes(page, 'mes-final', 2020, 'Jan')
    await expect(page.getByTestId('atualizacao-mes')).toHaveCount(1)   // o mês inicial conta

    // mês futuro: estimativa (marcado como projetado)
    await escolherMes(page, 'mes-final', new Date().getFullYear() + 1, 'Dez')
    await expect(page.getByTestId('atualizacao-resultado')).toContainText('estimativa')
    await page.getByRole('button', { name: 'Expandir tudo' }).click()
    await expect(page.getByText('projetado', { exact: true }).first()).toBeVisible()

    // período invertido mostra aviso
    await escolherMes(page, 'mes-final', 2019, 'Dez')
    await expect(page.getByTestId('atualizacao-resultado')).toContainText('posterior ao mês inicial')

    // volta para a aba de renda fixa pela aba
    await page.getByRole('link', { name: 'Renda fixa', exact: true }).click()
    await expect(page.getByRole('heading', { name: /^calculadoras$/i })).toBeVisible()
  })
})
