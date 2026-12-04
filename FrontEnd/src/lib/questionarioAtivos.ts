// ============================================================
// Questionário de avaliação de ativos — definições PADRÃO por tipo
//
// Cada pergunta pertence a um critério (Fundamentos e governança /
// Crescimento e resiliência / Geração de renda / Margem de segurança e
// valuation) e tem 5 opções (índice 0..4); quanto maior o índice, mais
// favorável a resposta. A nota final (0..10) é a média PONDERADA por
// critério (pesos somam 100).
//
// Este arquivo é a SEMENTE (default). O usuário pode sobrepor por tipo
// (e, no caso de FII, por CATEGORIA — Tijolo/Papel/FoF/Desenvolvimento/
// FIAGRO/Outro têm riscos bem diferentes entre si) com um questionário
// customizado (manual ou gerado por IA) guardado em arqvalor.inv_questionarios
// — ver useInvQuestionarios.
//
// Respostas são persistidas em inv_ativos.questionario_respostas
// ({pergunta_id: indice 0..4}) e a nota em inv_ativos.nota_usuario.
// ============================================================
import type { TipoAtivoInvestimento, CategoriaFII } from './constants'
import { CRITERIOS_QUESTAO, PESOS_SUGERIDOS_POR_PERFIL, CATEGORIAS_FII } from './constants'
import type { PerguntaAvaliacao, PesosCriterio } from '../types'

// Pesos padrão quando não há perfil/custom — perfil Moderado (equilibrado).
export const PESOS_PADRAO: PesosCriterio = { ...PESOS_SUGERIDOS_POR_PERFIL.MODERADO }

// ── Perguntas base (comuns a todos os tipos) ───────────────────
// 12 perguntas cobrindo os 4 critérios. Garante o mínimo por tipo;
// tipos com perguntas específicas as acrescentam. É só a SEMENTE — o
// Mentor (IA) gera o questionário completo (40 questões, 10 por critério).
const PERGUNTAS_BASE: PerguntaAvaliacao[] = [
  // Fundamentos
  {
    id: 'f_solidez',
    criterio: 'FUNDAMENTOS',
    texto: 'Quão sólida é a saúde financeira do ativo/emissor (lucro, dívida, caixa)?',
    opcoes: ['Muito fraca', 'Fraca', 'Razoável', 'Boa', 'Excelente'],
  },
  {
    id: 'f_governanca',
    criterio: 'FUNDAMENTOS',
    texto: 'Como você avalia a governança, gestão e transparência?',
    opcoes: ['Muito ruim', 'Ruim', 'Mediana', 'Boa', 'Excelente'],
  },
  {
    id: 'f_risco',
    criterio: 'FUNDAMENTOS',
    texto: 'O risco deste ativo é compatível com a sua tolerância?',
    opcoes: ['Muito acima do que tolero', 'Acima', 'Compatível', 'Abaixo', 'Bem abaixo'],
  },
  {
    id: 'f_liquidez',
    criterio: 'FUNDAMENTOS',
    texto: 'A liquidez do ativo atende à sua necessidade de resgate?',
    opcoes: ['Não atende', 'Atende mal', 'Parcialmente', 'Atende bem', 'Atende totalmente'],
  },
  // Crescimento
  {
    id: 'c_perspectiva',
    criterio: 'CRESCIMENTO',
    texto: 'Qual a perspectiva de valorização no horizonte que pretende manter?',
    opcoes: ['Em queda', 'Estagnada', 'Estável', 'Em alta', 'Em forte alta'],
  },
  {
    id: 'c_setor',
    criterio: 'CRESCIMENTO',
    texto: 'Como está o momento do setor/segmento deste ativo?',
    opcoes: ['Em declínio', 'Estagnado', 'Estável', 'Em crescimento', 'Em forte expansão'],
  },
  {
    id: 'c_vantagem',
    criterio: 'CRESCIMENTO',
    texto: 'O ativo tem diferencial competitivo frente a alternativas similares?',
    opcoes: ['Nenhum', 'Pouco', 'Moderado', 'Forte', 'Muito forte'],
  },
  // Geração de renda
  {
    id: 'd_historico',
    criterio: 'DIVIDENDOS',
    texto: 'O histórico de distribuição de proventos é consistente?',
    opcoes: ['Não distribui', 'Muito irregular', 'Irregular', 'Consistente', 'Muito consistente'],
  },
  {
    id: 'd_sustentabilidade',
    criterio: 'DIVIDENDOS',
    texto: 'A distribuição é sustentável (não compromete o caixa/futuro do ativo)?',
    opcoes: ['Insustentável', 'Frágil', 'Razoável', 'Sustentável', 'Muito sólida'],
  },
  {
    id: 'd_yield',
    criterio: 'DIVIDENDOS',
    texto: 'O retorno em proventos (yield) é atrativo frente às alternativas?',
    opcoes: ['Bem abaixo', 'Abaixo', 'Na média', 'Acima', 'Bem acima'],
  },
  // Margem de segurança e valuation
  {
    id: 'v_preco_justo',
    criterio: 'VALUATION',
    texto: 'O preço atual está atrativo frente ao valor justo estimado (margem de segurança)?',
    opcoes: ['Muito caro', 'Caro', 'Justo', 'Barato', 'Muito barato'],
  },
  {
    id: 'v_historico',
    criterio: 'VALUATION',
    texto: 'Frente ao próprio histórico, os múltiplos atuais (preço) estão caros ou baratos?',
    opcoes: ['Muito caro', 'Caro', 'Na média', 'Barato', 'Muito barato'],
  },
]

