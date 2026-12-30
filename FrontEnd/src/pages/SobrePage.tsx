import { useState } from 'react'
import {
  LayoutDashboard, List, CreditCard, Tag, Target, ArrowLeftRight,
  FileText, GitCompare, Repeat2, TrendingUp, Bell, Bot, Sparkles,
  ShieldCheck, HelpCircle, Heart, Wallet,
  ChevronDown, ChevronRight, CalendarClock, Landmark, StickyNote,
} from 'lucide-react'
import { APP_VERSION, getVersionInfo } from '../config/version'

// Histórico de versões anteriores — cada entrada é o "destaque" que já foi
// exibido em "Versão atual" numa release passada. Guardado aqui (recolhido
// por padrão) em vez de descartado ao trocar o destaque da versão corrente.
interface VersaoAnterior {
  versao: string
  /** Data de lançamento, AAAA-MM-DD. */
  data:   string
  titulo: string
  icone:  React.ReactNode
  itens:  { t: string; d: string }[]
}

// Quantas versões anteriores aparecem direto; o resto fica em "Versões mais antigas".
const VERSOES_RECENTES = 5

// AAAA-MM-DD → DD/MM/AAAA (sem passar por Date: evita virar o dia por fuso)
const fmtDataVersao = (iso: string) => iso.split('-').reverse().join('/')

// Data do primeiro commit do projeto.
const DATA_INICIO_PROJETO = '2026-04-05'

