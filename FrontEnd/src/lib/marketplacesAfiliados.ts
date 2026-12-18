// Catálogo dos marketplaces do assistente de compras + montagem do link de afiliado.
// Parte pura (sem rede nem DOM): usada pela página /admin/afiliados e, depois, pelo
// módulo de pesquisa de preços. As instruções descrevem o caminho geral de cada
// programa; os painéis mudam com o tempo, então o texto sempre manda conferir o
// formato do link no próprio painel do programa.

export interface MarketplaceAfiliado {
  slug: string
  nome: string
  /** Onde o admin se cadastra no programa de afiliados (null = depende da loja). */
  portal: { rotulo: string; url: string } | null
  rotuloId: string
  ajudaId: string
  /** Sugestão de modelo (só quando o formato é conhecido); '' = o painel entrega o link pronto. */
  exemploModelo: string
  passos: string[]
  observacao?: string
}

const PASSOS_REDE = [
  'Essas lojas costumam operar o programa de afiliados por uma rede (Awin, Lomadee, Afilio…). Procure "Afiliados" ou "Parceiros" no rodapé do site da loja para saber qual.',
  'Cadastre-se na rede indicada e peça a participação no programa da loja. A aprovação costuma ser manual.',
  'Com a participação aprovada, use o gerador de links (deep link) da rede com o endereço de um produto da loja.',
  'Copie o link gerado, troque o endereço do produto por {url_codificada} e o seu código de afiliado por {id}. Esse é o modelo.',
]