// Perguntas específicas adicionais por tipo (enriquecem o default).
// FII é tratado à parte (PERGUNTAS_FII_COMUM + PERGUNTAS_FII_POR_CATEGORIA)
// porque um FII de Papel (CRI/CRA) e um FII de Tijolo (imóveis físicos) têm
// riscos e indicadores praticamente opostos — não faz sentido perguntar
// "vacância dos imóveis" para um fundo que não tem imóvel nenhum.
const PERGUNTAS_POR_TIPO: Partial<Record<TipoAtivoInvestimento, PerguntaAvaliacao[]>> = {
  ACOES: [
    { id: 'a_valuation', criterio: 'VALUATION', texto: 'O preço atual está atrativo frente aos fundamentos (valuation)?',
      opcoes: ['Muito caro', 'Caro', 'Justo', 'Barato', 'Muito barato'] },
    { id: 'a_lucro', criterio: 'CRESCIMENTO', texto: 'Qual a tendência de crescimento de lucros da empresa?',
      opcoes: ['Em queda', 'Estagnado', 'Leve alta', 'Crescente', 'Forte crescimento'] },
  ],
  REIT: [
    { id: 'reit_ocupacao', criterio: 'FUNDAMENTOS', texto: 'Como está a taxa de ocupação dos imóveis do REIT?',
      opcoes: ['Muito baixa', 'Baixa', 'Média', 'Alta', 'Muito alta'] },
  ],
  RENDA_FIXA: [
    { id: 'rf_credito', criterio: 'FUNDAMENTOS', texto: 'Qual o risco de crédito do emissor?',
      opcoes: ['Muito alto', 'Alto', 'Médio', 'Baixo', 'Muito baixo (ou FGC)'] },
    { id: 'rf_indexador', criterio: 'CRESCIMENTO', texto: 'O indexador/taxa combina com o seu objetivo e o cenário?',
      opcoes: ['Não combina', 'Combina pouco', 'Parcialmente', 'Combina bem', 'Perfeito'] },
  ],
  TESOURO_DIRETO: [
    { id: 'td_vencimento', criterio: 'FUNDAMENTOS', texto: 'O vencimento do título está alinhado ao seu objetivo?',
      opcoes: ['Desalinhado', 'Pouco alinhado', 'Parcialmente', 'Alinhado', 'Perfeito'] },
  ],
  CRIPTOMOEDAS: [
    { id: 'cripto_adocao', criterio: 'CRESCIMENTO', texto: 'Qual o nível de adoção e utilidade real do projeto?',
      opcoes: ['Nenhum', 'Especulativo', 'Inicial', 'Crescente', 'Consolidado'] },
  ],
}