const VERSOES_ANTERIORES: VersaoAnterior[] = [
  {
    versao: '14.0',
    data:   '2026-12-17',
    titulo: 'Novo módulo Agenda e menu reorganizado',
    icone:  <Sparkles size={16} />,
    itens: [
      { t: '📅 Módulo Agenda', d: 'calendário estilo Google/Outlook com visões Dia, Semana, Mês e Ano, eventos com horário, cor e local (clique num horário ou dia para criar) e os eventos da B3 junto. Fica no menu depois de Portfólio e antes de Murais. Eventos podem durar vários dias, repetir (diário, semanal, mensal, anual) e ser arrastados para outro horário ou dia (a alça no fim do evento muda a duração). Pelo botão "Publicar agenda" você assina sua Agenda em outro calendário (Google, Outlook/Hotmail, Apple e qualquer um que aceite link ICS) por um link privado e também importa um arquivo .ics; em "Agendas externas" você vê aqui, só para leitura, as agendas de lá. Os feriados nacionais (com Carnaval, Sexta-feira Santa e Corpus Christi) aparecem na Agenda e podem ser desligados no botão Feriados. Seus lembretes atuais aparecem como eventos de dia inteiro.' },
      { t: '🌦️ Previsão do tempo na Agenda', d: 'escolha sua cidade no botão "Previsão do tempo" e os próximos 16 dias mostram temperatura, chance de chuva e uma imagem do tempo no fundo do dia. Só a localização da cidade é consultada (Open-Meteo); nada seu é enviado.' },
      { t: '⌨️ Setas do teclado', d: 'na Agenda, ← e → mudam de ano, mês, semana ou dia, conforme a visão.' },
      { t: '🧭 Menu reorganizado', d: 'Ferramentas foi para o fim do menu, depois de Murais, separada dos demais módulos por uma linha em todos os estilos de menu.' },
    ],
  },
  {
    versao: '13.3',
    data:   '2026-12-16',
    titulo: 'Horário das notificações e proventos futuros mais estáveis',
    icone:  <Sparkles size={16} />,
    itens: [
      { t: '⏰ Horário das notificações', d: 'escolha no Perfil a hora em que cada aparelho recebe os avisos. No navegador vale o horário de Brasília; quem não mudar nada continua recebendo às 9h.' },
      { t: '💰 Proventos futuros mais estáveis', d: 'a busca diária de proventos a receber passou a ser feita em partes menores, para não ser interrompida no meio.' },
    ],
  },
  {
    versao: '13.2',
    data:   '2026-12-15',
    titulo: 'Tamanho da fonte, lançamentos atualizados na hora e voz com mais tempo',
    icone:  <Sparkles size={16} />,
    itens: [
      { t: '🔠 Tamanho da fonte', d: 'novo controle de acessibilidade no Perfil, com ajuste separado para computador, celular e aplicativo.' },
      { t: '🔄 Lançamento aparece na hora', d: 'criar, editar ou excluir um lançamento (inclusive por voz ou pela tela de Contas) atualiza o Extrato e os saldos sem precisar recarregar.' },
      { t: '🎙️ Mais tempo para falar', d: 'o comando de voz espera cerca de 3 segundos de pausa antes de encerrar, sem precisar falar corrido.' },
      { t: '🔠 Tamanho da fonte sem cortes', d: 'o ajuste de fonte aumenta ou diminui só o texto, sem cortar o fim da rolagem do Extrato nem desalinhar menus, painéis e a barra lateral.' },
    ],
  },
  {
    versao: '13.1',
    data:   '2026-12-14',
    titulo: 'Tabelas e busca nos Murais, aviso de proventos e voz mais completa',
    icone:  <Sparkles size={16} />,
    itens: [
      { t: '🧮 Tabelas nas notas', d: 'monte tabelas dentro do post-it, ajuste a largura das colunas, crie a linha de total e some valores na calculadora arrastando sobre eles.' },
      { t: '🔎 Busca nos Murais', d: 'procure um texto em todos os murais e notas soltas, ou só no quadro aberto. As colunas agora podem ser alargadas.' },
      { t: '💰 Proventos a receber', d: 'novo aviso, no navegador ou no app, no dia do pagamento. A leitura dos anúncios das empresas também ficou mais certeira.' },
      { t: '🎙️ Voz mais esperta', d: 'fale a data, a categoria e a conta e elas já vêm preenchidas; “recebido” e “crédito” entram como receita.' },
      { t: '📊 Quantidade a cada operação', d: 'na página do ativo, além do preço médio, aparece quantas cotas ficaram após cada compra ou venda (em telas largas).' },
      { t: '🛡️ Backup na hora certa', d: 'a cópia diária do banco passa a ser iniciada às 3h em ponto.' },
    ],
  },
  {
    versao: '13.0',
    data:   '2026-12-13',
    titulo: 'Um ambiente para cada mentor',
    icone:  <Sparkles size={16} />,
    itens: [
      { t: '🎨 Um ambiente para cada mentor', d: 'no tema de cada mentor mudam as cores, a letra, o fundo, o menu, os cartões e os murais — biblioteca, prancheta de projeto, torre e mesa de estratégia. O Clássico continua igual.' },
      { t: '📱 Mais espaço no celular', d: 'no Extrato, a pesquisa agora fica dentro de “Filtros”; em Destaques, os filtros também se recolhem.' },
      { t: '📊 Preço médio a cada operação', d: 'a página do ativo mostra o preço médio logo após cada compra ou venda (em telas largas), e o quadro de posições com lucro considera só o que ainda está em carteira.' },
      { t: '⚡ Abre mais rápido', d: 'o app baixa cerca de um terço a menos para abrir, e salvar uma operação de investimento atualiza as telas mais depressa.' },
      { t: '🧭 Ajustes', d: 'o menu recolhido respeita o estilo escolhido e a conta compartilhada não mistura lançamentos ao recarregar o app.' },
    ],
  },
  {
    versao: '12.1',
    data:   '2026-12-13',
    titulo: 'Correções de segurança e ajustes nos Murais',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '🔒 Segurança reforçada', d: 'corrigimos falhas de permissão no banco e no compartilhamento. Quem recebeu só Investimentos agora vê apenas os lançamentos ligados a investimentos, não o extrato inteiro da conta.' },
      { t: '🧱 Organize do seu jeito', d: 'arraste as colunas dentro de um mural e os cards na página Murais, inclusive a Agenda. Na página do ativo, o quadro de notas também pode ser movido.' },
      { t: '🗒️ Notas mais fáceis', d: 'o painel de notas soltas continua aberto ao trocar de tela, a calculadora entende valores com vírgula, e o botão do objetivo na nota leva direto até ele.' },
      { t: '🔑 Troca de senha', d: 'o navegador deixa de perguntar de qual conta é a senha ao atualizá-la.' },
    ],
  },
  {
    versao: '12.0',
    data:   '2026-12-12',
    titulo: 'Murais de notas, notas soltas e novo menu lateral',
    icone:  <StickyNote size={16} />,
    itens: [
      { t: '📌 Murais', d: 'quadros com colunas e notas estilo post-it: arraste notas entre colunas, mude cor e tamanho, dê prazo e ligue a nota a um lançamento, objetivo ou ativo.' },
      { t: '🗓️ Mural Agenda', d: 'seus lembretes organizados em Atrasados, Hoje, Próximos e Concluídos, no mesmo visual de post-it — editar ali altera o lembrete de verdade.' },
      { t: '📝 Notas nos ativos e objetivos', d: 'anote direto na página de um ativo, relatório ou objetivo; as notas vão para o mural “B3” ou “Objetivos” e aparecem na própria página.' },
      { t: '🗒️ Notas soltas', d: 'recados rápidos fora de qualquer mural, pelo menu Murais ou pela opção “Nota” do Novo lançamento. O painel pode ser arrastado, as notas redimensionadas e tem uma calculadora que envia o resultado para a nota.' },
      { t: '🧭 Novo menu lateral', d: 'o menu agora se divide em Orçamento, Portfólio, Ferramentas e Murais. No Perfil você escolhe o estilo: trilha de ícones, abas, seções ou a lista única de antes.' },
    ],
  },
  {
    versao: '11.0',
    data:   '2026-12-10',
    titulo: 'Notificações, Imposto de Renda, Previsão de caixa, Previsto x Realizado e voz',
    icone:  <Bell size={16} />,
    itens: [
      { t: '🔔 Notificações', d: 'avisos às 9h de contas que vencem no dia, vencimento da fatura e Data COM, no navegador ou no app. Ligue no Perfil e escolha quais quer receber.' },
      { t: '📈 Previsão de caixa', d: 'veja quanto terá em conta de 1 a 12 meses à frente, escolhendo as contas por tipo, com alerta do primeiro dia no vermelho.' },
      { t: '⚖️ Previsto x Realizado', d: 'compare o que foi projetado com o que foi pago ou recebido, por categoria ou lançamento, e exporte para Excel.' },
      { t: '🦁 Imposto de Renda', d: 'apoio à declaração dos investimentos: apuração mensal das vendas, DARF, bens e direitos e proventos do ano.' },
      { t: '🎙️ Lançamento por voz', d: 'no app Android, toque no microfone, fale o gasto e revise antes de salvar. O botão pode ser arrastado.' },
      { t: '🗂️ Relatórios na sua ordem', d: 'use “Mudar ordem” no menu Relatórios para organizar os itens.' },
    ],
  },
  {
    versao: '10.1',
    data:   '2026-12-10',
    titulo: 'Imposto estimado na simulação e séries recorrentes',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🧮 Imposto estimado na venda', d: 'no detalhe do ativo, ao simular uma venda de ações, FIIs, ETFs, cripto ou ativos no exterior, o sistema mostra o lucro, o imposto estimado (considerando a isenção mensal quando ela existe) e o valor líquido.' },
      { t: '🏦 Simular resgate na renda fixa', d: 'novo quadro em Renda Fixa e Tesouro Direto: informe o valor e veja o rendimento, o IOF, o IR regressivo e quanto você recebe líquido.' },
      { t: '📦 Quadro de cotas', d: 'a quantidade de cotas (ou ações, ou moedas) agora aparece ao lado do preço médio.' },
      { t: '🔁 Parcelas sem surpresa', d: 'ao editar "este e os próximos", o sistema informa em qual parcela você está e não deixa reduzir a quantidade abaixo dela. Mudar só o valor ou a quantidade também não move mais as datas.' },
      { t: '↔️ Transferência recorrente completa', d: 'agora dá para mudar quantidade de parcelas, frequência, datas e contas de uma série de transferências, sempre mantendo os dois lados juntos.' },
    ],
  },
  {
    versao: '10.0.2',
    data:   '2026-12-09',
    titulo: 'Backup diário verificado e rotinas automáticas reorganizadas',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '💾 Seus dados com mais segurança', d: 'o banco de dados agora tem backup diário automático e criptografado, com verificação semanal de que ele realmente pode ser restaurado. Se algum dia uma dessas rotinas falhar ou deixar de rodar, o sistema avisa em vez de ficar em silêncio.' },
      { t: '🛠️ Rotinas automáticas mais organizadas', d: 'as rotinas que rodam sozinhas todo dia (cotações, proventos, relatórios, snapshots) passaram a ser tratadas num módulo próprio, mais fácil de acompanhar e de manter, sem mudar nada no seu uso.' },
      { t: '📋 Histórico mais legível', d: 'o histórico de execuções das rotinas deixou de estourar o quadro quando os detalhes eram longos.' },
    ],
  },
  {
    versao: '10.0.1',
    data:   '2026-12-08',
    titulo: 'Correções na fatura, em transferências e nos Objetivos compartilhados',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🧾 "Criar novo" na fatura corrigido', d: 'quando um item da fatura tinha um vínculo sugerido com um lançamento existente e você escolhia "Criar novo", o sistema às vezes atualizava o lançamento antigo por engano em vez de criar um novo. Corrigido.' },
      { t: '⚠️ Aviso de item não importado', d: 'se algum item da fatura falhar ao confirmar a importação, o app agora avisa quais itens não entraram, em vez de dizer "tudo certo" silenciosamente.' },
      { t: '💳 Estorno do Mercado Pago', d: 'a importação de fatura do Mercado Pago passa a reconhecer corretamente estornos e créditos, como já acontecia com os outros bancos.' },
      { t: '🔒 Objetivos mais protegidos em conta compartilhada', d: 'reforçamos a validação de posse de contas e categorias nos Objetivos para quem usa conta conjunta com mais de um vínculo.' },
      { t: '🔁 Transferência parcelada mais protegida', d: 'editar um lançamento de uma transferência recorrente nunca mais mistura conta de origem e destino, em nenhum escopo de edição.' },
      { t: '💰 Renda fixa com lotes de taxas diferentes', d: 'quando o mesmo título tem mais de um lote comprado em taxas diferentes, a tela deixa de mostrar uma rentabilidade por lote que podia confundir um lote antigo com um recente — o valor total do ativo nunca foi afetado.' },
      { t: '📈 Dividendo do mês da compra', d: 'um provento recebido no mesmo mês da compra do ativo (comum em FIIs) agora entra certinho no cálculo de rentabilidade com proventos.' },
      { t: '✏️ Editar transferência de ativo', d: 'agora dá para corrigir uma transferência de ativo (ex.: troca de ticker) direto pela tag "TRANSFERÊNCIA" na lista de operações, sem excluir e recriar na mão; o "Valor de mercado" do ativo de destino atualiza na hora.' },
      { t: '🆕 Cadastrar o destino sem duplicar saldo', d: 'ao criar o ativo de destino durante uma transferência, o formulário deixou de pedir uma "1ª compra" que duplicava a posição — a própria transferência já define a quantidade e o custo.' },
    ],
  },
  {
    versao: '10.0.0',
    data:   '2026-12-04',
    titulo: 'Notícias com o mentor, avisos de prazos e liquidação de ativo',
    icone:  <FileText size={16} />,
    itens: [
      { t: '⏰ Avisos de prazo', d: 'quando um documento pede uma ação sua com data (informar preço médio, direito de preferência), o app avisa ao entrar, na página do ativo e no relatório, com o link do documento, até você marcar “Já fiz”. Não é garantia: um prazo escrito de forma incomum pode passar.' },
      { t: '📰 Notícias da carteira', d: 'nova tela com manchetes recentes sobre os seus ativos, setores e mercado.' },
      { t: '🧑‍🏫 Mentor das notícias', d: 'o mentor resume ou interpreta as manchetes do jeito dele, com links numerados, e você pode continuar a conversa. Com a busca na web ligada, ele pesquisa a matéria e procura reportagens semelhantes se a original for fechada.' },
      { t: '🔁 Liquidação de ativo', d: 'a transferência ganhou o modo Liquidação: cotas recebidas, dinheiro lançado no extrato com o IR e agendamento para data futura.' },
      { t: '🎚️ Nota de corte do “Comprar?”', d: 'agora você escolhe a nota mínima em Investimentos → Configurações.' },
    ],
  },
  {
    versao: '9.0.2',
    data:   '2026-12-03',
    titulo: 'Rentabilidade mensal e regra do Comprar?',
    icone:  <FileText size={16} />,
    itens: [
      { t: '📈 Rentabilidade mensal corrigida', d: 'o ganho de cada mês passa a usar o valor realmente pago ou recebido nas operações. Antes, comprar abaixo do preço médio podia aparecer como perda (e o contrário como ganho).' },
      { t: '🏆 Posições no lucro: variação e rentabilidade', d: '“Variação” mostra só o preço contra o que você pagou; “Rentabilidade” inclui os proventos desde o início e define quem está no lucro ou no prejuízo.' },
      { t: '🛒 “Comprar?” pelo peso do próprio ativo', d: 'a recomendação passa a ser Comprar quando a nota é maior que 5,5 e o peso do ativo está abaixo do ideal dele, mesmo que o tipo já tenha atingido a meta.' },
      { t: '🧮 Valor Justo: atualização dos balanços', d: 'a busca mensal de dados na CVM voltou a terminar sem estourar o limite de memória do servidor.' },
    ],
  },
  {
    versao: '9.0.1',
    data:   '2026-12-03',
    titulo: 'Preço Teto pela média de 5 anos',
    icone:  <FileText size={16} />,
    itens: [
      { t: '💰 Preço Teto (Bazin) pela média de 5 anos', d: 'o teto agora usa o dividendo médio anual por ação (ou unit) dos últimos 5 anos fechados, em vez dos últimos 12 meses. Um ano fora da curva pesa menos.' },
      { t: '🟰 Mesmo valor na lista e no ativo', d: 'a lista de ativos e a página do ativo passam a mostrar o mesmo Preço Teto, sem contar dividendos que ainda vão ser pagos.' },
      { t: '🧮 Valor Justo: correções', d: 'o valor antigo e incorreto de units (como TAEE11) deixa de ser mantido, e a busca na CVM passa a reconhecer Sanepar e MBRF. Os valores aparecem quando a atualização dos balanços rodar.' },
    ],
  },
  {
    versao: '9.0.0',
    data:   '2026-12-01',
    titulo: 'Calculadoras e anúncios de proventos',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🧮 Calculadoras em Ferramentas', d: 'as calculadoras saíram do módulo de Investimentos e agora ficam no menu lateral, em Ferramentas → Calculadoras. Os links antigos continuam funcionando.' },
      { t: '🏦 Renda fixa e atualização monetária', d: 'simule CDB, LCI, LCA, Tesouro e outros comparando saldo bruto e líquido (IR e IOF), com cenário futuro de juros, e corrija um valor pelo IPCA entre duas datas.' },
      { t: '🛒 À vista × parcelado', d: 'compara pagar à vista com parcelar deixando o dinheiro aplicado rendendo (custo de oportunidade): mostra os juros embutidos no parcelamento e o rendimento em que as duas opções empatam.' },
      { t: '🏠 Alugar × comprar', d: 'compara o patrimônio de quem compra (à vista ou financiado, Price ou SAC) com o de quem aluga e aplica a diferença, e mostra a valorização do imóvel em que os dois empatam.' },
      { t: '🧾 Calculadora financeira e antecipar parcelas', d: 'calcule valor presente, parcela, valor futuro, prazo ou taxa a partir dos outros quatro; e veja quanto se economiza em juros ao antecipar parcelas de um financiamento, comparando com deixar o dinheiro aplicado.' },
      { t: '🟡 Simulador HP-12C', d: 'uma HP-12C na tela, com teclado, notação polonesa reversa, financeiro, VPL/TIR e amortização, mais exemplos guiados com valores que você pode alterar.' },
      { t: '📢 Anúncios de proventos da CVM', d: 'o sistema lê os comunicados de remuneração das empresas das suas ações e, quando valor e datas são claros, já lança a projeção no extrato — sem esperar o cadastro da B3. Quando o texto é ambíguo, avisa ao entrar, com o link do documento. Também há a lista completa na aba Proventos de Relatórios.' },
      { t: '🧾 Reclassificar na revisão da fatura', d: 'na importação de fatura, dá para mudar a categoria de um item já classificado (e vinculá-lo a um lançamento existente em seguida).' },
      { t: '🪟 Janelas sobre os avisos de login', d: 'as gavetas de edição passaram a abrir sempre inteiras, mesmo quando um aviso de login está aberto.' },
    ],
  },
  {
    versao: '8.2.0',
    data:   '2026-11-27',
    titulo: 'Conselho na página do ativo e relatório em PDF',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🧠 Avaliação do Conselho na página do ativo', d: 'a página de cada ativo mostra a nota final, o consenso dos mentores, a nota de cada um e o histórico das avaliações.' },
      { t: '📄 Enviar relatório em PDF', d: 'quando o relatório de um FII ou empresa não é encontrado sozinho, você sobe o PDF na página do ativo ou na Análise de Relatórios. O sistema confere se o arquivo é mesmo daquele ativo, detecta o mês, recusa reenvio do mesmo PDF e analisa. O arquivo fica visível só para você.' },
      { t: '📋 Ativos sem relatório', d: 'a Análise de Relatórios lista, mês a mês, os ativos que ainda não têm relatório, respeitando a periodicidade de cada tipo (FII mensal; ações e stocks trimestrais), com atalho para o ativo.' },
      { t: '📖 Ler o e-mail no app', d: 'na aba E-mails, o botão “Ver e-mail completo” mostra o texto da mensagem. É opcional e vem desligado: ative em Configuração e ajuda → “Guardar o texto completo dos e-mails”. Vale só para e-mails novos de remetentes permitidos; desligar apaga os textos já guardados e eles somem no prazo de retenção.' },
      { t: '✉️ Abrir no Gmail', d: 'outra opção da configuração: o botão “Abrir no Gmail” leva direto à mensagem na sua caixa do Gmail (conta principal do navegador). Não guarda o texto no app.' },
    ],
  },
  {
    versao: '8.1.0',
    data:   '2026-11-26',
    titulo: 'Busca de ativos e Análise de Relatórios reorganizada',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🔎 Localizar ativo', d: 'o painel de Investimentos ganhou um campo de busca: digite o ticker ou o nome e abra o ativo direto.' },
      { t: '🗂️ Análise de Relatórios mais organizada', d: 'os filtros (tipo, ativo, mês e “somente novas”) ficam acima das abas e valem para Relatórios, Assembleias e E-mails; “somente novas” já vem marcado. A aba Relatórios separa as análises da configuração (análise automática e “Analisar agora”).' },
      { t: '🔔 E-mails no aviso de login', d: 'o aviso ao entrar agora também mostra os e-mails novos e os que aguardam a sua aprovação, com atalho para a caixa de entrada.' },
      { t: '🏷️ Esporádica vale para despesa e receita', d: 'marcar a categoria pai marca todas as subcategorias (e desmarcar também), e marcar ou desmarcar uma subcategoria atualiza o pai. As médias da Reserva e da Projeção de economia agora também deixam de fora receitas e proventos dessas categorias (13º, bônus…).' },
      { t: '💰 Reserva ao lado do saldo', d: 'no Dashboard, o quadro Saldo acumulado mostra a Reserva ao lado do saldo quando há espaço, e embaixo em telas pequenas.' },
      { t: '🧠 Avaliações de ativos', d: 'o resumo da rodada passa a contar só o que ainda pode ser avaliado (ativos com saldo), então fecha em “carteira completa” e o botão Continuar reflete o que realmente falta.' },
    ],
  },
  {
    versao: '8.0.0',
    data:   '2026-11-25',
    titulo: 'Assembleias de FIIs e e-mail de entrada',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🗳️ Assembleias de FIIs', d: 'o sistema avisa quando um FII da carteira convoca assembleia, com a data, o prazo para votar, a pauta e o caminho para participar. A IA resume o que está em votação e o que muda para você.' },
      { t: '📧 E-mail de entrada', d: 'encaminhe para o seu endereço do sistema os e-mails de proventos e comunicados das corretoras e gestoras: o conteúdo é lido, resumido pela IA e fica guardado para consulta.' },
      { t: '📉 Média de despesas mensais', d: 'a projeção de economia passa a usar a média real das suas despesas, ignorando as categorias que você marcar como fora do dia a dia.' },
      { t: '💵 Dividendos de FIIs corrigidos', d: 'a B3 lista, junto do rendimento, séries que não são a sua cota (recibos de subscrição) e elas estavam sendo somadas. Agora só vale a cota: o valor por cota e o DY ficam iguais ao investidor10.' },
      { t: '📑 Relatórios de mais FIIs', d: 'o sistema passa a guardar o nome de pregão do fundo na B3 e casa o ativo com o relatório e a assembleia pelo nome exato, em vez de adivinhar pelo texto (XPML11, XPLG11, GARE11 e outros não apareciam).' },
      { t: '🔁 Transferir posição, mais seguro', d: 'o destino precisa ser do mesmo tipo do ativo de origem e ter posição ativa na conta escolhida, e a conta de destino é do mesmo tipo da origem. Se o ativo ainda não existe, dá para cadastrá-lo na própria tela.' },
    ],
  },
  {
    versao: '7.9.0',
    data:   '2026-11-23',
    titulo: 'Análise em 2 etapas',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🧑‍💼 Análise “Para você”', d: 'depois da leitura do relatório, o botão “Personalizar para mim” explica o que ele significa para a sua situação: seu perfil de investidor, quanto você tem, o peso do ativo na carteira e há quanto tempo ele está com você. Não é recomendação de compra ou venda.' },
      { t: '⚙️ Automático, se você quiser', d: 'um novo check na página de Análise de Relatórios faz a análise “Para você” junto de cada análise automática. Só funciona com a análise automática ligada e gasta mais uma chamada de IA por análise.' },
      { t: '💰 Preço Teto (Bazin) mais fiel', d: 'o teto agora usa o dividendo por ação de fato pago nos últimos 12 meses, como o investidor10, em vez de dividir o total recebido pela quantidade atual de ações.' },
      { t: '🧮 Valor Justo atualizado', d: 'os fundamentos das ações foram recalculados na base da CVM, corrigindo valores que ainda estavam errados.' },
      { t: '📑 Relatórios por mês e fundo certo', d: 'a lista de relatórios fica sempre do mês mais novo para o mais velho, e o sistema não confunde mais fundos de nomes parecidos (ex.: vários fundos da mesma gestora).' },
      { t: '✨ Pontos fortes em destaque', d: 'a página de entrada e os convites por e-mail e WhatsApp passam a mostrar o que o sistema tem de melhor.' },
    ],
  },
  {
    versao: '7.8.0',
    data:   '2026-11-19',
    titulo: 'Análise de resultados de Ações e Stocks',
    icone:  <FileText size={16} />,
    itens: [
      { t: '📊 Análise de resultados de Ações e Stocks', d: 'a análise por IA, antes só dos FIIs, agora também lê os resultados trimestrais das suas ações brasileiras (dados da CVM) e dos stocks e REITs americanos (relatórios 10-Q/10-K da SEC), explicando em português simples se a empresa vai bem. Mesmos avisos, histórico e escolha de mentor.' },
      { t: '🧮 Preço justo (Graham) corrigido', d: 'o Valor Justo das ações estava muito distante da realidade por um erro de escala nos dados. Agora usa lucro e patrimônio dos controladores, lucro dos últimos 12 meses e o número real de ações (bancos e units tratados à parte).' },
      { t: '🔎 Página do ativo', d: 'ações, stocks e REITs ganham o quadro de análise dos relatórios na própria página do ativo.' },
    ],
  },
  {
    versao: '7.7.0',
    data:   '2026-11-18',
    titulo: 'Análise de relatórios de FIIs',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🤖 Análise de Relatórios de FIIs', d: 'a IA lê o Relatório Gerencial mensal dos seus FIIs e explica em linguagem simples se o fundo está bem, com pontos fortes, pontos de atenção e o que mudou. Pode rodar automática (opção na própria página) ou sob demanda, escolhendo o mentor.' },
      { t: '🔔 Aviso de novas análises', d: 'ao entrar, o sistema mostra o que o mentor analisou e destaca os FIIs com análise nova; o ticker abre a página do ativo já na seção do relatório.' },
      { t: '🚨 Alerta de FII em migração', d: 'avisa quando um FII da carteira entra em liquidação, incorporação, transformação ou troca de código, com base nos fatos relevantes.' },
      { t: '🔁 Transferir posição entre ativos', d: 'migre a posição de um ativo para outro (ex.: RBRR11 → PCIP11) mantendo o histórico, sem lançar venda e compra à mão.' },
    ],
  },
  {
    versao: '7.6.1',
    data:   '2026-11-10',
    titulo: 'Escolher parcelas na lista',
    icone:  <FileText size={16} />,
    itens: [
      { t: '⚡ Escolher parcelas também na lista', d: 'o ícone ⚡ de antecipar na lista do Extrato agora oferece "Todas" ou "Escolher parcelas", como já era na tela de edição do lançamento.' },
    ],
  },
  {
    versao: '7.6.0',
    data:   '2026-11-09',
    titulo: 'Destaques e antecipação parcial',
    icone:  <FileText size={16} />,
    itens: [
      { t: '⚡ Antecipar só algumas parcelas', d: 'ao antecipar um lançamento parcelado, você pode escolher exatamente quais parcelas antecipar (ex.: na 3ª, antecipar a 10, 11 e 12). As demais continuam como estão.' },
      { t: '📈 Posições com lucro', d: 'novo quadro em Destaques de Investimentos com as posições em lucro e em prejuízo, pela rentabilidade total desde a compra.' },
      { t: '🛒 Oportunidades de compra', d: 'novo quadro em Destaques com ativos recomendados para compra (nota alta e tipo abaixo da meta) cujo preço atual está abaixo do preço médio pago, com o valor sugerido.' },
      { t: '⌫ Backspace para voltar', d: 'nos relatórios com detalhamento por categoria, a tecla Backspace volta um nível.' },
    ],
  },
  {
    versao: '7.5.2',
    data:   '2026-11-05',
    titulo: 'Selic/CDI e fatura com PDF',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🧮 Acumulado de 12 meses correto', d: 'em Gerenciar dados, o acumulado de Selic e CDI passa a usar só meses fechados. Antes, o mês em andamento (com poucos dias) derrubava o valor em cerca de 1 ponto.' },
      { t: '📈 Taxa atual em destaque', d: 'os cards de Selic e CDI mostram também a taxa vigente (meta Selic e CDI anual) com a data da última cotação, além da Selic over.' },
      { t: '🧾 Conferência da fatura mais rigorosa', d: 'na importação por categoria, um lançamento já existente que ficaria duplicado (ex.: Crunchyroll agrupado com a Netflix) agora aparece em "não vinculados" e bloqueia a confirmação, em vez de somar a mais no saldo do cartão.' },
      { t: '📄 Baixar o PDF da fatura', d: 'a Importação de Fatura passa a guardar o PDF original (privado, só seu) e ganha o botão de baixar na lista e na revisão. Vale para as faturas importadas a partir de agora.' },
    ],
  },
  {
    versao: '7.5.1',
    data:   '2026-11-04',
    titulo: 'Fechamento só com lançamentos pagos',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '✅ Fechar só com tudo pago', d: 'o fechamento de período exige que todos os lançamentos até a data estejam pagos, em qualquer conta ou tipo.' },
      { t: '📋 Lista de pendências', d: 'se houver lançamentos pendentes ou projetados até a data, o card de Contas mostra a lista para você editar ou excluir cada um e tentar fechar de novo.' },
      { t: '🔒 Períodos fechados só aceitam Pago', d: 'com um período fechado, lançamentos nessas datas não podem mais ser criados nem alterados para Pendente ou Projeção, valendo também para transferências e importações.' },
    ],
  },
  {
    versao: '7.5.0',
    data:   '2026-11-04',
    titulo: 'Fechamento de período',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '⚡ Fechamento de período', d: 'em Contas, escolha uma data de fechamento (no máximo 1 ano atrás). O sistema guarda o saldo de cada conta até lá e passa a somar só os lançamentos mais novos, deixando Extrato, Dashboard e Contas mais rápidos.' },
      { t: '🔄 Saldos sempre corretos', d: 'se você criar, editar ou excluir um lançamento antigo, o saldo guardado da conta é atualizado na hora; os valores exibidos não mudam por causa do fechamento.' },
      { t: '🛠️ Alterar, recalcular ou remover', d: 'você pode mudar a data, recalcular os saldos guardados ou remover o fechamento quando quiser.' },
    ],
  },
  {
    versao: '7.4.2',
    data:   '2026-11-04',
    titulo: 'Exportação no Android e formulários no celular',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '📤 Exportar funciona no Android', d: 'Excel, backup e CSVs agora abrem o menu de compartilhar do celular para salvar ou enviar o arquivo.' },
      { t: '⌨️ Combos sem teclado automático', d: 'no celular, a busca dos seletores só abre o teclado quando você toca nela, sobrando espaço para ver as opções.' },
      { t: '📝 Lançamento não fecha ao tocar fora', d: 'o formulário só fecha por Cancelar, pelo X ou por Esc, e você não perde o que já preencheu.' },
      { t: '🧭 Controles na mesma linha', d: 'Extrato e Relatórios agrupam filtros, exportar e gerar numa linha só, e o Exportar continua visível com os filtros recolhidos.' },
    ],
  },
  {
    versao: '7.4.1',
    data:   '2026-10-29',
    titulo: 'Desempenho e segurança no banco',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '⚡ Consultas mais rápidas', d: 'novos índices no banco aceleram buscas por "lançado por" em lançamentos, objetivos e investimentos de contas compartilhadas.' },
      { t: '🔒 Regras de acesso reforçadas', d: 'ajustes internos no banco para o cadastro de objetivos por agregados e na rotina que preenche o autor dos lançamentos, sem mudar o que você vê.' },
    ],
  },
  {
    versao: '7.4',
    data:   '2026-10-29',
    titulo: 'Radares, rankings e transferências mais claras',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '🕸️ Radares da carteira e dos ativos', d: 'em Avaliações, gráficos de teia mostram diversificação, liquidez, retorno, eficiência e proteção da carteira, ao lado de fundamentos, crescimento, renda e valuation; cada tipo de ativo exibe só os critérios que fazem sentido para ele.' },
      { t: '🏆 Posição do ativo nos Destaques', d: 'a página do ativo mostra onde ele está em cada ranking, no geral e dentro do tipo, em um quadro que você pode mover.' },
      { t: '📈 Novo ranking de Maior YoC', d: 'Destaques ganhou o ranking de YoC e o cálculo de DY/YoC agora é o mesmo em todas as telas, então os números batem entre Meus ativos, Destaques e o ativo.' },
      { t: '🧾 Página do ativo mais organizada', d: 'Últimos dividendos e Operações recentes têm a mesma altura dos gráficos, sem barra de rolagem, e cada operação tem botão de editar.' },
      { t: '➕ Nova movimentação para o mesmo ativo', d: 'depois de registrar uma movimentação, uma nova opção limpa só quantidade e valor e mantém o resto preenchido.' },
      { t: '🔁 Transferências claras no Extrato', d: 'a conta de origem/destino aparece na coluna Conta quando não está filtrada, a saída vem antes da entrada e as duas pernas formam um bloco com cor própria por transferência.' },
      { t: '📉 Cenário pessimista em toda a Projeção', d: 'Evolução Patrimonial Projetada passa a usar o cenário pessimista nos cards, no simulador, na tabela comparativa, nos insights, na exportação e na IA.' },
      { t: '🧹 Menos poluição em Meus ativos', d: 'o botão "Valor de mercado" dos quadros por tipo foi removido.' },
    ],
  },
  {
    versao: '7.3',
    data:   '2026-10-27',
    titulo: 'Preço médio, valor da cota e IAs com quedas do dia',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '💲 Preço médio e valor atual da cota', d: 'a página do ativo ganhou dois cards na primeira linha: o preço médio que você pagou e o valor atual da cota, com a data/hora da última cotação e um botão discreto para atualizar.' },
      { t: '🗂️ Ativos abrem em nova aba', d: 'clicar no ativo nos Destaques, quadros por tipo, extrato e gráfico por instituição abre a página de detalhe em outra aba, sem perder o lugar onde você estava.' },
      { t: '📉 IAs respondem sobre quedas e altas do dia', d: 'no Conselho e no chat do mascote, perguntas como "quais ativos mais caíram ontem?" agora usam o fechamento diário real dos seus ativos cotados.' },
      { t: '🧠 Mentores com mais contexto', d: 'a avaliação dos mentores recebe a variação recente do ativo e pede que validem informações atuais na web quando a busca estiver ativada.' },
    ],
  },
  {
    versao: '7.2.1',
    data:   '2026-10-20',
    titulo: 'Últimas alterações do Dashboard',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '🔐 "Últimas alterações" só com os seus dados', d: 'o quadro do Dashboard deixou de mostrar alterações de outras contas; a rota de auditoria passou a devolver só a própria trilha, e a visão de todos fica restrita à tela de administração.' },
      { t: '👤 Nomes no lugar de códigos', d: 'em contas compartilhadas, o detalhe da alteração mostra "lançado por" com o nome da pessoa, não o identificador.' },
      { t: '⚡ Quadro abre mais rápido, com "Ver mais"', d: 'a lista carrega 20 itens e pagina sob demanda; novo índice no banco acelera a consulta.' },
      { t: '🔄 Lista aparece na primeira abertura', d: 'corrigido o "Nenhuma alteração" que só sumia depois de clicar em Atualizar.' },
    ],
  },
  {
    versao: '7.2',
    data:   '2026-10-16',
    titulo: 'Atividade dos agregados e Pagar no Dashboard',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '👀 Atividade dos agregados', d: 'em Compartilhamento, o dono vê quem criou, alterou ou excluiu lançamentos e outros dados dele, com o nome da pessoa e o que mudou.' },
      { t: '✅ Pagar direto no Dashboard', d: 'o quadro "Vencidos Não Confirmados" ganhou o botão de baixa — o mesmo do Extrato, inclusive a confirmação do valor real nas projeções.' },
      { t: '🔒 Sessão esquecida vai direto pro login', d: 'ao abrir o sistema depois de muito tempo parado, você cai na tela de login em vez de um aviso de aba inativa.' },
      { t: '🗂️ Aviso de aba principal fechada', d: 'se você fechar a aba principal, as outras abas avisam; sem resposta em 20s, só a aba sem uso é encerrada.' },
      { t: '⚡ Muito mais rápido pra quem compartilha dados', d: 'consultas de lançamentos para contas conjuntas deixaram de travar com muitos dados.' },
    ],
  },
  {
    versao: '7.1',
    data:   '2026-10-09',
    titulo: 'Progressão Anual, Comparativo e ajuda no app',
    icone:  <TrendingUp size={16} />,
    itens: [
      { t: '📈 Progressão Anual', d: 'nova tela pra acompanhar como suas receitas, despesas e patrimônio evoluem ano a ano.' },
      { t: '🔀 Comparativo Mensal mais completo', d: 'comparações lado a lado com mais detalhes e leitura mais clara.' },
      { t: '💹 Rentabilidade real', d: 'índices econômicos considerando a inflação (IPCA) para você ver o ganho de verdade.' },
      { t: '❓ Botão de ajuda', d: 'explicações rápidas dentro das telas, sem precisar sair delas.' },
      { t: '🏷️ Categoria obrigatória nos lançamentos', d: 'todo lançamento agora precisa de uma categoria, o que deixa relatórios e objetivos mais confiáveis.' },
      { t: '💸 Proventos', d: 'ajustes de exibição e filtros no quadro de proventos.' },
    ],
  },
  {
    versao: '7.0',
    data:   '2026-10-06',
    titulo: 'Conta conjunta (usuários agregados)',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '👥 Compartilhamento', d: 'convide outra pessoa por e-mail e libere só o que quiser: Extrato, Objetivos ou Investimentos, só leitura ou também edição, e quais contas ela enxerga.' },
      { t: '🔀 Seletor de espaço', d: 'quem é convidado alterna entre "Meus dados" e "Conta de fulano" sem nunca misturar os dois.' },
      { t: '🚪 Sair por conta própria', d: 'o convidado pode deixar de acessar quando quiser, e o dono é avisado.' },
      { t: '🔐 Segurança e desempenho', d: 'correções de segurança, telas mais rápidas e ajustes de layout no celular.' },
      { t: '⌨️ Teclado no app Android', d: 'o campo digitado não fica mais escondido atrás do teclado.' },
    ],
  },
  {
    versao: '6.5',
    data:   '2026-09-30',
    titulo: 'Fatura do Itaú e novo tipo de conta',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🧾 Importação de fatura do Itaú', d: 'suba o PDF da fatura do cartão Itaú e o sistema reconhece os lançamentos, como já fazia com Nubank, Inter e C6.' },
      { t: '🗂️ Novo tipo de conta "Outros"', d: 'pra contas que não se encaixam em corrente, cartão, investimento ou carteira.' },
      { t: '🔒 Aviso de sessão corrigido', d: 'a mensagem de "aba inativa" não aparece mais por engano logo depois de entrar.' },
      { t: '🖱️ Dropdown de tipo de conta mais confiável', d: 'no Windows, a opção "Investimento" ficava ilegível ao passar o mouse — corrigido.' },
    ],
  },
  {
    versao: '6.4',
    data:   '2026-09-28',
    titulo: 'Fundos Imobiliários mais completos e mais segurança',
    icone:  <ShieldCheck size={16} />,
    itens: [
      { t: '🏦 Preço justo de ações', d: 'ao cadastrar uma ação, o app já busca os dados pra te ajudar a saber se o preço está caro ou barato.' },
      { t: '📋 Avaliação de Fundos Imobiliários por tipo', d: 'as perguntas de avaliação agora mudam conforme o tipo do fundo (imóveis, recebíveis, etc.), já que os riscos são diferentes.' },
      { t: '🔔 Aviso de dividendo chegando', d: 'um alerta avisa quando está perto da data em que você precisa ter o ativo pra receber o próximo provento.' },
      { t: '💰 Quanto reinvestir pra não perder poder de compra', d: 'um novo indicador mostra quanto do dividendo você precisa reaplicar só pra não perder valor pra inflação.' },
      { t: '🔒 Mais segurança com várias abas abertas', d: 'uma aba esquecida aberta não derruba mais o login das outras.' },
      { t: '🔁 Transferência mais prática', d: 'ao trocar a conta de origem, a conta anterior já vai sozinha pro campo de destino.' },
      { t: '🔐 Correção de segurança', d: 'corrigimos uma falha que podia deixar dados de outro usuário acessíveis indevidamente.' },
      { t: '💾 Sessão mais estável', d: 'suas preferências (tema, mostrar/ocultar valores) não resetam mais sozinhas ao recarregar a página.' },
      { t: '⌨️ Navegação por teclado corrigida', d: 'o Tab no formulário de novo lançamento agora passa pelos campos certos, sem travar nem "escapar" da tela.' },
    ],
  },
  {
    versao: '6.3',
    data:   '2026-09-18',
    titulo: 'Fundos Imobiliários com dados automáticos',
    icone:  <Wallet size={16} />,
    itens: [
      { t: '📐 Valor patrimonial dos Fundos atualizado sozinho', d: 'não precisa mais digitar isso na mão.' },
      { t: '🔢 "Magic Number"', d: 'mostra quantas cotas a mais você precisa comprar pra o dividendo pagar sua próxima compra.' },
      { t: '🧮 Simulação de compra e venda', d: 'veja o efeito antes de decidir de verdade.' },
      { t: '🧭 Questionário de perfil revisado', d: 'pra saber se seu jeito de investir é mais conservador ou mais arrojado.' },
    ],
  },
  {
    versao: '6.1',
    data:   '2026-08-31',
    titulo: 'Ajustes na fatura e no Extrato',
    icone:  <FileText size={16} />,
    itens: [
      { t: '🔗 Fatura ligada ao Extrato', d: 'agora dá pra clicar num item da fatura e já ir direto pro lançamento correspondente no Extrato.' },
      { t: '🗂️ Correção ao revisar a fatura', d: 'corrigido um problema ao reclassificar um item que já tinha sido organizado antes.' },
      { t: '🔄 Transferência sempre atualizada dos dois lados', d: 'marcar uma perna como paga já atualiza a outra na hora, sem precisar recarregar a página.' },
    ],
  },
  {
    versao: '6.0',
    data:   '2026-07-23',
    titulo: 'Chegada do módulo de Investimentos',
    icone:  <Wallet size={16} />,
    itens: [
      { t: '📊 Módulo de Investimentos', d: 'acompanhe ações, Fundos Imobiliários, Tesouro Direto, renda fixa e criptomoedas num só lugar, com valores atualizados automaticamente.' },
      { t: '💵 Dividendos', d: 'lance e acompanhe os proventos recebidos dos seus investimentos.' },
      { t: '🏆 Ranking da carteira', d: 'veja quais investimentos estão indo bem e quais estão no prejuízo.' },
      { t: '🤖 Avaliação por Mentor de IA', d: 'receba uma nota pra cada investimento, respondendo um questionário simples.' },
      { t: '🔁 Transferências mais confiáveis', d: 'nunca mais fica só um lado registrado se alguma coisa der errado no meio do caminho.' },
      { t: '🔑 Recuperação de senha mais simples', d: 'e-mails mais claros e opção de mostrar a senha digitada no login.' },
      { t: '📨 Convide amigos', d: 'envie um convite de cadastro direto pelo app.' },
      { t: '⚡ Extrato e Dashboard mais rápidos', d: 'navegar entre os meses ficou mais ágil.' },
    ],
  },
  {
    versao: '5.0',
    data:   '2026-06-09',
    titulo: 'Chegada dos Objetivos Financeiros',
    icone:  <Target size={16} />,
    itens: [
      { t: '💰 Objetivo de Patrimônio', d: 'defina uma meta de quanto guardar e acompanhe o progresso mês a mês.' },
      { t: '🎯 Objetivo de Renda', d: 'meta de renda recorrente por categoria, com a média de quanto você já recebe.' },
      { t: '📈 Evolução Anual', d: 'veja se sua renda está crescendo de um ano pro outro.' },
    ],
  },
]

