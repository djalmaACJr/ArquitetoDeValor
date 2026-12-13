/** Texto selecionado numa nota só vira expressão se parecer uma conta (ao menos
    um dígito, e só dígitos/operadores/parênteses). Lê no formato brasileiro:
    ponto de milhar some e vírgula vira o decimal. */
export function paraExpressao(texto: string): string | null {
  const antesDoIgual = texto.split('=')[0].trim()
  if (!/\d/.test(antesDoIgual) || !/^[\d\s.,+\-*/×÷()]+$/.test(antesDoIgual)) return null
  return antesDoIgual
    .replace(/(?<![\d.,])[1-9]\d{0,2}(?:\.\d{3})+(?![\d.])/g, n => n.replace(/\./g, ''))
    .replace(/,/g, '.')
}