// ── FII: perguntas comuns a QUALQUER categoria (P/VP se aplica a todas) ──
const PERGUNTAS_FII_COMUM: PerguntaAvaliacao[] = [
  { id: 'fii_pvp', criterio: 'VALUATION', texto: 'O preço sobre valor patrimonial (P/VP) está favorável?',
    opcoes: ['Muito acima', 'Acima', 'Em linha', 'Abaixo', 'Bem abaixo'] },
]

// ── FII: perguntas ESPECÍFICAS por categoria — um fundo de Papel (CRI/CRA)
// tem riscos de crédito/indexador de carteira; um fundo de Tijolo tem
// vacância/localização de imóveis; um FoF tem diversificação/dupla taxa;
// Desenvolvimento tem risco de obra; FIAGRO tem risco de safra/commodity.
const PERGUNTAS_FII_POR_CATEGORIA: Record<CategoriaFII, PerguntaAvaliacao[]> = {
  TIJOLO: [
    { id: 'fii_tj_vacancia', criterio: 'FUNDAMENTOS', texto: 'Como está a vacância física/financeira dos imóveis do fundo?',
      opcoes: ['Muito alta', 'Alta', 'Média', 'Baixa', 'Muito baixa'] },
    { id: 'fii_tj_qualidade', criterio: 'FUNDAMENTOS', texto: 'Qual a qualidade/localização dos imóveis (classe do ativo, praça consolidada)?',
      opcoes: ['Muito baixa', 'Baixa', 'Mediana', 'Boa', 'Excelente'] },
    { id: 'fii_tj_contratos', criterio: 'CRESCIMENTO', texto: 'Como estão os contratos de locação (prazo, reajuste, risco de renovação atípica)?',
      opcoes: ['Muito desfavoráveis', 'Desfavoráveis', 'Neutros', 'Favoráveis', 'Muito favoráveis'] },
  ],
  PAPEL: [
    { id: 'fii_pp_credito', criterio: 'FUNDAMENTOS', texto: 'Qual a qualidade de crédito média dos CRIs/devedores da carteira?',
      opcoes: ['Muito baixa', 'Baixa', 'Média', 'Alta', 'Muito alta'] },
    { id: 'fii_pp_indexador', criterio: 'CRESCIMENTO', texto: 'O indexador predominante da carteira (IPCA+/CDI+) combina com o cenário de juros/inflação?',
      opcoes: ['Não combina', 'Combina pouco', 'Parcialmente', 'Combina bem', 'Perfeito'] },
    { id: 'fii_pp_inadimplencia', criterio: 'DIVIDENDOS', texto: 'Como está a inadimplência/atraso nos recebíveis da carteira?',
      opcoes: ['Muito alta', 'Alta', 'Moderada', 'Baixa', 'Muito baixa'] },
  ],
  FOF: [
    { id: 'fii_fof_diversificacao', criterio: 'FUNDAMENTOS', texto: 'Qual o nível de diversificação entre os fundos investidos (nº de cotas, setores)?',
      opcoes: ['Muito concentrado', 'Concentrado', 'Moderado', 'Diversificado', 'Muito diversificado'] },
    { id: 'fii_fof_qualidade_alvo', criterio: 'FUNDAMENTOS', texto: 'Qual a qualidade média dos fundos-alvo da carteira?',
      opcoes: ['Muito baixa', 'Baixa', 'Mediana', 'Boa', 'Excelente'] },
    { id: 'fii_fof_taxas', criterio: 'VALUATION', texto: 'O custo da dupla camada de taxas (deste fundo + dos fundos-alvo) é compensado pelo resultado?',
      opcoes: ['Nada compensado', 'Pouco', 'Parcialmente', 'Bem', 'Totalmente'] },
  ],
  DESENVOLVIMENTO: [
    { id: 'fii_dev_execucao', criterio: 'FUNDAMENTOS', texto: 'Qual o risco de execução/atraso das obras em andamento?',
      opcoes: ['Muito alto', 'Alto', 'Moderado', 'Baixo', 'Muito baixo'] },
    { id: 'fii_dev_vendido', criterio: 'CRESCIMENTO', texto: 'Qual o percentual já vendido/locado (VGV) antes da entrega dos projetos?',
      opcoes: ['Muito baixo', 'Baixo', 'Razoável', 'Alto', 'Muito alto'] },
    { id: 'fii_dev_caixa', criterio: 'DIVIDENDOS', texto: 'O fundo mantém geração de caixa/distribuição até a entrega dos projetos?',
      opcoes: ['Nenhuma', 'Pouca', 'Alguma', 'Boa', 'Consistente'] },
  ],
  AGRO: [
    { id: 'fii_agro_safra', criterio: 'FUNDAMENTOS', texto: 'Qual o risco de safra/preço das commodities ligadas à carteira?',
      opcoes: ['Muito alto', 'Alto', 'Moderado', 'Baixo', 'Muito baixo'] },
    { id: 'fii_agro_indexador', criterio: 'CRESCIMENTO', texto: 'O indexador dos CRAs (IPCA+/CDI+) combina com o cenário atual?',
      opcoes: ['Não combina', 'Combina pouco', 'Parcialmente', 'Combina bem', 'Perfeito'] },
    { id: 'fii_agro_concentracao', criterio: 'FUNDAMENTOS', texto: 'Qual o nível de concentração em poucos produtores/sacados?',
      opcoes: ['Muito concentrado', 'Concentrado', 'Moderado', 'Diversificado', 'Muito diversificado'] },
  ],
  OUTRO: [
    { id: 'fii_outro_vacancia', criterio: 'FUNDAMENTOS', texto: 'Como está a vacância/inadimplência dos ativos do fundo (imóveis ou recebíveis)?',
      opcoes: ['Muito alta', 'Alta', 'Média', 'Baixa', 'Muito baixa'] },
  ],
}