const Logo = () => (
  <svg width="48" height="48" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
    <path d="M32,10 L14,50" fill="none" stroke="#4da6ff" strokeWidth="4" strokeLinecap="round" />
    <path d="M32,10 L50,50" fill="none" stroke="#4da6ff" strokeWidth="4" strokeLinecap="round" />
    <circle cx="32" cy="10" r="3.5" fill="#4da6ff" />
    <polyline points="14,50 26,38 38,42 50,26"
      fill="none" stroke="#00c896" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="50" cy="26" r="4.5" fill="#f0b429" />
  </svg>
)

interface Recurso {
  icon:  React.ReactNode
  titulo: string
  texto:  string
}

const RECURSOS: Recurso[] = [
  { icon: <FileText size={18} />,        titulo: 'Notícias',   texto: 'Manchetes sobre a sua carteira, com resumo e conversa opcionais com o mentor.' },
  { icon: <LayoutDashboard size={18} />, titulo: 'Orçamento', texto: 'Visão geral do mês: resultados, saldo acumulado, calendário, vencidos e evolução.' },
  { icon: <List size={18} />,            titulo: 'Extratos',   texto: 'Lançamento de receitas e despesas com recorrência, busca multi-mês e ações em lote.' },
  { icon: <CreditCard size={18} />,      titulo: 'Contas',     texto: 'Corrente, remuneração, cartão, investimento e carteira — com saldo calculado automaticamente.' },
  { icon: <ArrowLeftRight size={18} />,  titulo: 'Transferências', texto: 'Movimentos entre suas contas como par débito + crédito, sempre consistentes.' },
  { icon: <Tag size={18} />,             titulo: 'Categorias', texto: 'Organização hierárquica (pai → subcategoria) e reclassificação em massa.' },
  { icon: <Target size={18} />,          titulo: 'Objetivos',  texto: 'Patrimônio, renda recorrente e evolução anual — com progresso e estimativas mês a mês.' },
  { icon: <Wallet size={18} />,          titulo: 'Investimentos', texto: 'Ativos, posições, dividendos e dashboard estilo corretora — com ranking de performance e avaliação por Mentores de IA.' },
  { icon: <FileText size={18} />,        titulo: 'Relatórios', texto: 'Receitas e despesas por categoria em qualquer período, com análise de Pareto.' },
  { icon: <GitCompare size={18} />,      titulo: 'Comparativo', texto: 'Dois períodos lado a lado com variações e insights, além da progressão ano a ano.' },
  { icon: <Repeat2 size={18} />,         titulo: 'Gastos recorrentes', texto: 'Detecção automática de assinaturas e mensalidades, com alertas de reajuste.' },
  { icon: <TrendingUp size={18} />,      titulo: 'Projeção',   texto: 'Simulação do patrimônio futuro com juros compostos e cortes de despesa.' },
  { icon: <Bell size={18} />,            titulo: 'Lembretes',  texto: 'Alertas vinculáveis a lançamentos futuros, integrados ao calendário.' },
  { icon: <StickyNote size={18} />,      titulo: 'Murais',     texto: 'Quadros de notas estilo post-it com tabelas e busca, agenda de lembretes e notas soltas com calculadora.' },
  { icon: <CalendarClock size={18} />,   titulo: 'Previsão de caixa', texto: 'Saldo futuro das contas e comparação entre o previsto e o realizado.' },
  { icon: <Bell size={18} />,            titulo: 'Notificações', texto: 'Avisos de vencimentos, Data COM e proventos no navegador ou no app, e lançamento por voz no Android.' },
  { icon: <Landmark size={18} />,        titulo: 'Imposto de Renda', texto: 'Apoio à declaração dos investimentos: vendas, DARF, bens e proventos.' },
  { icon: <FileText size={18} />,        titulo: 'Import/Export', texto: 'Importação e exportação em Excel, backup e importação de faturas em PDF.' },
  { icon: <Wallet size={18} />,          titulo: 'Calculadoras', texto: 'Renda fixa, atualização monetária, à vista × parcelado, alugar × comprar, financeira e HP-12C.' },
  { icon: <ShieldCheck size={18} />,     titulo: 'Compartilhamento', texto: 'Conta conjunta: convide alguém e escolha módulos, contas e leitura ou edição.' },
]