export const MARKETPLACES_AFILIADOS: MarketplaceAfiliado[] = [
  {
    slug: 'mercadolivre', nome: 'Mercado Livre',
    portal: { rotulo: 'Programa de Afiliados do Mercado Livre', url: 'https://www.mercadolivre.com.br/afiliados' },
    rotuloId: 'ID ou etiqueta de afiliado',
    ajudaId: 'Aparece no painel do programa, junto dos links gerados.',
    exemploModelo: '',
    passos: [
      'Entre com a sua conta do Mercado Livre e peça a adesão ao Programa de Afiliados.',
      'Depois de aprovado, abra o painel do programa e use o gerador de links com o endereço de um produto.',
      'O painel entrega um link curto de afiliado por produto. Copie um deles e veja se o formato permite um modelo.',
      'Se o link tiver o seu código em algum parâmetro, monte o modelo trocando o endereço do produto por {url} e o código por {id}. Se o painel só entrega links curtos prontos, deixe o modelo em branco e guarde só o identificador.',
      'Pesquisa direta (opcional, recomendada): em developers.mercadolivre.com.br crie um aplicativo e anote o Client ID e o Client Secret. Rode definir_secrets_lojas.bat (opção 1) para guardá-los como secrets (ML_CLIENT_ID e ML_CLIENT_SECRET). Com isso o assistente consulta a API do Mercado Livre, com preço e frete reais para o CEP do usuário, sem gastar a IA dele.',
    ],
  },
  {
    slug: 'amazon', nome: 'Amazon',
    portal: { rotulo: 'Amazon Associados Brasil', url: 'https://associados.amazon.com.br' },
    rotuloId: 'ID de rastreamento (tag)',
    ajudaId: 'Algo como seunome-20; fica no topo do painel do Associados.',
    exemploModelo: '{url}?tag={id}',
    passos: [
      'Cadastre-se no Amazon Associados Brasil com a sua conta Amazon e informe o site ou canal onde os links serão usados.',
      'O programa costuma exigir algumas vendas qualificadas nas primeiras semanas para manter a conta; confira as regras vigentes no portal.',
      'O seu ID de rastreamento aparece no topo do painel. Qualquer link de produto da Amazon vira link de afiliado ao receber ?tag=SEU-ID.',
      'Use o modelo sugerido. Se o endereço do produto já tiver "?", o assistente troca por "&" sozinho.',
      'Pesquisa direta (opcional, recomendada): na Central de Associados abra Ferramentas > Creators API e crie as credenciais (Credential ID e Secret). Rode definir_secrets_lojas.bat (opção 2) para guardá-las (AMAZON_CREATORS_ID e AMAZON_CREATORS_SECRET). Com elas o assistente consulta a Amazon e usa o ID de rastreamento acima como tag. Requisitos da Amazon: conta de Associados APROVADA e pelo menos 10 vendas qualificadas nos últimos 30 dias; a liberação leva até 48 h e o acesso é revogado após 30 dias sem venda qualificada. Enquanto isso não for atendido, deixe só a tag e o modelo acima: as ofertas da Amazon achadas pela IA já saem com o seu link. A Amazon não informa frete e prazo nessa consulta.',
    ],
  },
  {
    slug: 'shopee', nome: 'Shopee',
    portal: { rotulo: 'Programa de Afiliados Shopee', url: 'https://affiliate.shopee.com.br' },
    rotuloId: 'ID de afiliado',
    ajudaId: 'Fica no seu perfil do painel de afiliados.',
    exemploModelo: '',
    passos: [
      'Entre com a sua conta Shopee e se inscreva no Programa de Afiliados.',
      'No painel, use o "Link personalizado": cole o endereço de um produto e o painel devolve um link curto de afiliado.',
      'Como o link é gerado por produto, deixe o modelo em branco e guarde só o seu ID de afiliado.',
    ],
  },
  {
    slug: 'magalu', nome: 'Magazine Luiza',
    portal: { rotulo: 'Parceiro Magalu', url: 'https://www.parceiromagalu.com.br' },
    rotuloId: 'Apelido da sua loja de parceiro',
    ajudaId: 'É o nome que você escolhe ao criar a sua loja no Parceiro Magalu.',
    exemploModelo: '',
    passos: [
      'Cadastre-se no Parceiro Magalu e crie a sua loja de parceiro.',
      'O programa usa uma vitrine com o seu apelido; os produtos dessa vitrine levam o seu código de parceiro.',
      'Guarde aqui o apelido da loja. Se o painel mostrar um formato de link com parâmetros, monte o modelo com {url} e {id}; senão, deixe em branco.',
    ],
  },
  {
    slug: 'aliexpress', nome: 'AliExpress',
    portal: { rotulo: 'AliExpress Portals', url: 'https://portals.aliexpress.com' },
    rotuloId: 'Tracking ID',
    ajudaId: 'Fica nas configurações do AliExpress Portals.',
    exemploModelo: '',
    passos: [
      'Cadastre-se no AliExpress Portals e aguarde a aprovação.',
      'No gerador de links do portal, cole o endereço de um produto e copie o link de afiliado gerado.',
      'Guarde o seu Tracking ID. Se o link gerado aceitar o endereço do produto como parâmetro, monte o modelo com {url_codificada} e {id}.',
    ],
  },
  {
    slug: 'americanas', nome: 'Americanas', portal: null,
    rotuloId: 'Código de afiliado na rede',
    ajudaId: 'O código que a rede (Awin, Lomadee…) dá a você.',
    exemploModelo: 'https://www.awin1.com/cread.php?awinmid=ID_DA_LOJA&awinaffid={id}&ued={url_codificada}',
    passos: PASSOS_REDE,
    observacao: 'O exemplo é o formato de deep link da Awin; ID_DA_LOJA é o número da loja na rede. Confirme no painel da rede que a loja participa.',
  },
  {
    slug: 'casasbahia', nome: 'Casas Bahia', portal: null,
    rotuloId: 'Código de afiliado na rede',
    ajudaId: 'O código que a rede (Awin, Lomadee…) dá a você.',
    exemploModelo: 'https://www.awin1.com/cread.php?awinmid=ID_DA_LOJA&awinaffid={id}&ued={url_codificada}',
    passos: PASSOS_REDE,
    observacao: 'O exemplo é o formato de deep link da Awin; ID_DA_LOJA é o número da loja na rede. Confirme no painel da rede que a loja participa.',
  },
  {
    slug: 'kabum', nome: 'KaBuM!', portal: null,
    rotuloId: 'Código de afiliado na rede',
    ajudaId: 'O código que a rede (Awin, Lomadee…) dá a você.',
    exemploModelo: 'https://www.awin1.com/cread.php?awinmid=ID_DA_LOJA&awinaffid={id}&ued={url_codificada}',
    passos: PASSOS_REDE,
    observacao: 'O exemplo é o formato de deep link da Awin; ID_DA_LOJA é o número da loja na rede. Confirme no painel da rede que a loja participa.',
  },
]

export interface ConfigAfiliadoLeve { identificador?: string | null; modelo_link?: string | null; ativo?: boolean }

/**
 * Monta o link de afiliado de um produto. Devolve null quando não dá (sem modelo, sem
 * identificador que o modelo exige, desativado ou endereço de produto que não é http/https).
 * Se o modelo termina o produto com "?" e o endereço já tem parâmetros, usa "&".
 */
export function montarLinkAfiliado(cfg: ConfigAfiliadoLeve | null | undefined, urlProduto: string): string | null {
  const modelo = cfg?.modelo_link?.trim()
  if (!cfg || cfg.ativo === false || !modelo) return null
  let produto: URL
  try { produto = new URL(urlProduto) } catch { return null }
  if (produto.protocol !== 'https:' && produto.protocol !== 'http:') return null
  const id = cfg.identificador?.trim() ?? ''
  if (modelo.includes('{id}') && !id) return null

  const ajustado = produto.search ? modelo.replace('{url}?', '{url}&') : modelo
  const link = ajustado
    .replace(/\{url_codificada\}/g, encodeURIComponent(produto.toString()))
    .replace(/\{url\}/g, produto.toString())
    .replace(/\{id\}/g, encodeURIComponent(id))
  try { return new URL(link).protocol === 'https:' ? link : null } catch { return null }
}