// Perguntas PADRÃO (semente) de um tipo: base + específicas. Sempre ≥10.
// Para FII, `categoriaFII` decide o bloco específico (fundos.fii_categoria do
// ativo); sem categoria reconhecida cai em 'OUTRO' (bloco neutro).
export function perguntasPadrao(tipo: TipoAtivoInvestimento, categoriaFII?: CategoriaFII | string | null): PerguntaAvaliacao[] {
  if (tipo === 'FII') {
    const cat = (categoriaFII && (CATEGORIAS_FII as readonly string[]).includes(categoriaFII))
      ? categoriaFII as CategoriaFII : 'OUTRO'
    return [...PERGUNTAS_BASE, ...PERGUNTAS_FII_COMUM, ...PERGUNTAS_FII_POR_CATEGORIA[cat]]
  }
  return [...PERGUNTAS_BASE, ...(PERGUNTAS_POR_TIPO[tipo] ?? [])]
}

// ── Cálculo da nota (média ponderada por critério) ─────────────
// Nota de cada critério = média dos índices respondidos × 2.5 (0..10).
// Nota final = média ponderada pelos pesos dos critérios COM resposta.
// Se nenhum critério com peso > 0 tiver resposta, cai para média simples.
// Retorna null quando nenhuma pergunta foi respondida.
export function calcularNota(
  perguntas: PerguntaAvaliacao[],
  pesos: PesosCriterio,
  respostas: Record<string, number>,
): number | null {
  const notasPorCriterio = new Map<string, number>()
  for (const criterio of CRITERIOS_QUESTAO) {
    const doCriterio = perguntas.filter(
      (p) => p.criterio === criterio &&
        Number.isInteger(respostas[p.id]) && respostas[p.id] >= 0 && respostas[p.id] <= 4,
    )
    if (doCriterio.length === 0) continue
    const soma = doCriterio.reduce((s, p) => s + respostas[p.id], 0)
    notasPorCriterio.set(criterio, (soma / doCriterio.length) * 2.5)
  }
  if (notasPorCriterio.size === 0) return null

  let somaPond = 0
  let somaPeso = 0
  for (const [criterio, nota] of notasPorCriterio) {
    const peso = Math.max(0, pesos[criterio as keyof PesosCriterio] ?? 0)
    somaPond += nota * peso
    somaPeso += peso
  }
  // Fallback: critérios respondidos têm peso 0 → média simples entre eles.
  if (somaPeso === 0) {
    const media = [...notasPorCriterio.values()].reduce((s, n) => s + n, 0) / notasPorCriterio.size
    return Math.round(media * 10) / 10
  }
  return Math.round((somaPond / somaPeso) * 10) / 10
}