export default function SobrePage() {
  const info = getVersionInfo()
  const descNivel = info.levels[info.current.level as keyof typeof info.levels]
  const [versaoAberta, setVersaoAberta] = useState<string | null>(null)
  const [antigasAbertas, setAntigasAbertas] = useState(false)

  const renderVersao = (v: VersaoAnterior) => {
    const aberta = versaoAberta === v.versao
    return (
      <div key={v.versao} className="rounded-lg border border-white/10 overflow-hidden">
        <button
          onClick={() => setVersaoAberta(aberta ? null : v.versao)}
          className="w-full flex items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
        >
          {aberta ? <ChevronDown size={14} style={{ color: '#8b92a8' }} /> : <ChevronRight size={14} style={{ color: '#8b92a8' }} />}
          <span className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 bg-av-blue/10 text-av-blue border border-av-blue/20">
            {v.icone}
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-[13.5px] font-medium text-white/85">v{v.versao} — {v.titulo}</span>
            <span className="block text-[12px]" style={{ color: '#8b92a8' }}>Lançada em {fmtDataVersao(v.data)}</span>
          </span>
        </button>
        {aberta && (
          <div className="px-3 pb-3 pt-1">
            <ul className="flex flex-col gap-2">
              {v.itens.map(x => (
                <li key={x.t} className="text-[13px] leading-snug" style={{ color: '#8b92a8' }}>
                  <span className="text-white/85 font-medium">{x.t}</span> — {x.d}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto flex flex-col gap-5">

      {/* Cabeçalho */}
      <section className="bg-[#1a1f2e] rounded-xl p-6 border border-white/5 flex items-center gap-4 flex-wrap">
        <div className="w-14 h-14 rounded-2xl bg-av-dark border border-blue-400/30 flex items-center justify-center flex-shrink-0">
          <Logo />
        </div>
        <div className="min-w-0">
          <h1 className="text-[24px] font-bold text-white leading-tight">Arquiteto de Valor</h1>
          <p className="text-[13px] text-av-green tracking-[2px] font-medium">BLUEPRINT</p>
          <p className="text-[14px] mt-1" style={{ color: '#8b92a8' }}>
            Gestão financeira pessoal — clareza e controle sobre o seu dinheiro.
          </p>
          <p className="text-[12px] mt-1" style={{ color: '#8b92a8' }}>
            Em desenvolvimento desde {fmtDataVersao(DATA_INICIO_PROJETO)}
          </p>
        </div>
        <span className="ml-auto text-[13px] font-medium px-3 py-1.5 rounded-full self-start
          bg-av-green/15 text-av-green border border-av-green/30">
          versão {APP_VERSION}
        </span>
      </section>

      {/* O que é */}
      <section className="bg-[#1a1f2e] rounded-xl p-5 border border-white/5">
        <h2 className="text-[15px] font-semibold text-white/80 mb-2">O que é</h2>
        <p className="text-[14px] leading-relaxed" style={{ color: '#8b92a8' }}>
          O <span className="text-white/80 font-medium">Arquiteto de Valor</span> é uma aplicação web
          para organizar suas finanças pessoais de ponta a ponta: contas, lançamentos, categorias,
          objetivos, relatórios e projeções. A ideia é dar uma visão arquitetada do seu patrimônio —
          do dia a dia ao longo prazo — para que cada decisão seja tomada com dados, não no escuro.
        </p>
      </section>

      {/* Recursos */}
      <section className="bg-[#1a1f2e] rounded-xl p-5 border border-white/5">
        <h2 className="text-[15px] font-semibold text-white/80 mb-4">Principais recursos</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {RECURSOS.map(r => (
            <div key={r.titulo} className="flex gap-3 p-3 rounded-lg bg-white/[0.02] border border-white/5">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0
                bg-av-blue/10 text-av-blue border border-av-blue/20">
                {r.icon}
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-white/85">{r.titulo}</p>
                <p className="text-[12px] mt-0.5 leading-snug" style={{ color: '#8b92a8' }}>{r.texto}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Mentores & IA */}
      <section className="bg-[#1a1f2e] rounded-xl p-5 border border-white/5">
        <h2 className="text-[15px] font-semibold text-white/80 mb-3 flex items-center gap-2">
          <Bot size={16} className="text-av-blue" /> Mentores & Assistente de IA
        </h2>
        <p className="text-[14px] leading-relaxed mb-3" style={{ color: '#8b92a8' }}>
          Escolha um mentor para te acompanhar — Arquiteta, Gato, Raposa ou Conselheiro — e dê um apelido a ele.
          Além de guiar os tutoriais de cada página, ele vira um chat com IA: conecte suas próprias credenciais
          (Claude, GPT, Gemini, DeepSeek e outros) e pergunte sobre o que está vendo na tela.
        </p>
        <div className="flex flex-wrap gap-2">
          {[
            { icon: <Sparkles size={13} />,    txt: 'Tutoriais guiados em cada página (F1)' },
            { icon: <ShieldCheck size={13} />, txt: 'Chaves de IA criptografadas (AES-256-GCM)' },
            { icon: <Bot size={13} />,         txt: 'Múltiplos provedores de IA' },
          ].map(t => (
            <span key={t.txt} className="flex items-center gap-1.5 text-[12px] px-2.5 py-1 rounded-full
              bg-white/5 text-white/70 border border-white/10">
              {t.icon}{t.txt}
            </span>
          ))}
        </div>
      </section>

      {/* Privacidade & segurança */}
      <section className="bg-[#1a1f2e] rounded-xl p-5 border border-white/5">
        <h2 className="text-[15px] font-semibold text-white/80 mb-2 flex items-center gap-2">
          <ShieldCheck size={16} className="text-av-green" /> Privacidade & segurança
        </h2>
        <p className="text-[14px] leading-relaxed" style={{ color: '#8b92a8' }}>
          Seus dados são isolados por usuário com Row Level Security no banco — cada conta enxerga apenas
          o que é seu. A sessão expira por inatividade, protegendo o acesso em computadores compartilhados; no
          app Android ela também é encerrada ao fechar o app. As notificações são opcionais e mostram nomes de contas
          e valores na tela do aparelho; o botão Sair e o botão do Perfil param os avisos naquele aparelho.
          Murais e notas são sempre só seus: nunca aparecem para quem você convidou a ver sua conta.
        </p>
      </section>

      {/* Versão atual */}
      <section className="bg-[#1a1f2e] rounded-xl p-5 border border-white/5">
        <h2 className="text-[15px] font-semibold text-white/80 mb-3">Versão atual</h2>
        <div className="flex items-center gap-2 mb-2">
          <span className="text-[13px] font-mono px-2 py-0.5 rounded bg-white/5 text-white/80 border border-white/10">
            v{APP_VERSION}
          </span>
          <span className="text-[12px] px-2 py-0.5 rounded-full bg-av-amber/15 text-av-amber">
            {descNivel}
          </span>
          <span className="text-[12px]" style={{ color: '#8b92a8' }}>
            Lançada em {fmtDataVersao(info.current.date)}
          </span>
        </div>
        <p className="text-[13px] leading-relaxed mb-3" style={{ color: '#8b92a8' }}>
          {info.current.description}
        </p>

        {/* Detalhe das novidades desta versão (14.1.0) */}
        <ul className="flex flex-col gap-2">
          {[
            { t: '📆 Parcelas no fim do mês', d: 'lançamentos, transferências e faturas parcelados nos dias 29, 30 ou 31 agora usam o último dia dos meses mais curtos (31/01, 28/02, 31/03), sem pular um mês nem repetir outro. As séries já lançadas continuam com as datas que têm.' },
            { t: '🔁 Quantidade de parcelas', d: 'aumentar ou reduzir as parcelas de uma série grava tudo de uma vez: se algo falhar, nada muda.' },
            { t: '📅 Um só filtro de período', d: 'na página do ativo, o “Período de análise” fica no cabeçalho fixo, sempre visível, e vale para os gráficos e para a posição nos destaques. Operações recentes e Últimos dividendos mostram todo o histórico.' },
            { t: '🧾 Operações recentes', d: 'a data de cada operação não é mais cortada: sem espaço, a linha quebra em duas.' },
            { t: '🧭 Relatórios sempre à vista', d: 'no menu lateral, os itens de Relatórios ficam sempre abertos, sem o botão de expandir.' },
            { t: '🛡️ Componentes atualizados', d: 'bibliotecas do sistema atualizadas com correções de segurança.' },
          ].map(x => (
            <li key={x.t} className="text-[13px] leading-snug" style={{ color: '#8b92a8' }}>
              <span className="text-white/85 font-medium">{x.t}</span> — {x.d}
            </li>
          ))}
        </ul>
      </section>

      {/* Versões anteriores — recolhido por padrão */}
      <section className="bg-[#1a1f2e] rounded-xl p-5 border border-white/5">
        <h2 className="text-[15px] font-semibold text-white/80 mb-3">Versões anteriores</h2>
        <div className="flex flex-col gap-2">
          {VERSOES_ANTERIORES.slice(0, VERSOES_RECENTES).map(renderVersao)}

          {VERSOES_ANTERIORES.length > VERSOES_RECENTES && (
            <div className="rounded-lg border border-white/10 overflow-hidden">
              <button
                onClick={() => setAntigasAbertas(a => !a)}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
              >
                {antigasAbertas ? <ChevronDown size={14} style={{ color: '#8b92a8' }} /> : <ChevronRight size={14} style={{ color: '#8b92a8' }} />}
                <span className="min-w-0 flex-1">
                  <span className="text-[13.5px] font-medium text-white/85">Versões mais antigas</span>
                  <span className="block text-[12px]" style={{ color: '#8b92a8' }}>
                    {VERSOES_ANTERIORES.length - VERSOES_RECENTES} versões
                  </span>
                </span>
              </button>
              {antigasAbertas && (
                <div className="px-3 pb-3 pt-1 flex flex-col gap-2">
                  {VERSOES_ANTERIORES.slice(VERSOES_RECENTES).map(renderVersao)}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Ajuda */}
      <section className="bg-[#1a1f2e] rounded-xl p-5 border border-white/5">
        <h2 className="text-[15px] font-semibold text-white/80 mb-2 flex items-center gap-2">
          <HelpCircle size={16} className="text-av-blue" /> Precisa de ajuda?
        </h2>
        <p className="text-[14px] leading-relaxed" style={{ color: '#8b92a8' }}>
          Cada página tem um tutorial guiado. Abra-o pelo botão de versão na barra lateral ou pelo
          atalho <span className="text-white/80 font-medium">F1</span> a qualquer momento.
        </p>
      </section>

      {/* Sobre o criador */}
      <section className="bg-[#1a1f2e] rounded-xl p-5 border border-white/5">
        <h2 className="text-[15px] font-semibold text-white/80 mb-3">Sobre o criador</h2>
        <div className="flex items-start gap-4 flex-wrap">
          <div className="w-16 h-16 rounded-full overflow-hidden flex items-center justify-center text-[32px] flex-shrink-0
            bg-av-blue/10 border border-av-blue/20">
            <img
              src="/criador.jpg"
              alt="Foto do criador"
              className="w-full h-full object-cover"
              onError={e => {
                // Sem o arquivo em /public/criador.jpg, cai no emoji.
                const img = e.target as HTMLImageElement
                img.style.display = 'none'
                img.parentElement!.textContent = '👨‍💻'
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-semibold text-white/90">Djalma Jr.</p>
            <p className="text-[13px] text-av-green mb-2">Desenvolvedor e criador do Arquiteto de Valor</p>
            <p className="text-[14px] leading-relaxed" style={{ color: '#8b92a8' }}>
              Apaixonado por tecnologia e por finanças pessoais, criei o Arquiteto de Valor
              para transformar a forma como acompanho meu dinheiro — saindo das planilhas soltas
              para uma visão arquitetada, clara e do dia a dia ao longo prazo. Este projeto é a
              união dessas duas paixões: código que organiza valor.
            </p>
          </div>
        </div>
      </section>

      <p className="text-center text-[12px] py-2 flex items-center justify-center gap-1.5"
        style={{ color: '#8b92a8' }}>
        Feito com <Heart size={12} className="text-red-400 fill-red-400" /> para organizar o seu valor.
      </p>
    </div>
  )
}
