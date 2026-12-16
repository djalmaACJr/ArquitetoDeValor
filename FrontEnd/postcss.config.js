// Acessibilidade — tamanho da fonte (lib/tamanhoFonte.ts): toda declaração
// `font-size` em px/rem vira `calc(<valor> * var(--fonte-escala, 1))`. O app usa
// centenas de tamanhos fixos em px (`text-[15px]`), então mexer no font-size da
// raiz não escalaria nada, e `zoom` no <html> quebra vh/vw, painéis `fixed`
// posicionados por JS e dropdowns em portal. Com escala 1 (padrão) nada muda.
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

const escalaFonte = () => ({
  postcssPlugin: 'escala-fonte',
  Declaration: {
    'font-size'(decl) {
      const v = decl.value.trim()
      if (v.includes('--fonte-escala')) return
      if (!/^-?\d*\.?\d+(px|rem)$/.test(v)) return
      decl.value = `calc(${v} * var(--fonte-escala, 1))`
    },
  },
})
escalaFonte.postcss = true

export default {
  // Depois do Tailwind, para enxergar as classes utilitárias já geradas.
  plugins: [tailwindcss(), escalaFonte(), autoprefixer()],
}