// ── Recomendação de compra ────────────────────────────────────
// Compara a nota do ativo e o peso dele na carteira com a fatia ideal DELE
// (meta do tipo rateada pela nota). A alocação do tipo não entra na regra.
// Sem nota ou sem meta definida → sem recomendação.

export type Recomendacao = 'COMPRAR' | 'NEUTRO' | 'AGUARDAR'

// Rateia a meta do tipo entre os ativos dele, proporcional à nota. Ativo sem
// nota fica de fora; sem nenhuma nota no tipo, divide igualmente.
export function idealPorAtivoDoTipo(
  ativos: { ativo_id: string; nota_usuario?: number | null }[],
  metaTipo: number,
): Map<string, number | null> {
  const map = new Map<string, number | null>()
  if (metaTipo <= 0 || ativos.length === 0) return map
  const somaNotas = ativos.reduce((s, a) => s + (a.nota_usuario ?? 0), 0)
  for (const a of ativos) {
    if (somaNotas > 0) map.set(a.ativo_id, a.nota_usuario != null ? metaTipo * (a.nota_usuario / somaNotas) : null)
    else map.set(a.ativo_id, metaTipo / ativos.length)
  }
  return map
}

// Nota de corte padrão; o usuário pode trocar em Configurações.
export const NOTA_CORTE_PADRAO = 5.5

export function recomendacaoCompra(
  nota: number | null,
  pctCarteira: number | null,
  pctIdeal: number | null | undefined,
  notaCorte: number = NOTA_CORTE_PADRAO,
): { recomendacao: Recomendacao; motivo: string } | null {
  if (nota == null || pctCarteira == null || pctIdeal == null) return null

  // 2 casas, como a tela mostra — evita "1,50% < 1,50%".
  const atual = Math.round(pctCarteira * 100) / 100
  const ideal = Math.round(pctIdeal * 100) / 100

  const corte = notaCorte.toLocaleString('pt-BR')
  if (nota > notaCorte && atual < ideal) {
    return { recomendacao: 'COMPRAR', motivo: `Nota acima de ${corte} e peso na carteira abaixo do ideal` }
  }
  if (nota < Math.min(5, notaCorte)) return { recomendacao: 'AGUARDAR', motivo: 'Nota baixa — reavalie o ativo' }
  if (atual > ideal) return { recomendacao: 'AGUARDAR', motivo: 'Peso na carteira acima do ideal' }
  return {
    recomendacao: 'NEUTRO',
    motivo: atual < ideal ? `Abaixo do ideal, mas a nota não passa de ${corte}` : 'Peso na carteira igual ao ideal',
  }
}
