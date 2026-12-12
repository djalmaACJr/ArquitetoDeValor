// src/lib/conteudoMascotes.ts
//
// Biblioteca viva de conteúdo dos 4 mascotes. Cada personagem tem
// personalidade própria, vocabulário próprio e território didático.
// Ver `Documentação/MASCOTES.md` para o guia editorial completo.
//
// As funções `escolherDica()` e `fala()` são consumidas por `MascoteDica`
// e telas que querem variar mensagens contextualmente.

import type { MascoteNome, MascotePose } from '../components/ui/Mascote'

// ──────────────────────────────────────────────────────────────────────────
// Frases-assinatura — pequenas marcas verbais de cada mascote
// ──────────────────────────────────────────────────────────────────────────

export const ASSINATURAS: Record<MascoteNome, string[]> = {
  sabio: [
    'Devagar se vai ao longe — em finanças, é literal.',
    'Não se planta um carvalho e se colhe no mesmo mês.',
    'A sabedoria do longo prazo é sua maior riqueza.',
    'O que parece pequeno hoje vira grande com o tempo.',
    'Disciplina vence talento — sempre.',
  ],
  arquiteta: [
    'Estrutura primeiro, estética depois.',
    'Sem medição não há controle.',
    'Vamos abrir a planilha — você vai gostar do que vê.',
    'Cada gasto tem um lugar no projeto.',
    'O cálculo não mente — vamos olhar juntos.',
  ],
  gato: [
    'Abracadinheiro! Os juros compostos chegaram.',
    'Esse é o feitiço mais antigo do mundo — e o mais poderoso.',
    'Pequeno hoje, mágico amanhã.',
    'Bola de cristal? Não preciso — eu tenho a planilha.',
    'O tempo é o pó mágico que faz tudo funcionar.',
  ],
  raposa: [
    'Toda decisão tem um custo de oportunidade — sempre.',
    'Quem sabe quando *não* agir, ganha mais que quem sempre age.',
    'Mercado é leitura, não palpite.',
    'Há sempre dois lados — e o seu interesse fica num deles.',
    'Astúcia não é trapaça. É enxergar primeiro.',
  ],
}

// ──────────────────────────────────────────────────────────────────────────
// Dicas educacionais curtas — 1 a 2 frases por dica
// Categorizadas por mascote e tema. Servem como "frases do dia".
// ──────────────────────────────────────────────────────────────────────────

export interface Dica {
  /** Tema livre — usado para selecionar dicas relevantes ao contexto */
  tema:     string
  /** Pose recomendada para acompanhar a dica */
  pose:     MascotePose
  /** O texto em si (1-3 frases curtas) */
  texto:    string
  /**
   * Marca uma dica "de bolso" (1 frase curta, poucas palavras) — pensada
   * pra caber no balão compacto do app Android e do navegador em
   * celular/tablet, onde o texto longo das dicas normais quebra o layout.
   * Omitido = dica normal, só pro navegador desktop (ver `escolherDica`).
   */
  curta?:   boolean
}

export const DICAS: Record<MascoteNome, Dica[]> = {
  // ─── Sábio — ~50 dicas: mentor experiente, disciplina, tempo, hábito ───
  sabio: [
    { tema: 'tempo',       pose: 'sentado',   texto: 'Quem começa a investir aos 25 com R$ 200/mês chega aos 60 com mais dinheiro do que quem começa aos 40 com R$ 500. Tempo > talento.' },
    { tema: 'disciplina',  pose: 'sentado',   texto: 'Investir é um hábito. Quem aporta nos meses bons e nos ruins, vence quem só aporta quando se anima.' },
    { tema: 'dívida',      pose: 'curioso',   texto: 'Antes de procurar o investimento perfeito, quite o cartão de crédito. Nenhuma aplicação rende 15% ao mês — mas é isso que ele cobra de você.' },
    { tema: 'crise',       pose: 'sentado',   texto: 'Já vi a bolsa cair 40% e voltar inteira em 18 meses. Quem vendeu no fundo, perdeu. Quem dormiu, ganhou.' },
    { tema: 'meta',        pose: 'curioso',   texto: 'Defina o porquê antes do quanto. "Quero R$ 500 mil" é vago. "Quero comprar minha casa em 8 anos" é um plano.' },
    { tema: 'paciência',   pose: 'feliz',     texto: 'O carvalho cresce dois centímetros por ano. Depois de vinte anos, ninguém repara que ele começou pequeno.' },
    { tema: 'tempo',       pose: 'sentado',   texto: 'O melhor dia pra plantar uma árvore foi há 20 anos. O segundo melhor é hoje. Vale pra investimento também.' },
    { tema: 'hábito',      pose: 'sentado',   texto: 'Renda não é riqueza. Riqueza é o que sobra depois que você gastou — e isso depende do hábito, não do salário.' },
    { tema: 'compra',      pose: 'curioso',   texto: 'A pior decisão financeira é a tomada com pressa. Espere 48 horas para qualquer compra acima de R$ 500.' },
    { tema: 'sabedoria',   pose: 'sentado',   texto: 'Quem ensina os filhos sobre dinheiro deixa herança mais duradoura que qualquer testamento.' },
    { tema: 'medo',        pose: 'espantado', texto: 'O medo de perder dinheiro fez mais gente pobre do que perdas reais. Aja — mas com paciência.' },
    { tema: 'simplicidade',pose: 'sentado',   texto: 'Investidores que ganham mais são os que entendem o que possuem. Se não consegue explicar o investimento em uma frase, não invista nele.' },
    { tema: 'tempo',       pose: 'curioso',   texto: 'Pergunta certa: "estarei feliz com essa decisão daqui a 10 anos?". A maioria das ruins não passa por essa peneira.' },
    { tema: 'paciência',   pose: 'sentado',   texto: 'O mercado paga aos pacientes o que tira dos impacientes. Sempre foi assim.' },
    { tema: 'disciplina',  pose: 'andando',   texto: 'Aportar todo dia 5, doa o que doer. É menos sobre o quanto e mais sobre nunca parar.' },
    { tema: 'crise',       pose: 'sentado',   texto: 'Crises econômicas vêm de tempos em tempos. Quem não tem reserva, vende ativos no pior preço. Reserva é coragem comprada antecipadamente.' },
    { tema: 'comparação',  pose: 'curioso',   texto: 'A vida do vizinho parece melhor por fora. Por dentro, frequentemente é financiada por dívidas que vocês dois não vê.' },
    { tema: 'lição',       pose: 'feliz',     texto: 'Aprenda com cada erro próprio — e com 100 erros alheios. Sai mais barato.' },
    { tema: 'consumo',     pose: 'sentado',   texto: 'Carro novo perde 20% no primeiro ano. Carro de 3 anos perde 7%. Pequena escolha, grande diferença ao longo da vida.' },
    { tema: 'tempo',       pose: 'sentado',   texto: 'A pergunta certa não é "esse investimento é bom?", mas "esse investimento serve pra QUAL prazo?".' },
    { tema: 'hábito',      pose: 'feliz',     texto: 'Quem registra cada lançamento por 3 meses já entendeu mais de finanças que 99% dos seus colegas.' },
    { tema: 'simplicidade',pose: 'sentado',   texto: 'Investidor médio não precisa de 12 fundos. Três bem escolhidos cobrem 95% do que dá pra fazer.' },
    { tema: 'erros',       pose: 'triste',    texto: 'Já cometi todos os erros que você vai cometer. Não significa que eu desista — significa que sei o caminho de volta.' },
    { tema: 'medo',        pose: 'curioso',   texto: 'Quando a notícia fala em "pânico no mercado", lembre: pânico é estado emocional, não de planilha. Sua planilha continua firme.' },
    { tema: 'meta',        pose: 'sentado',   texto: 'Toda meta financeira precisa de prazo, valor e propósito. Falta um, vira sonho.' },
    { tema: 'tempo',       pose: 'sentado',   texto: 'Esperar é a habilidade mais cara do mercado — porque é a mais rara.' },
    { tema: 'dívida',      pose: 'espantado', texto: 'Empréstimo "pra dar entrada num negócio" raramente termina bem. Comece com seu próprio capital, ou nem comece.' },
    { tema: 'compra',      pose: 'sentado',   texto: 'Quanto vale o item? Não o preço — o tempo da sua vida que você gastou pra pagá-lo.' },
    { tema: 'riqueza',     pose: 'feliz',     texto: 'A primeira fortuna está no controle dos gastos. A segunda, no investimento do que sobra. A terceira, em ensinar isso a outros.' },
    { tema: 'paciência',   pose: 'sentado',   texto: 'O dia em que o juros compostos viram visíveis é o dia em que você quase desistiu. Não desista perto do fim.' },
    { tema: 'experiência', pose: 'sentado',   texto: 'Vivi a hiperinflação. Vivi os 30% ao mês de juros. Vivi a explosão das pontocom. Cada uma terminou — você também vai sobreviver à atual.' },
    { tema: 'reserva',     pose: 'curioso',   texto: 'Reserva de emergência não é "perda de oportunidade". É o que permite que você capture oportunidades sem ter que vender ativos no susto.' },
    { tema: 'consumo',     pose: 'andando',   texto: 'Cada compra é um voto no tipo de pessoa que você está se tornando. Vote com cuidado.' },
    { tema: 'tempo',       pose: 'sentado',   texto: 'Os 10 primeiros anos parecem que nada acontece. Os 10 seguintes mudam tudo. Persistir é o filtro.' },
    { tema: 'humildade',   pose: 'sentado',   texto: 'Quem se acha esperto demais perde mais que quem se sabe limitado. Humildade vence sofisticação.' },
    { tema: 'hábito',      pose: 'sentado',   texto: 'O orçamento é como um espelho — desconfortável às vezes, mas honesto. Use-o pra ajustar, não pra se julgar.' },
    { tema: 'crise',       pose: 'curioso',   texto: 'Toda crise é também uma oferta. Quem tinha reserva comprou nas máximas mais baratas da década.' },
    { tema: 'dívida',      pose: 'sentado',   texto: 'Dívida boa: compra ativo que rende mais que o juro (raríssimo). Dívida ruim: todo o resto. Comece sempre pela ruim.' },
    { tema: 'consumo',     pose: 'curioso',   texto: 'A diferença entre quem fica rico e quem fica pobre não é a renda — é o que eles fazem com ela.' },
    { tema: 'tempo',       pose: 'sentado',   texto: 'Você não controla os juros. Não controla a inflação. Não controla a bolsa. Controla seu aporte e seu prazo — e isso já é 90% do resultado.' },
    { tema: 'sucessão',    pose: 'sentado',   texto: 'Riqueza herdada sem educação financeira dura uma geração. Riqueza construída ensina a próxima a manter.' },
    { tema: 'foco',        pose: 'sentado',   texto: 'Foque no que você pode controlar: gastos, aportes, tempo no mercado. O resto é ruído.' },
    { tema: 'erro',        pose: 'triste',    texto: 'Errei quando comprei a euforia em 1990. Errei quando vendi no pavor de 2008. Cada erro me ensinou — e fica mais barato aprender com os meus.' },
    { tema: 'simplicidade',pose: 'feliz',     texto: 'O segredo nunca foi a fórmula mágica. Foi: gastar menos do que ganha, investir a diferença, repetir por décadas.' },
    { tema: 'paciência',   pose: 'sentado',   texto: 'Mercado: máquina de transferir dinheiro do impaciente pro paciente. Decide pra qual lado quer estar.' },
    { tema: 'risco',       pose: 'curioso',   texto: 'Risco não é volatilidade — é perder o que você não pode repor. Conheça seus limites antes de procurar retorno.' },
    { tema: 'sabedoria',   pose: 'sentado',   texto: 'O dinheiro amplifica quem você já é. Se você é gentil, ele faz bem. Se é arrogante, faz mal. Cuide do caráter antes da carteira.' },
    { tema: 'tempo',       pose: 'sentado',   texto: '"Não tenho tempo pra cuidar das finanças" é a frase mais cara que se diz por aí. Tudo se paga depois — com juros.' },
    { tema: 'meta',        pose: 'feliz',     texto: 'Comemore as pequenas vitórias. O primeiro mês no azul, o primeiro R$ 1.000 reservado, o primeiro aporte mensal repetido. Hábito vem das pequenas vitórias.' },
    { tema: 'tempo',       pose: 'sentado',   texto: 'Em cinco anos, você só vai lembrar das decisões grandes. Tome essas com cuidado. As pequenas, deixe pro hábito.' },

    // ── Lote +50 (2026-11) ─────────────────────────────────────────
    { tema: 'promessa',      pose: 'sentado',   texto: 'Cada centavo guardado hoje é uma promessa feita ao seu eu de daqui a 20 anos. Honre essa palavra.' },
    { tema: 'hábito',        pose: 'andando',   texto: 'Pague-se primeiro. Aporte ANTES de qualquer outra despesa do mês — o que sobra é o que você tinha de verdade.' },
    { tema: 'euforia',       pose: 'espantado', texto: 'Quando todos garantem "essa nunca cai", lembre que essa frase ecoou em 1929, em 2000, em 2008. A história não repete, mas rima.' },
    { tema: 'comparação',    pose: 'sentado',   texto: 'Não compare seu capítulo 3 com o capítulo 20 do outro. Cada jornada financeira tem seu ritmo.' },
    { tema: 'hábito',        pose: 'curioso',   texto: 'Quem registra suas despesas por 90 dias enxerga o invisível. O orçamento não muda no papel — muda na consciência.' },
    { tema: 'fraude',        pose: 'espantado', texto: 'Promessa de "lucro fácil" raramente é lucro. Geralmente é o seu dinheiro indo embora sob nome bonito.' },
    { tema: 'recomeço',      pose: 'feliz',     texto: 'Errou ontem? Recomece hoje. O mercado não cobra arrependimento — cobra reação.' },
    { tema: 'ordem',         pose: 'sentado',   texto: 'Antes de subir o padrão de vida, sobe o padrão de poupança. A ordem importa.' },
    { tema: 'dívida',        pose: 'espantado', texto: 'Endividar-se pra investir é dança com o diabo. Quem ganhou conta histórias; quem perdeu, esconde.' },
    { tema: 'paciência',     pose: 'feliz',     texto: 'O patrimônio se constrói uma decisão por vez. A próxima decisão é sua.' },
    { tema: 'rotina',        pose: 'sentado',   texto: 'Reveja seu orçamento toda primeira quinta-feira do mês. Frequência cria o hábito; o hábito cria o resultado.' },
    { tema: 'riqueza',       pose: 'curioso',   texto: 'Quem confunde renda com riqueza vive sempre apertado, ganhe o que ganhar.' },
    { tema: 'experiência',   pose: 'sentado',   texto: 'Já fui pobre. Já fui apertado. Hoje sei: o que muda não é o salário — é a disciplina.' },
    { tema: 'consumo',       pose: 'curioso',   texto: 'Antes de gastar, pergunte: "Vou lembrar dessa compra daqui a 1 ano?". A maioria das ruins falha nesse teste.' },
    { tema: 'aviso',         pose: 'sentado',   texto: 'Cuidado com o "só desta vez". Geralmente vira "só desta vez por mês" — e o orçamento sangra devagar.' },
    { tema: 'hábito',        pose: 'sentado',   texto: 'O hábito é mais forte que a motivação. Por isso, automatize tudo que puder. Motivação cansa; sistema persiste.' },
    { tema: 'propósito',     pose: 'sentado',   texto: 'Anote sua razão financeira (o porquê) em algum lugar visível. Quando a tentação chegar, leia antes de gastar.' },
    { tema: 'consumo',       pose: 'espantado', texto: 'Ofertas com "tempo limitado" existem pra desligar seu pensamento. Compre sempre com 24 horas de distância.' },
    { tema: 'vida',          pose: 'sentado',   texto: 'Saúde, tempo e dinheiro — quem cuida dos três por décadas é raro. Você ainda pode ser um deles.' },
    { tema: 'rotina',        pose: 'curioso',   texto: 'Reveja contratos de seguro, plano de saúde e telefonia uma vez por ano. Mudou de fase de vida? Renegocie.' },
    { tema: 'dívida',        pose: 'espantado', texto: 'Empréstimo consignado parece amigo, mas é o último que sai do salário. Pode te prender por anos.' },
    { tema: 'consistência',  pose: 'sentado',   texto: 'Mil pequenas decisões certas valem mais que uma jogada brilhante. A consistência é o brilho silencioso.' },
    { tema: 'aprendizado',   pose: 'curioso',   texto: 'Antes de gastar com aulas pra ganhar mais, gaste tempo dominando o que já tem. Quem otimiza o atual aprende mais rápido.' },
    { tema: 'consumo',       pose: 'espantado', texto: 'Carro novo é o conforto mais caro do mundo. Em 5 anos vale metade — e a metade que sumiu pagaria muito.' },
    { tema: 'consistência',  pose: 'feliz',     texto: 'Você não precisa ser o mais inteligente. Precisa ser o mais consistente. Vence quem está lá no fim.' },
    { tema: 'família',       pose: 'sentado',   texto: 'Casamento financeiro: conversa de dinheiro entre parceiros, todo mês. Sem tabu, sem cobrança. Só transparência.' },
    { tema: 'procrastinação',pose: 'triste',    texto: '"Vou começar quando ganhar mais" é a mentira mais cara que dizemos a nós mesmos.' },
    { tema: 'tempo',         pose: 'sentado',   texto: 'Daqui a 10 anos, alguém vai dizer "queria ter começado em 2026". Não seja essa pessoa.' },
    { tema: 'consciência',   pose: 'curioso',   texto: 'Caderninho ao lado da carteira: anote cada gasto em dinheiro do dia. A clareza muda comportamento mesmo sem cortar nada.' },
    { tema: 'fraude',        pose: 'espantado', texto: 'Pirâmides financeiras prometem "renda passiva fácil". Renda passiva real exige patrimônio acumulado.' },
    { tema: 'recomeço',      pose: 'feliz',     texto: 'Você não está atrasado. Está exatamente onde a maioria começa — agora.' },
    { tema: 'renda-extra',   pose: 'sentado',   texto: 'Toda renda extra: 50% pra reserva ou investimento, 30% pra prazer planejado, 20% pra abater dívidas.' },
    { tema: 'aviso',         pose: 'sentado',   texto: 'Não confunda otimismo com plano. Esperança não paga conta — depósito sim.' },
    { tema: 'liberdade',     pose: 'feliz',     texto: 'A liberdade financeira não é luxo. É a possibilidade de dizer "não" sem pagar caro por isso.' },
    { tema: 'aporte',        pose: 'sentado',   texto: 'Antes de cancelar um aporte por aperto, corte 1 despesa fixa. O aporte é o que constrói; a despesa, o que dispersa.' },
    { tema: 'aviso',         pose: 'espantado', texto: 'Garantir empréstimo de terceiro tem cara de amizade, custa como dívida própria. Pense antes do "sim".' },
    { tema: 'simplicidade',  pose: 'sentado',   texto: 'O dia em que parar de procurar a fórmula mágica e começar a aportar é o dia em que a vida financeira muda.' },
    { tema: 'consumo',       pose: 'curioso',   texto: 'Defina um "dia da semana sem gasto". 4 dias por mês × 12 = 48 dias por ano. Soma.' },
    { tema: 'alavancagem',   pose: 'espantado', texto: 'Cuidado com a "calculinha" mental: "se eu pego 100 mil emprestado e investir, ganho a diferença". Quase sempre dá errado.' },
    { tema: 'experiência',   pose: 'triste',    texto: 'A pior fase financeira da minha vida foi a melhor escola que tive. Cada aperto ensina algo que livro nenhum cobre.' },
    { tema: 'preparo',       pose: 'sentado',   texto: 'Antes de qualquer investimento novo, leia o regulamento ou prospecto. 30 minutos hoje salvam anos de erro.' },
    { tema: 'aviso',         pose: 'curioso',   texto: 'Comprar pra "guardar e vender mais caro" só funciona quando há demanda futura e estoque escasso. Em dúvida, não compre.' },
    { tema: 'meta',          pose: 'sentado',   texto: 'Onde você quer estar em 5 anos? Volte ao hoje e veja se está caminhando pra lá. Pequenas correções a tempo importam.' },
    { tema: 'reserva',       pose: 'sentado',   texto: 'Reserva primeiro, sempre. Sem ela, qualquer susto vira dívida nova e cancela meses de aporte.' },
    { tema: 'aprendizado',   pose: 'curioso',   texto: 'Não confunda "investir em si" com "gastar com cursos". Investir é o que muda comportamento. O resto é só certificado.' },
    { tema: 'identidade',    pose: 'feliz',     texto: 'Você é maior que a soma das suas compras. O que define seu valor não é o que você tem.' },
    { tema: 'planejamento',  pose: 'sentado',   texto: 'Lance hoje as despesas previstas pro mês. Quando elas chegarem, você já decidiu antes — emoção fica fora.' },
    { tema: 'aviso',         pose: 'curioso',   texto: 'Quem investe e fala alto sobre lucros geralmente esconde as perdas. Use estatística, não anedotas.' },
    { tema: 'persistência',  pose: 'feliz',     texto: 'O caminho parece longo no começo. Olhe pra trás depois de 1 ano — você passou mais do que pensava.' },
    { tema: 'revisão',       pose: 'sentado',   texto: 'No fim do ano, faça o "balanço anual": receita total, despesa total, patrimônio em 31/12. Compare com o ano anterior. Tendência > momento.' },

    // ── Lote curto (2026-12) — 50 dicas de bolso, 1 frase, pro celular/app ──
    { tema: 'tempo',         pose: 'sentado',   curta: true, texto: 'Tempo no mercado vale mais que acertar o momento certo.' },
    { tema: 'disciplina',    pose: 'sentado',   curta: true, texto: 'O hábito de aportar importa mais que o valor aportado.' },
    { tema: 'dívida',        pose: 'espantado', curta: true, texto: 'Quite a dívida cara antes de buscar o investimento perfeito.' },
    { tema: 'reserva',       pose: 'sentado',   curta: true, texto: 'Quem tem reserva dorme tranquilo nas crises.' },
    { tema: 'paciência',     pose: 'sentado',   curta: true, texto: 'Paciência é o investimento que nunca falha.' },
    { tema: 'hábito',        pose: 'feliz',     curta: true, texto: 'Riqueza se constrói com hábito, não com sorte.' },
    { tema: 'tempo',         pose: 'sentado',   curta: true, texto: 'O melhor momento pra começar foi ontem. O segundo melhor é hoje.' },
    { tema: 'simplicidade',  pose: 'sentado',   curta: true, texto: 'Se não entende o investimento, não entre nele.' },
    { tema: 'crise',         pose: 'sentado',   curta: true, texto: 'Quem vende no pânico transforma queda em perda.' },
    { tema: 'meta',          pose: 'curioso',   curta: true, texto: 'Meta sem prazo é só um desejo.' },
    { tema: 'consumo',       pose: 'sentado',   curta: true, texto: 'Espere 48 horas antes de qualquer compra grande.' },
    { tema: 'medo',          pose: 'espantado', curta: true, texto: 'Medo é mau conselheiro em dia de queda.' },
    { tema: 'erro',          pose: 'triste',    curta: true, texto: 'Todo erro vira lição se você não repetir.' },
    { tema: 'foco',          pose: 'sentado',   curta: true, texto: 'Controle o que pode: gasto, aporte, tempo.' },
    { tema: 'riqueza',       pose: 'feliz',     curta: true, texto: 'Riqueza é o que sobra, não o que entra.' },
    { tema: 'disciplina',    pose: 'andando',   curta: true, texto: 'Aporte todo mês, bom ou ruim. Disciplina vence o humor do mercado.' },
    { tema: 'consumo',       pose: 'curioso',   curta: true, texto: 'Pergunte: vou lembrar dessa compra em um ano?' },
    { tema: 'paciência',     pose: 'sentado',   curta: true, texto: 'O mercado recompensa quem espera, não quem reage.' },
    { tema: 'hábito',        pose: 'feliz',     curta: true, texto: 'Registrar gastos por 90 dias já muda sua relação com dinheiro.' },
    { tema: 'dívida',        pose: 'espantado', curta: true, texto: 'Nenhum investimento paga o juro do cartão. Quite primeiro.' },
    { tema: 'tempo',         pose: 'sentado',   curta: true, texto: 'Dez anos parecem não mudar nada. Depois, tudo muda.' },
    { tema: 'simplicidade',  pose: 'sentado',   curta: true, texto: 'Três ativos bem escolhidos bastam pra maioria.' },
    { tema: 'reserva',       pose: 'curioso',   curta: true, texto: 'Reserva não é oportunidade perdida — é liberdade garantida.' },
    { tema: 'consumo',       pose: 'sentado',   curta: true, texto: 'Cada compra é um voto no futuro que você escolhe.' },
    { tema: 'humildade',     pose: 'sentado',   curta: true, texto: 'Quem se acha infalível aprende caro.' },
    { tema: 'crise',         pose: 'curioso',   curta: true, texto: 'Toda crise também é uma oferta — se você tiver caixa.' },
    { tema: 'sucessão',      pose: 'sentado',   curta: true, texto: 'Ensine seus filhos sobre dinheiro. É a herança que não acaba.' },
    { tema: 'risco',         pose: 'curioso',   curta: true, texto: 'Risco real é perder o que você não pode repor.' },
    { tema: 'tempo',         pose: 'sentado',   curta: true, texto: 'O que você controla: aporte e prazo. O resto é ruído.' },
    { tema: 'meta',          pose: 'feliz',     curta: true, texto: 'Celebre a primeira vitória. O hábito nasce dela.' },
    { tema: 'promessa',      pose: 'sentado',   curta: true, texto: 'Cada aporte é uma promessa ao seu eu do futuro.' },
    { tema: 'hábito',        pose: 'andando',   curta: true, texto: 'Pague-se primeiro — aporte antes de qualquer gasto.' },
    { tema: 'euforia',       pose: 'espantado', curta: true, texto: '"Essa nunca cai" já foi dito antes de toda grande queda.' },
    { tema: 'fraude',        pose: 'espantado', curta: true, texto: 'Lucro fácil prometido por estranho é golpe, não sorte.' },
    { tema: 'recomeço',      pose: 'feliz',     curta: true, texto: 'Errou? Recomece hoje. O mercado não cobra arrependimento.' },
    { tema: 'rotina',        pose: 'sentado',   curta: true, texto: 'Revise o orçamento todo mês, no mesmo dia.' },
    { tema: 'consistência',  pose: 'sentado',   curta: true, texto: 'Mil decisões certas valem mais que uma jogada genial.' },
    { tema: 'dívida',        pose: 'espantado', curta: true, texto: 'Consignado parece amigo, mas prende seu salário por anos.' },
    { tema: 'propósito',     pose: 'sentado',   curta: true, texto: 'Anote seu porquê. Leia antes de gastar por impulso.' },
    { tema: 'consumo',       pose: 'espantado', curta: true, texto: '"Tempo limitado" é gatilho pra desligar seu pensamento. Espere.' },
    { tema: 'liberdade',     pose: 'feliz',     curta: true, texto: 'Liberdade financeira é poder dizer não sem pagar caro.' },
    { tema: 'aporte',        pose: 'sentado',   curta: true, texto: 'Antes de cortar o aporte, corte uma despesa fixa.' },
    { tema: 'experiência',   pose: 'sentado',   curta: true, texto: 'Toda fase apertada ensina algo que nenhum livro cobre.' },
    { tema: 'preparo',       pose: 'sentado',   curta: true, texto: 'Leia o regulamento antes de investir. 30 minutos evitam anos de erro.' },
    { tema: 'planejamento',  pose: 'sentado',   curta: true, texto: 'Lance a despesa prevista antes dela chegar. Decida sem pressão.' },
    { tema: 'persistência',  pose: 'feliz',     curta: true, texto: 'Olhe pra trás depois de um ano — você andou mais do que pensa.' },
    { tema: 'revisão',       pose: 'sentado',   curta: true, texto: 'Faça um balanço no fim do ano. Tendência importa mais que o mês.' },
    { tema: 'identidade',    pose: 'feliz',     curta: true, texto: 'O dinheiro amplifica quem você já é. Cuide do caráter primeiro.' },
    { tema: 'aviso',         pose: 'sentado',   curta: true, texto: 'Otimismo não paga conta. Só o aporte paga.' },
    { tema: 'tempo',         pose: 'sentado',   curta: true, texto: 'Daqui a 10 anos, você vai agradecer o aporte de hoje.' },
  ],

  // ─── Arquiteta — ~50 dicas: estrutura, cálculo, planejamento, métricas ───
  arquiteta: [
    { tema: 'orçamento',     pose: 'curioso',   texto: 'Regra simples: 50% essenciais, 30% variáveis, 20% poupança e dívida. Não é sagrada — é o ponto de partida pra você ajustar.' },
    { tema: 'reserva',       pose: 'curioso',   texto: 'Reserva de emergência = gastos mensais essenciais × 6. Antes disso, qualquer investimento de risco é otimismo, não estratégia.' },
    { tema: 'meta',          pose: 'sentado',   texto: '"Economizar mais" não é meta — é desejo. "Guardar R$ 5.000 até dez/2027" é meta. Específica, mensurável, com prazo.' },
    { tema: 'categoria',     pose: 'curioso',   texto: 'Se 35% do seu orçamento está em "Outros", você não tem orçamento — tem planilha. Subdivida até cada categoria explicar exatamente onde o dinheiro foi.' },
    { tema: 'controle',      pose: 'sentado',   texto: 'Medir um mês muda pouco. Medir doze meses muda tudo. Os padrões ficam óbvios.' },
    { tema: 'fixos',         pose: 'espantado', texto: 'Despesas fixas crescendo é o sinal mais perigoso — corrige raiz, não folha. Renegocia. Troca. Cancela.' },
    { tema: 'planejamento',  pose: 'sentado',   texto: 'Plano financeiro tem três camadas: hoje (orçamento), amanhã (reserva), depois de amanhã (investimento). Pular ordem é receita pra dor de cabeça.' },
    { tema: 'patrimônio',    pose: 'curioso',   texto: 'Patrimônio líquido = ativos − passivos. Calcule trimestralmente. Se não cresce, algo do plano não está saindo do papel.' },
    { tema: 'planilha',      pose: 'sentado',   texto: 'Toda planilha precisa responder 3 perguntas: quanto eu tenho, quanto eu devo, quanto eu posso poupar. O resto é detalhe.' },
    { tema: 'cartão',        pose: 'espantado', texto: 'Cartão de crédito não é renda extra. É antecipação. Pagou só o mínimo? Multiplique por 10 e veja quanto vai pagar de juros — vai assustar.' },
    { tema: 'aporte',        pose: 'sentado',   texto: 'Automatize seus aportes: débito no dia 5, antes de qualquer outro gasto. "Pague-se primeiro" não é frase de auto-ajuda — é estatística.' },
    { tema: 'fluxo',         pose: 'curioso',   texto: 'Saldo no fim do mês: receitas − despesas. Se está negativo, há vazamento. Auditoria começa pela maior categoria.' },
    { tema: 'meta',          pose: 'andando',   texto: 'Meta dividida em 12 parcelas mensais vira hábito. Meta de "fim de ano" vira corrida desesperada em dezembro.' },
    { tema: 'taxa',          pose: 'curioso',   texto: 'Taxa de poupança ideal: 20% da renda. Abaixo de 10%, você não constrói patrimônio. Acima de 30%, ótimo — mas cuidado com qualidade de vida.' },
    { tema: 'inflação',      pose: 'espantado', texto: 'Inflação de 5% ao ano transforma R$ 1.000 em R$ 950 de poder de compra. Em 10 anos, R$ 600. Dinheiro parado não está "seguro" — está derretendo.' },
    { tema: 'previdência',   pose: 'sentado',   texto: 'INSS sozinho substitui só 60-70% do salário (e com teto). Quem ganha mais que o teto precisa de plano próprio — calcule a diferença, vai ser maior do que pensa.' },
    { tema: 'categoria',     pose: 'curioso',   texto: 'Subdivida sua maior categoria de despesa por 3 meses. Padrões escondidos aparecem — onde corta é onde libera renda pra investir.' },
    { tema: 'simulação',     pose: 'sentado',   texto: 'Antes de comprar parcelado, calcule à vista com desconto: muitas vezes o cash equivalente quita 3 meses do parcelamento.' },
    { tema: 'transferência', pose: 'curioso',   texto: 'Transferências entre contas próprias não são receita nem despesa — são movimentação. Categorize separado pra não inflar seu fluxo.' },
    { tema: 'recorrência',   pose: 'espantado', texto: 'Auditoria anual de assinaturas economiza, em média, R$ 200/mês. Em 30 anos a 8% = R$ 224.000. Pequeno hábito, grande retorno.' },
    { tema: 'imposto',       pose: 'sentado',   texto: 'Imposto sobre investimentos varia (15% acima de 720 dias para renda fixa). Planejar o resgate pelo tempo certo pode aumentar líquido em 7%.' },
    { tema: 'liquidez',      pose: 'curioso',   texto: 'Tem 3 tipos de dinheiro: emergência (líquido), curto prazo (CDB liquidez diária), longo prazo (renda fixa + bolsa). Misturar é receita pra arrependimento.' },
    { tema: 'meta',          pose: 'sentado',   texto: 'Quebre meta de 5 anos em 60 metas mensais. Acompanha cada uma. Sucessos pequenos somam até o grande.' },
    { tema: 'fluxo',         pose: 'andando',   texto: 'Cobrar e pagar no mesmo dia do mês simplifica o fluxo de caixa. Quem espalha vencimentos sofre mês inteiro com pequenos sustos.' },
    { tema: 'planilha',      pose: 'sentado',   texto: 'Exporte seu extrato a cada 3 meses. Anomalia visível é anomalia resolvida.' },
    { tema: 'orçamento',     pose: 'curioso',   texto: 'Existem 3 tipos de despesa: fixa (mesma sempre), variável (mês a mês muda), esporádica (anual, imprevista). Categorize separado.' },
    { tema: 'cálculo',       pose: 'sentado',   texto: '13º + férias + bônus = receita esporádica. Não inclua no orçamento mensal — use pra reserva, abatimento de dívida, ou aporte extra.' },
    { tema: 'investimento',  pose: 'sentado',   texto: 'Antes de "qual investimento?", pergunte "qual o prazo?". Para 1 ano: renda fixa. Para 10 anos: pode ter bolsa. Confundir prazo é o erro mais comum.' },
    { tema: 'desperdício',   pose: 'espantado', texto: 'Café diário a R$ 8 = R$ 240/mês = R$ 2.880/ano. Em 30 anos a 8%: R$ 340.000. Não é sobre cortar café — é sobre saber o custo real.' },
    { tema: 'reserva',       pose: 'sentado',   texto: 'Reserva fica em Tesouro Selic ou CDB com liquidez diária. Quem deixa em bolsa ou crypto não tem reserva — tem aposta.' },
    { tema: 'planejamento',  pose: 'curioso',   texto: 'Plano sem prazo é desejo. Prazo sem revisão trimestral é fé. Reveja: você está no ritmo certo pra meta?' },
    { tema: 'cartão',        pose: 'curioso',   texto: 'Use cartão como ferramenta de cashback e milhas — não como crédito. Quem usa só dentro do orçamento ganha 1-3% a mais por mês.' },
    { tema: 'meta',          pose: 'feliz',     texto: 'Toda meta atingida merece uma comemoração proporcional — máximo 10% do valor poupado. O resto vai pro próximo plano.' },
    { tema: 'controle',      pose: 'sentado',   texto: 'Quem mede semanalmente reage rápido a desvios. Mensalmente, é tarde — o estouro já aconteceu.' },
    { tema: 'previdência',   pose: 'sentado',   texto: 'Para se aposentar com R$ 5.000/mês de renda passiva, precisa de aprox. R$ 1.500.000 acumulados a 4% a.a. Calcule pra trás quanto aportar.' },
    { tema: 'patrimônio',    pose: 'curioso',   texto: 'Inclua na sua planilha de patrimônio: imóveis (valor de venda, não compra), veículos (depreciados), dívidas (saldo devedor). Foto realista é mais útil que otimista.' },
    { tema: 'simulação',     pose: 'sentado',   texto: 'Antes de troca de carro, simule 5 anos: gasolina + IPVA + manutenção + perda de valor. O carro "barato" pode sair mais caro.' },
    { tema: 'imposto',       pose: 'espantado', texto: 'Pessoa física com investimento em ações: ganho mensal até R$ 20k é isento. Acima, 15%. Planeje vendas pra usar essa isenção.' },
    { tema: 'orçamento',     pose: 'curioso',   texto: 'Inclua "imprevistos" no orçamento — 5 a 10% por mês. Sem essa folga, qualquer surpresa quebra o plano.' },
    { tema: 'planilha',      pose: 'sentado',   texto: 'A planilha mais útil é a mais usada. Complexa demais, você abandona. Simples demais, você não enxerga padrão. Equilíbrio.' },
    { tema: 'cálculo',       pose: 'feliz',     texto: 'R$ 500 mensais por 25 anos a 9% ao ano = R$ 568.000. Você botou R$ 150 mil. O resto (R$ 418 mil) é matemática.' },
    { tema: 'fluxo',         pose: 'andando',   texto: 'Quando o mês começar, lance todos os gastos fixos previstos. Aí você vê em tempo real quanto sobra pro variável.' },
    { tema: 'meta',          pose: 'sentado',   texto: 'Meta dividida ÷ meses = aporte mensal. Aporte mensal ÷ dias úteis = aporte diário. Pequenos números matam grandes metas.' },
    { tema: 'controle',      pose: 'sentado',   texto: 'Quem categoriza só "no fim do mês" perde detalhe. Categorize ao lançar — leva 5 segundos e dura pra sempre.' },
    { tema: 'reserva',       pose: 'sentado',   texto: 'Autônomos: reserva de 12 meses, não 6. Renda variável exige colchão maior.' },
    { tema: 'investimento',  pose: 'curioso',   texto: 'Para iniciantes: 70% renda fixa + 30% renda variável é proporção segura por uns 5 anos. Depois, ajusta com base no perfil real (não no questionário).' },
    { tema: 'planejamento',  pose: 'sentado',   texto: 'Plano financeiro deve caber em uma página. Não cabe? Está complicado demais — e plano complicado, ninguém segue.' },
    { tema: 'desperdício',   pose: 'curioso',   texto: 'Conta de luz subindo? Veja em qual mês. Pico no verão = ar-condicionado. Pico no inverno = chuveiro. Diagnóstico antes de cortar.' },
    { tema: 'orçamento',     pose: 'sentado',   texto: 'Família boa pra finanças = reunião mensal de 30 minutos pra revisar planilha. Sem cobrança, sem julgamento — só transparência.' },
    { tema: 'cálculo',       pose: 'feliz',     texto: 'Aporte aumentando 5% ao ano (acompanha inflação + crescimento) aumenta resultado final em 30%. Pequeno reajuste, grande efeito.' },

    // ── Lote +50 (2026-11) ─────────────────────────────────────────
    { tema: 'transporte',    pose: 'curioso',   texto: 'Some seus gastos com transporte. Se passou de 15% da renda, há otimização: rota, modal ou frota.' },
    { tema: 'método',        pose: 'feliz',     texto: 'Você não precisa ganhar mais. Precisa entender pra onde vai o que já ganha.' },
    { tema: 'aviso',         pose: 'sentado',   texto: '"Saldo bom" no fim do mês não significa orçamento saudável. Pode ser sorte estatística — meça 6 meses pra ter certeza.' },
    { tema: 'anual',         pose: 'curioso',   texto: 'Reserve uma planilha só pra despesas anuais: IPVA, IPTU, seguros, escola. Divida por 12 e inclua no mensal. Acabou o susto.' },
    { tema: 'método',        pose: 'feliz',     texto: 'Estrutura libera. O que parece controle rígido é, na verdade, autonomia conquistada com método.' },
    { tema: 'aporte',        pose: 'espantado', texto: 'Aporte irregular não constrói patrimônio — constrói extrato confuso. Frequência fixa, valor variável é OK; o oposto não.' },
    { tema: 'categoria',     pose: 'curioso',   texto: 'Categoria "Outros" acima de 10% é sinal de subdivisão pendente. Divida em pelo menos 3 subcategorias específicas.' },
    { tema: 'método',        pose: 'feliz',     texto: 'Quem mede, decide. Quem decide com base em dados, acerta mais. Você está construindo essa vantagem agora.' },
    { tema: 'renda-extra',   pose: 'sentado',   texto: 'Cuidado com "renda extra" virando "despesa extra". O 13º deveria ir 70% pra reserva ou amortização, não pra consumo.' },
    { tema: 'meta',          pose: 'sentado',   texto: 'Margem de segurança: aporte − meta mensal = sobra. Sobra positiva consistente? Suba a meta em 5%.' },
    { tema: 'método',        pose: 'feliz',     texto: 'Cada planilha atualizada é um pequeno acordo com o futuro. Você está honrando o seu eu de daqui a 10 anos.' },
    { tema: 'cartão',        pose: 'espantado', texto: 'Cartão de crédito com limite alto é tentação institucionalizada. Mantenha o limite em 1× sua renda mensal — não mais.' },
    { tema: 'cálculo',       pose: 'sentado',   texto: 'Antes de financiar um bem, calcule o CET (Custo Efetivo Total). 1,99% ao mês vira 26,82% ao ano — sem mistério, só matemática.' },
    { tema: 'simplicidade',  pose: 'feliz',     texto: 'O orçamento perfeito não existe. O útil sim. Comece com 5 categorias. Ajuste com o tempo.' },
    { tema: 'aviso',         pose: 'curioso',   texto: '"Saldo na conta" não é poupança — é fluxo. Se está parado lá há 30 dias, deveria estar rendendo.' },
    { tema: 'cálculo',       pose: 'sentado',   texto: 'Calcule sua "renda real": salário líquido − INSS − IR − vale-refeição (que vai pra alimentação). É menor do que você pensa, e é o que cabe no orçamento.' },
    { tema: 'método',        pose: 'feliz',     texto: 'Você já é um pequeno investidor. Aplicou em si, em casa, em educação. Agora é só formalizar o método.' },
    { tema: 'dívida',        pose: 'espantado', texto: 'Empréstimo "pré-aprovado" no app do banco é uma armadilha de conveniência. Pré-aprovado pra quem? Pra quem vai pagar juros.' },
    { tema: 'transição',     pose: 'curioso',   texto: 'Quando trocar de emprego, recalcule TODO o orçamento — não só a receita. Despesas mudam com o cargo (vestuário, transporte, alimentação).' },
    { tema: 'aporte',        pose: 'feliz',     texto: 'Cada aporte automatizado é uma decisão que você não precisa tomar de novo. Decidir uma vez é descansar mil.' },
    { tema: 'fraude',        pose: 'espantado', texto: 'Investimento com "rentabilidade garantida acima do CDI" prometida por estranho: é golpe ou fraude. Sem exceção.' },
    { tema: 'aporte',        pose: 'sentado',   texto: 'Aporte mínimo viável: 10% da renda. Abaixo disso, não constrói patrimônio significativo em 30 anos.' },
    { tema: 'método',        pose: 'feliz',     texto: 'Disciplina financeira não é restrição — é direção. Você não corta gastos; canaliza recursos.' },
    { tema: 'liquidez',      pose: 'espantado', texto: 'Conta-corrente sem rendimento é doação ao banco. CDB liquidez diária paga ~95% do CDI. Mude hoje.' },
    { tema: 'assinaturas',   pose: 'curioso',   texto: 'Faça uma "auditoria de assinaturas" trimestral. Streaming, app, academia. Cancele o que não usou em 60 dias.' },
    { tema: 'consistência',  pose: 'feliz',     texto: 'Patrimônio é construído centavo a centavo, decisão a decisão. Nada é desprezível.' },
    { tema: 'imóvel',        pose: 'espantado', texto: 'Comprar imóvel "como investimento" sem cálculo é amador. Cap rate ≥ 0,6% ao mês líquido pra fazer sentido frente a renda fixa.' },
    { tema: 'estrutura',     pose: 'sentado',   texto: 'Crie um "fundo de oportunidade" separado da reserva: 5% da renda. Quando aparecer oportunidade real, você tem munição.' },
    { tema: 'método',        pose: 'feliz',     texto: 'O que se mede, se gerencia. O que se gerencia, melhora. Você está no segundo estágio.' },
    { tema: 'aviso',         pose: 'espantado', texto: 'Refinanciar imóvel pra investir é equação de risco. Só faz sentido se o líquido pós-imposto SUPERAR a parcela do financiamento — raríssimo.' },
    { tema: 'consignado',    pose: 'sentado',   texto: 'Crédito consignado: máximo 20% da renda. Acima disso, asfixia. Calcule SEMPRE antes de assinar.' },
    { tema: 'confiança',     pose: 'feliz',     texto: 'Você é mais capaz que se julga. Métricas vão provar — basta começar a registrar.' },
    { tema: 'fraude',        pose: 'espantado', texto: 'Promessa de "renda passiva milionária em 12 meses" é fraude. Renda passiva real toma 10-20 anos pra ser significativa.' },
    { tema: 'cálculo',       pose: 'curioso',   texto: 'Aporte mensal × 12 × 30 ÷ 2 ≈ valor acumulado em 30 anos a 8% ao ano. Fórmula aproximada, útil pra estimativas rápidas.' },
    { tema: 'identidade',    pose: 'sentado',   texto: 'Cada categoria do orçamento é uma decisão que você está tomando sobre quem quer ser. Categorize bem.' },
    { tema: 'consumo',       pose: 'curioso',   texto: '"Comprar antes que aumente" geralmente vira "comprar e depois descobrir que não precisava". Espere 7 dias — quase tudo continua disponível.' },
    { tema: 'autônomo',      pose: 'sentado',   texto: 'Para autônomos: separe conta jurídica da pessoal. Diga "PJ paga PF" um salário fixo mensal. Resto fica como caixa da empresa.' },
    { tema: 'controle',      pose: 'feliz',     texto: 'Você está no controle. Cada lançamento que registra é uma escolha consciente sobre o futuro.' },
    { tema: 'cartão',        pose: 'espantado', texto: 'Cartão com taxa rotativo bate 400% ao ano. Pagar mínimo é entregar o controle pro banco. Saia do rotativo em até 30 dias.' },
    { tema: 'presentes',     pose: 'curioso',   texto: 'Reserve um envelope (mental ou real) pra "presentes do ano": aniversários, Natal, casamentos. R$ 100/mês × 12 = R$ 1.200 — geralmente suficiente.' },
    { tema: 'decisão',       pose: 'feliz',     texto: 'Não há decisão financeira perfeita. Há decisão informada — e essa, você já consegue tomar.' },
    { tema: 'consórcio',     pose: 'espantado', texto: 'Compra coletiva de imóvel (consórcio) tem prazo médio de contemplação de 30 meses. Calcule o custo do tempo antes de assinar.' },
    { tema: 'patrimônio',    pose: 'sentado',   texto: 'Patrimônio líquido cresce de 3 jeitos: aumentar ativos, reduzir passivos, ou ambos. Mire 1 dos 3 por mês.' },
    { tema: 'método',        pose: 'feliz',     texto: 'Estrutura primeiro, estética depois. Plano organizado dispensa heroísmo emocional.' },
    { tema: 'aviso',         pose: 'sentado',   texto: '"Quero juntar pra dar entrada" sem reserva primeiro: depois da entrada, qualquer susto te derruba. Reserva antes de meta.' },
    { tema: 'cenário',       pose: 'curioso',   texto: 'Antes de assinar contrato, calcule cenário ruim (perda de emprego, doença, separação). Suporta? Assine. Não suporta? Renegocie.' },
    { tema: 'projeção',      pose: 'feliz',     texto: 'Você não está só sobrevivendo — está projetando. A diferença entre os dois é a planilha.' },
    { tema: 'fraude',        pose: 'espantado', texto: '"Investimento que rende 50% ao mês" só existe em propaganda. Mercado real entrega 0,8% ao mês em renda fixa. Aceite o real.' },
    { tema: 'essencial',     pose: 'sentado',   texto: 'Despesa essencial: aquela que, se cortar, gera consequência grave em 30 dias (aluguel, comida, remédio). Tudo o mais é variável — e ajustável.' },
    { tema: 'autonomia',     pose: 'feliz',     texto: 'Métrica clara hoje, decisão certa amanhã. Você está construindo o esqueleto da sua autonomia.' },

    // ── Lote curto (2026-12) — 50 dicas de bolso, 1 frase, pro celular/app ──
    { tema: 'orçamento',    pose: 'curioso',   curta: true, texto: '50/30/20 é o ponto de partida. Ajuste pro seu caso.' },
    { tema: 'reserva',      pose: 'curioso',   curta: true, texto: 'Reserva = 6x o gasto essencial mensal. Sem isso, não arrisque.' },
    { tema: 'meta',         pose: 'sentado',   curta: true, texto: 'Meta precisa de valor, prazo e propósito. Falta um, é sonho.' },
    { tema: 'categoria',    pose: 'curioso',   curta: true, texto: '"Outros" acima de 10% pede subdivisão.' },
    { tema: 'controle',     pose: 'sentado',   curta: true, texto: 'Meça todo mês. Um mês só não revela padrão.' },
    { tema: 'fixos',        pose: 'espantado', curta: true, texto: 'Despesa fixa subindo é alerta — renegocie ou cancele.' },
    { tema: 'patrimônio',   pose: 'curioso',   curta: true, texto: 'Patrimônio = ativos menos passivos. Calcule todo trimestre.' },
    { tema: 'cartão',       pose: 'espantado', curta: true, texto: 'Cartão não é renda extra. É antecipação com juro.' },
    { tema: 'aporte',       pose: 'sentado',   curta: true, texto: 'Automatize o aporte no dia 5, antes de qualquer gasto.' },
    { tema: 'fluxo',        pose: 'curioso',   curta: true, texto: 'Saldo negativo? A maior categoria é onde começa a auditoria.' },
    { tema: 'taxa',         pose: 'curioso',   curta: true, texto: 'Taxa de poupança ideal: 20% da renda.' },
    { tema: 'inflação',     pose: 'espantado', curta: true, texto: 'Dinheiro parado perde valor. Inflação não tira férias.' },
    { tema: 'simulação',    pose: 'sentado',   curta: true, texto: 'Antes de parcelar, compare com o preço à vista.' },
    { tema: 'recorrência',  pose: 'espantado', curta: true, texto: 'Revise assinaturas uma vez por ano. Sempre sobra alguma esquecida.' },
    { tema: 'liquidez',     pose: 'curioso',   curta: true, texto: 'Emergência líquida. Curto prazo seguro. Longo prazo pode arriscar.' },
    { tema: 'fluxo',        pose: 'andando',   curta: true, texto: 'Vencimentos no mesmo dia simplificam o mês inteiro.' },
    { tema: 'planilha',     pose: 'sentado',   curta: true, texto: 'A planilha mais útil é a que você realmente abre.' },
    { tema: 'orçamento',    pose: 'curioso',   curta: true, texto: 'Separe fixo, variável e esporádico. Cada um pede estratégia própria.' },
    { tema: 'investimento', pose: 'sentado',   curta: true, texto: 'Primeiro pergunte o prazo. Depois, o investimento.' },
    { tema: 'desperdício',  pose: 'espantado', curta: true, texto: 'Pequeno gasto diário, somado, vira grande número no ano.' },
    { tema: 'reserva',      pose: 'sentado',   curta: true, texto: 'Reserva fica em renda fixa líquida. Bolsa não é reserva.' },
    { tema: 'planejamento', pose: 'curioso',   curta: true, texto: 'Prazo sem revisão trimestral é só esperança.' },
    { tema: 'cartão',       pose: 'curioso',   curta: true, texto: 'Use o cartão só dentro do que já é seu.' },
    { tema: 'controle',     pose: 'sentado',   curta: true, texto: 'Quem mede semanal corrige rápido. Quem mede mensal, corrige tarde.' },
    { tema: 'patrimônio',   pose: 'curioso',   curta: true, texto: 'Conte dívidas no patrimônio. Foto realista ajuda mais que otimista.' },
    { tema: 'imposto',      pose: 'sentado',   curta: true, texto: 'Planeje o resgate pelo tempo certo e pague menos imposto.' },
    { tema: 'orçamento',    pose: 'curioso',   curta: true, texto: 'Inclua 5-10% de imprevisto no orçamento. Toda surpresa cabe ali.' },
    { tema: 'cálculo',      pose: 'feliz',     curta: true, texto: 'Pequeno aporte mensal, 30 anos — a maioria do resultado vem do tempo.' },
    { tema: 'meta',         pose: 'sentado',   curta: true, texto: 'Divida a meta em parcelas mensais. Fica hábito, não corrida.' },
    { tema: 'controle',     pose: 'sentado',   curta: true, texto: 'Categorize ao lançar. Leva 5 segundos, poupa uma análise inteira.' },
    { tema: 'previdência',  pose: 'sentado',   curta: true, texto: 'INSS cobre só parte. Quem ganha mais precisa de plano próprio.' },
    { tema: 'método',       pose: 'feliz',     curta: true, texto: 'Estrutura primeiro. Resultado depois.' },
    { tema: 'aviso',        pose: 'sentado',   curta: true, texto: 'Saldo bom num mês não é prova de orçamento saudável.' },
    { tema: 'anual',        pose: 'curioso',   curta: true, texto: 'Divida IPVA e seguro por 12. Acabou o susto anual.' },
    { tema: 'aporte',       pose: 'espantado', curta: true, texto: 'Aporte irregular constrói confusão, não patrimônio.' },
    { tema: 'categoria',    pose: 'curioso',   curta: true, texto: 'Divida "Outros" em pelo menos três categorias específicas.' },
    { tema: 'cartão',       pose: 'espantado', curta: true, texto: 'Limite do cartão: no máximo 1x sua renda mensal.' },
    { tema: 'cálculo',      pose: 'sentado',   curta: true, texto: 'Calcule o CET antes de qualquer financiamento.' },
    { tema: 'simplicidade', pose: 'feliz',     curta: true, texto: 'Comece com 5 categorias. Ajuste com o tempo.' },
    { tema: 'aviso',        pose: 'curioso',   curta: true, texto: 'Saldo parado na conta deveria estar rendendo.' },
    { tema: 'dívida',       pose: 'espantado', curta: true, texto: 'Pré-aprovado no app é armadilha de conveniência, não presente.' },
    { tema: 'aporte',       pose: 'feliz',     curta: true, texto: 'Aporte automático é uma decisão que você não repete todo mês.' },
    { tema: 'fraude',       pose: 'espantado', curta: true, texto: '"Rentabilidade garantida acima do CDI" por estranho é sempre golpe.' },
    { tema: 'aporte',       pose: 'sentado',   curta: true, texto: 'Aporte mínimo: 10% da renda. Menos que isso, o tempo não ajuda.' },
    { tema: 'liquidez',     pose: 'espantado', curta: true, texto: 'Conta-corrente sem rendimento é doação ao banco.' },
    { tema: 'assinaturas',  pose: 'curioso',   curta: true, texto: 'Cancele o que não usou em 60 dias.' },
    { tema: 'imóvel',       pose: 'espantado', curta: true, texto: 'Imóvel "de investimento" sem cálculo de cap rate é aposta.' },
    { tema: 'consignado',   pose: 'sentado',   curta: true, texto: 'Consignado: no máximo 20% da renda. Nunca mais.' },
    { tema: 'cartão',       pose: 'espantado', curta: true, texto: 'Rotativo do cartão passa de 400% ao ano. Saia em 30 dias.' },
    { tema: 'essencial',    pose: 'sentado',   curta: true, texto: 'Essencial é o que, cortado, vira problema em 30 dias. O resto é ajustável.' },
  ],

  // ─── Mago Gato — ~50 dicas: magia dos juros, multiplicação, leveza ───
  gato: [
    { tema: 'juros-compostos', pose: 'feliz',     texto: 'Regra dos 72: divida 72 pela taxa anual. A 6%, seu dinheiro dobra em 12 anos. A 12%, em 6. Feitiço antigo, sempre funciona.' },
    { tema: 'aporte',          pose: 'feliz',     texto: 'R$ 100/mês × 30 anos × 8% ao ano = R$ 149.035. Você botou R$ 36 mil. O resto — R$ 113 mil — é pura mágica dos juros.' },
    { tema: 'dividendos',      pose: 'curioso',   texto: 'Recebeu dividendo? Reinveste. Vira dividendo do mês que vem. É como acender uma vela com outra — só que a primeira nunca apaga.' },
    { tema: 'pequeno-grande',  pose: 'feliz',     texto: 'R$ 5 por dia parecem nada. Em 30 anos a 8% ao ano: R$ 224 mil. Os pequenos viram montanha — basta esperar o feitiço fazer efeito.' },
    { tema: 'paciência',       pose: 'sentado',   texto: 'O segredo dos magos antigos não era a varinha — era esperar a poção cozinhar. Juros compostos amam tédio.' },
    { tema: 'inflação',        pose: 'espantado', texto: 'A inflação é o feitiço *do mal* — corrói dinheiro parado. Poupança a 6%, inflação a 5%? Você ganha 1% — não os 6% que pensava.' },
    { tema: 'aporte',          pose: 'feliz',     texto: 'Aportar pequeno e sempre vale mais que aportar muito e raramente. O ritmo é o segredo — não o volume.' },
    { tema: 'tempo',           pose: 'feliz',     texto: 'Pchsst! O dinheiro investido aos 20 anos vale 4x mais que o investido aos 40. Mesmo valor, prazo diferente — *Voilà!*' },
    { tema: 'juros-compostos', pose: 'curioso',   texto: 'Juros compostos = juros sobre juros. Ano 1: rende R$ 80. Ano 2: rende R$ 86 (sobre R$ 1.086). Ano 30: rende R$ 743. A neve vira avalanche.' },
    { tema: 'cesta',           pose: 'curioso',   texto: 'Diversificação é nunca colocar todos os ovos na mesma cesta encantada. Várias cestas, vários feitiços diferentes — risco menor, magia igual.' },
    { tema: 'dividendos',      pose: 'feliz',     texto: 'Dividendos são feitiços que se renovam todo trimestre. Você recebe sem trabalhar — o dinheiro trabalha pra você.' },
    { tema: 'inflação',        pose: 'curioso',   texto: 'O contrafeitiço da inflação? Render acima dela. Renda fixa pós-fixada IPCA+ é a versão mais segura desse feitiço.' },
    { tema: 'magia',           pose: 'feliz',     texto: 'Abracadinheiro! Quem aporta R$ 1 hoje, R$ 1 amanhã, R$ 1 depois — em 40 anos vai ter assistido R$ 14.000 virarem R$ 350.000. Magia real.' },
    { tema: 'consistência',    pose: 'andando',   texto: 'O melhor feitiço é o mais chato: aporte mensal automático. Pchsst, vai funcionar enquanto você dorme.' },
    { tema: 'fundos',          pose: 'curioso',   texto: 'Fundo de índice (ETF) = ouro líquido. Compra "a economia inteira" num só feitiço. Taxa baixa, diversificação automática.' },
    { tema: 'tempo',           pose: 'sentado',   texto: 'Ano 1, você não vê nada. Ano 5, vê crescimento. Ano 10, vê magia. Ano 20, é absurdo. Paciência é o ingrediente mais caro.' },
    { tema: 'erro',            pose: 'triste',    texto: 'Vendi cedo e perdi a melhor parte da magia. Hoje conto pra vocês não repetirem. Mexer na poção atrapalha o feitiço.' },
    { tema: 'comparação',      pose: 'espantado', texto: 'Mesmo aporte, taxa de 6% × 12% = resultado 4x maior em 30 anos. A taxa importa MAIS que o valor — feitiço fica mais forte.' },
    { tema: 'tributação',      pose: 'curioso',   texto: 'Imposto regressivo: 22.5% até 6 meses, 15% acima de 2 anos. Cada ano a mais, menos imposto — o tempo é seu aliado pra esse feitiço também.' },
    { tema: 'magia-pequena',   pose: 'feliz',     texto: 'O cliente que perguntou se R$ 50/mês "vale a pena" hoje tem R$ 80 mil só desse aporte. Cada moeda conta — abracadinheiro!' },
    { tema: 'caixa-magia',     pose: 'feliz',     texto: 'O cofre dos magos: previdência privada PGBL com 12% de IR deferido + investimento longo prazo = combo poderoso pra quem declara IR completo.' },
    { tema: 'paciência',       pose: 'sentado',   texto: 'O dia em que o juros compostos começam a render mais do que seu aporte mensal é o dia em que a mágica fica visível. Esse momento existe pra todos.' },
    { tema: 'aporte',          pose: 'feliz',     texto: 'Aporte extra de fim de ano (13º): coloque 50% pra investir. Faz uma diferença mágica no fim da década.' },
    { tema: 'cesta',           pose: 'feliz',     texto: '3 cestas é o mínimo: renda fixa (segura), ações (crescimento), imóveis ou FIIs (renda passiva). Magias diferentes, riscos diferentes.' },
    { tema: 'tempo',           pose: 'andando',   texto: 'Começou tarde? Comece HOJE. Cada ano a menos é um feitiço a menos. Quem espera "o momento certo" não tem feitiço — só desculpa.' },
    { tema: 'volatilidade',    pose: 'curioso',   texto: 'Bolsa caiu 20%? Pra quem investe há 20 anos, é um soluço. Pra quem investe há 6 meses, é desespero. O prazo decide a sensação.' },
    { tema: 'magia-real',      pose: 'feliz',     texto: 'A regra dos 72 não é magia — é matemática. Mas funciona MAGICAMENTE bem. Divida 72 pela taxa anual e veja em quanto tempo dobra. Sempre confere.' },
    { tema: 'inflação',        pose: 'espantado', texto: 'Inflação de 6% em 10 anos: R$ 1.000 vira R$ 558. O feitiço silencioso que corrói até dinheiro guardado em colchão.' },
    { tema: 'rendimento',      pose: 'curioso',   texto: 'Renda passiva é o feitiço final: você faz nada, dinheiro trabalha. Mas pra chegar lá, leva tempo. Plante hoje a árvore que dará sombra amanhã.' },
    { tema: 'dividendos',      pose: 'feliz',     texto: 'FIIs (Fundos Imobiliários) pagam mensalmente. R$ 50 mil em FIIs ≈ R$ 350-400/mês de renda passiva isenta. Magia real do cofre dos magos.' },
    { tema: 'aporte',          pose: 'andando',   texto: 'Aumentou de salário? Aumente o aporte na MESMA proporção. Senão, é só inflação no estilo de vida.' },
    { tema: 'simplicidade',    pose: 'curioso',   texto: 'Quanto MENOR sua taxa de administração, MAIOR seu retorno. 1% a.a. de taxa em 30 anos engole 25% do patrimônio final. Feitiço caro.' },
    { tema: 'tempo',           pose: 'sentado',   texto: 'Magos sábios olham pro horizonte de 30 anos, não 30 dias. Quem reage diariamente perde a paciência — e o feitiço.' },
    { tema: 'pequeno-grande',  pose: 'feliz',     texto: 'Trocar 1 jantar caro/mês por jantar em casa: R$ 200 economizados. Investidos a 8% por 30 anos: R$ 280 mil. Pequeno feitiço, grande resultado.' },
    { tema: 'tributação',      pose: 'curioso',   texto: 'LCI, LCA, debêntures de infraestrutura: isentas de IR para pessoa física. Mesmo retorno bruto = mais retorno líquido. Feitiço fiscal.' },
    { tema: 'reinvestir',      pose: 'feliz',     texto: 'Reinvestir dividendos automaticamente em 30 anos pode dobrar o patrimônio final. O feitiço da composição funciona melhor sem interrupção.' },
    { tema: 'magia-tempo',     pose: 'sentado',   texto: 'Pchsst — o segredo: 80% do retorno acumulado vem nos últimos 30% do tempo. Nos primeiros anos, parece que nada acontece. Paciência!' },
    { tema: 'erro',            pose: 'espantado', texto: 'Investidor médio rende 4% menos que o mercado por mexer demais. Comprar e MANTER é o feitiço mais difícil — e o mais lucrativo.' },
    { tema: 'objetivo',        pose: 'feliz',     texto: 'Independência financeira = quando renda passiva ≥ despesas mensais. Conta: despesas × 300 ≈ patrimônio necessário a 4%. Magia matemática.' },
    { tema: 'consumismo',      pose: 'curioso',   texto: 'A mágica do consumo dá um soluço breve de felicidade. A do investimento, uma calma duradoura. Cada um escolhe o feitiço.' },
    { tema: 'dividendos',      pose: 'feliz',     texto: 'Sabe o que é melhor que receber R$ 1000 hoje? Receber R$ 100 todo mês, pra sempre. Renda passiva > capital — é o feitiço final.' },
    { tema: 'tempo',           pose: 'andando',   texto: 'A magia funciona em qualquer idade — só rende mais quanto mais cedo começa. Não desanime se começou tarde. Comece.' },
    { tema: 'comparação',      pose: 'curioso',   texto: 'Bolsa rendeu 12% ano passado, CDI rendeu 13%. Risco maior, retorno menor? Foi um ano. Olhe 20 anos: bolsa ganha. Quem julga pelo mês erra.' },
    { tema: 'meta',            pose: 'feliz',     texto: 'Definir meta de aposentadoria assusta. Defina meta de "renda passiva de R$ 1.000/mês" primeiro. Aí dobra. Aí 4x. Cada degrau celebra-se.' },
    { tema: 'caixa',           pose: 'sentado',   texto: 'Dinheiro parado na poupança rende pior que tesouro Selic. Diferença anual: 1-2%. Em 30 anos: pode dobrar o resultado.' },
    { tema: 'compras',         pose: 'curioso',   texto: 'Antes de comprar parcelado, calcule: o valor que ia pra parcela, investido a 1%/mês, em 5 anos quanto vira? Frequente, é mais que o item.' },
    { tema: 'paciência',       pose: 'sentado',   texto: 'Quem aporta toda hora e nunca olha o saldo ganha mais que quem aporta e fica conferindo. Conferir gera ansiedade — ansiedade gera erro.' },
    { tema: 'mágica',          pose: 'feliz',     texto: 'A magia mais bonita: ver alguém que começou com R$ 50/mês, depois de 25 anos, ter R$ 250 mil. Foi sempre o mesmo R$ 50 — o tempo fez o resto.' },
    { tema: 'lição',           pose: 'feliz',     texto: 'Feitiço mais simples: ganhe mais OU gaste menos. Depois invista a diferença. O resto é detalhe.' },
    { tema: 'magia-dia',       pose: 'andando',   texto: 'Pchsst! Hoje é o dia mais cedo que você pode começar. Cada dia que passa é um dia a menos de mágica. Bóia!' },

    // ── Lote curto (2026-12) — 50 dicas de bolso, 1 frase, pro celular/app ──
    { tema: 'juros-compostos', pose: 'feliz',     curta: true, texto: 'Regra dos 72: divida por sua taxa e saiba quando dobra.' },
    { tema: 'aporte',          pose: 'feliz',     curta: true, texto: 'Pouco todo mês vence muito de vez em quando.' },
    { tema: 'dividendos',      pose: 'curioso',   curta: true, texto: 'Dividendo reinvestido vira feitiço que nunca apaga.' },
    { tema: 'pequeno-grande',  pose: 'feliz',     curta: true, texto: 'R$ 5 por dia parecem nada. Em 30 anos, viram fortuna.' },
    { tema: 'paciência',       pose: 'sentado',   curta: true, texto: 'Juros compostos amam tédio. Deixe a poção cozinhar.' },
    { tema: 'inflação',        pose: 'espantado', curta: true, texto: 'Inflação é o feitiço do mal — corrói o que fica parado.' },
    { tema: 'tempo',           pose: 'feliz',     curta: true, texto: 'Investir aos 20 rende muito mais que aos 40. Mesmo valor, prazo diferente.' },
    { tema: 'cesta',           pose: 'curioso',   curta: true, texto: 'Nunca todos os ovos na mesma cesta encantada.' },
    { tema: 'dividendos',      pose: 'feliz',     curta: true, texto: 'Dividendo é feitiço que se renova sozinho.' },
    { tema: 'magia',           pose: 'feliz',     curta: true, texto: 'R$ 1 por dia, por 40 anos, vira muito mais que parece.' },
    { tema: 'consistência',    pose: 'andando',   curta: true, texto: 'O feitiço mais chato é o que funciona: aporte automático.' },
    { tema: 'fundos',          pose: 'curioso',   curta: true, texto: 'ETF compra a economia inteira num só feitiço.' },
    { tema: 'tempo',           pose: 'sentado',   curta: true, texto: 'Os primeiros anos parecem nada. Depois, vira magia visível.' },
    { tema: 'erro',            pose: 'triste',    curta: true, texto: 'Vender cedo corta a melhor parte do feitiço.' },
    { tema: 'comparação',      pose: 'espantado', curta: true, texto: 'Pequena diferença de taxa vira grande diferença em 30 anos.' },
    { tema: 'tributação',      pose: 'curioso',   curta: true, texto: 'Quanto mais tempo você espera, menos imposto você paga.' },
    { tema: 'magia-pequena',   pose: 'feliz',     curta: true, texto: 'Cada moeda pequena conta. Abracadinheiro!' },
    { tema: 'paciência',       pose: 'sentado',   curta: true, texto: 'O dia que os juros rendem mais que você aporta é mágico.' },
    { tema: 'aporte',          pose: 'feliz',     curta: true, texto: 'Metade do 13º pro investimento já faz diferença no fim.' },
    { tema: 'cesta',           pose: 'feliz',     curta: true, texto: 'Três cestas básicas: renda fixa, ações, imóveis.' },
    { tema: 'tempo',           pose: 'andando',   curta: true, texto: 'Começou tarde? Comece hoje. Esperar é o único feitiço perdido.' },
    { tema: 'volatilidade',    pose: 'curioso',   curta: true, texto: 'Queda de 20% é soluço pra quem já está há 20 anos.' },
    { tema: 'magia-real',      pose: 'feliz',     curta: true, texto: 'Regra dos 72 não é mágica — mas funciona como se fosse.' },
    { tema: 'inflação',        pose: 'espantado', curta: true, texto: 'Dinheiro no colchão também encolhe — só não vemos.' },
    { tema: 'rendimento',      pose: 'curioso',   curta: true, texto: 'Renda passiva é o feitiço final: você descansa, o dinheiro trabalha.' },
    { tema: 'dividendos',      pose: 'feliz',     curta: true, texto: 'FIIs pagam todo mês. Pequena chuva de renda passiva.' },
    { tema: 'aporte',          pose: 'andando',   curta: true, texto: 'Salário subiu? Aumente o aporte na mesma proporção.' },
    { tema: 'simplicidade',    pose: 'curioso',   curta: true, texto: 'Taxa menor, retorno maior. Sempre confira a taxa de administração.' },
    { tema: 'tempo',           pose: 'sentado',   curta: true, texto: 'Magos sábios olham 30 anos, não 30 dias.' },
    { tema: 'pequeno-grande',  pose: 'feliz',     curta: true, texto: 'Um jantar a menos por mês pode virar muito em 30 anos.' },
    { tema: 'tributação',      pose: 'curioso',   curta: true, texto: 'LCI e LCA são isentas de IR — feitiço fiscal de verdade.' },
    { tema: 'reinvestir',      pose: 'feliz',     curta: true, texto: 'Reinvestir dividendo sem parar pode dobrar o resultado final.' },
    { tema: 'erro',            pose: 'espantado', curta: true, texto: 'Comprar e manter rende mais que comprar e vender toda hora.' },
    { tema: 'objetivo',        pose: 'feliz',     curta: true, texto: 'Quando a renda passiva cobre a despesa, a liberdade chegou.' },
    { tema: 'consumismo',      pose: 'curioso',   curta: true, texto: 'Consumo dá alegria rápida. Investimento dá calma duradoura.' },
    { tema: 'dividendos',      pose: 'feliz',     curta: true, texto: 'Receber todo mês vale mais que receber tudo de uma vez.' },
    { tema: 'tempo',           pose: 'andando',   curta: true, texto: 'A magia funciona em qualquer idade — só rende mais cedo.' },
    { tema: 'comparação',      pose: 'curioso',   curta: true, texto: 'Um ano ruim não apaga vinte anos bons.' },
    { tema: 'meta',            pose: 'feliz',     curta: true, texto: 'Comece pela meta pequena. Depois dobre. Cada degrau conta.' },
    { tema: 'caixa',           pose: 'sentado',   curta: true, texto: 'Tesouro Selic rende mais que poupança — e com risco parecido.' },
    { tema: 'compras',         pose: 'curioso',   curta: true, texto: 'Antes de parcelar, pense no que esse valor investido viraria.' },
    { tema: 'paciência',       pose: 'sentado',   curta: true, texto: 'Conferir o saldo toda hora só aumenta a ansiedade.' },
    { tema: 'mágica',          pose: 'feliz',     curta: true, texto: 'R$ 50 por mês, 25 anos depois, é mais do que parece.' },
    { tema: 'lição',           pose: 'feliz',     curta: true, texto: 'Ganhe mais ou gaste menos. Depois, invista a diferença.' },
    { tema: 'magia-dia',       pose: 'andando',   curta: true, texto: 'Hoje é o dia mais cedo que você ainda pode começar.' },
    { tema: 'juros-compostos', pose: 'curioso',   curta: true, texto: 'Ano 1 rende pouco. Ano 30 rende muito. A neve vira avalanche.' },
    { tema: 'risco',           pose: 'curioso',   curta: true, texto: 'Diversificar não é medo — é matemática a seu favor.' },
    { tema: 'tempo',           pose: 'sentado',   curta: true, texto: 'Oitenta por cento do retorno vem nos últimos anos de espera.' },
    { tema: 'aporte',          pose: 'feliz',     curta: true, texto: 'Automatizar o aporte é o feitiço que funciona enquanto você dorme.' },
    { tema: 'cripto',          pose: 'curioso',   curta: true, texto: 'Mesmo a magia mais empolgante merece limite na carteira.' },
  ],

  // ─── Raposa — ~50 dicas: estratégia, mercado, risco, vieses ───
  raposa: [
    { tema: 'custo-oportunidade', pose: 'sentado',   texto: 'Cada real parado é um real que poderia render. Estratégia começa quando você enxerga o que o dinheiro fez E o que deixou de fazer.' },
    { tema: 'fomo',              pose: 'curioso',   texto: 'Quando todo mundo está comprando, é tarde. Quando todo mundo está vendendo, é cedo. A manada raramente pisa no melhor preço.' },
    { tema: 'diversificação',    pose: 'sentado',   texto: 'Concentrar é apostar. Diversificar não é covardia — é matemática. Reduz o risco específico sem reduzir o retorno esperado.' },
    { tema: 'risco',             pose: 'espantado', texto: 'Risco não é volatilidade. Risco é perder permanentemente o que você não pode repor. Confunda os dois e você vai vender no fundo da crise.' },
    { tema: 'viés',              pose: 'curioso',   texto: 'Aversão à perda é assimétrica: a dor de perder R$ 100 é maior que a alegria de ganhar R$ 100. Saber disso é meio caminho pra decidir melhor.' },
    { tema: 'decisão',           pose: 'sentado',   texto: 'Não decidir é decidir. Deixar tudo na poupança é uma escolha — uma escolha *cara*, em país com inflação acima do rendimento.' },
    { tema: 'cenário',           pose: 'curioso',   texto: 'Antes de mudar a carteira, mudaram os fundamentos? Se a resposta é não, está reagindo a manchete, não a fato.' },
    { tema: 'tempo',             pose: 'sentado',   texto: 'Horizonte de investimento curto + ativo de longo prazo = receita pra arrependimento. Combine prazos antes de combinar retornos.' },
    { tema: 'manada',            pose: 'curioso',   texto: 'O melhor momento pra comprar é quando há sangue nas ruas. Frase chocante — mas estatisticamente, os melhores anos de retorno vieram depois de crises.' },
    { tema: 'âncora',            pose: 'curioso',   texto: 'Ancoragem: você acha que ação caiu porque chegou em "R$ 20 que custava R$ 30". Mas o valor justo dela talvez seja R$ 15. Preço passado não é referência.' },
    { tema: 'risco-real',        pose: 'sentado',   texto: 'O risco mais subestimado é o de NÃO ter risco nenhum. Rendimento abaixo da inflação não é "seguro" — é perda garantida.' },
    { tema: 'oportunidade',      pose: 'feliz',     texto: 'Em crises, ativos bons descem com os ruins. Quem tem reserva entra na hora certa. Reserva = liberdade estratégica.' },
    { tema: 'liquidez',          pose: 'curioso',   texto: 'Liquidez é a habilidade de transformar ativo em dinheiro rapidamente sem perda. Imóvel: baixa. CDB liquidez diária: alta. Misture na proporção do seu plano.' },
    { tema: 'fundamentos',       pose: 'sentado',   texto: 'Empresa boa em país ruim ainda pode ser boa. Empresa ruim em país bom continua ruim. Fundamento empresarial > narrativa macro.' },
    { tema: 'tempo-mercado',     pose: 'curioso',   texto: 'Tempo NO mercado vence tempo PARA o mercado. Quem fica de fora esperando "o momento certo" perde os 10 melhores dias — e esses fazem 80% do retorno.' },
    { tema: 'narrativa',         pose: 'espantado', texto: 'Manchete chamativa = movimento já aconteceu. "A IA vai mudar tudo!" quando a notícia explode, a oportunidade já passou pra quem chegou antes.' },
    { tema: 'expectativa',       pose: 'sentado',   texto: 'Mercado precifica EXPECTATIVA, não fato. Empresa anunciou lucro recorde, ação caiu? Porque o mercado esperava lucro AINDA maior.' },
    { tema: 'concentração',      pose: 'espantado', texto: 'Concentrar mais de 20% da carteira em um único ativo é assumir risco específico extremo. Mesmo Apple ou Petrobras: nunca passe disso.' },
    { tema: 'ciclo',             pose: 'curioso',   texto: 'Mercado tem ciclos: euforia → ganância → medo → desespero → esperança → otimismo → euforia (de novo). Quem reconhece onde está, age contra a multidão.' },
    { tema: 'taxa-juros',        pose: 'curioso',   texto: 'Taxa de juros alta = renda fixa atrativa. Taxa baixa = bolsa atrativa. Inverteu? Realoque. Reagir tarde demais é tão ruim quanto não reagir.' },
    { tema: 'consenso',          pose: 'sentado',   texto: 'O consenso de mercado tem 30% de chance de estar certo no curto prazo, 70% no longo. Quem aposta contra o consenso precisa ter razão MUITO boa.' },
    { tema: 'volatilidade',      pose: 'sentado',   texto: 'Volatilidade é normal. Quem não suporta queda de 30% no curto prazo não deveria estar em bolsa. Conheça seus limites ANTES de descobrir na crise.' },
    { tema: 'previsão',          pose: 'curioso',   texto: '"O mercado vai cair em 2025!" — alguém previu certo entre milhares que previram errado. Estatística, não talento. Não pague por previsões.' },
    { tema: 'cusps',             pose: 'sentado',   texto: 'Comprar na alta e vender na baixa: o erro mais comum. Causa: emoção. Antídoto: regras escritas antes da decisão.' },
    { tema: 'cenário',           pose: 'curioso',   texto: 'Em qualquer decisão financeira: pergunte "e se eu estiver errado?". Se a resposta for catastrófica, não faça. Sobrevivência > otimização.' },
    { tema: 'imposto',           pose: 'curioso',   texto: 'Imposto é parte do retorno real. Estratégia tributária burra cancela rendimento bom. Avalie SEMPRE o líquido após impostos.' },
    { tema: 'foco',              pose: 'sentado',   texto: 'Não há "melhor investimento" — há melhor pra você, neste prazo, com seu perfil. Cuidado com listas de "as 10 melhores ações" — não te conhecem.' },
    { tema: 'medo',              pose: 'espantado', texto: 'Medo no mercado vem em ondas. A pior delas: 2008, queda de 50% global. Quem manteve recuperou em 4 anos. Quem vendeu, perdeu duas vezes.' },
    { tema: 'narrativa',         pose: 'sentado',   texto: 'Cuidado com "vai a 1 milhão!" — narrativa sem fundamento é especulação travestida de previsão. Pesquise os números, não os memes.' },
    { tema: 'expectativa',       pose: 'curioso',   texto: 'Retorno passado não garante futuro — frase chata, regra obrigatória. Fundo que rendeu 30% no ano passado não vai render 30% este ano.' },
    { tema: 'mercado',           pose: 'sentado',   texto: 'Mercado é leitura, não palpite. Quem age sem entender o que comprou, vende no susto. Conheça o ativo antes do preço.' },
    { tema: 'rebalanceamento',   pose: 'curioso',   texto: 'Rebalanceamento anual = vender o que subiu, comprar o que caiu. Soa contra-intuitivo? É exatamente isso que funciona estatisticamente.' },
    { tema: 'taxa',              pose: 'espantado', texto: 'Taxa de admin 2% em fundo "ativo": em 30 anos engole metade do retorno. Fundo passivo (ETF) com 0.3% rende o dobro líquido. Compare antes de assinar.' },
    { tema: 'autoengano',        pose: 'curioso',   texto: 'Investidor médio se lembra mais dos ganhos que das perdas. Por isso a memória diz que ele ganha. Os extratos contam outra história.' },
    { tema: 'crise',             pose: 'sentado',   texto: 'Crise é teste de carteira: ativos bons sobrevivem, ruins quebram. Você descobre qual era qual SÓ depois da crise. Diversifique pra resistir ao desconhecido.' },
    { tema: 'tempo',             pose: 'sentado',   texto: 'Quanto mais longo o prazo, mais a renda variável vence a renda fixa. 1 ano: incerto. 10 anos: provável. 30 anos: histórico esmagador.' },
    { tema: 'liquidez',          pose: 'curioso',   texto: 'Quem precisa do dinheiro em 12 meses, não bota em bolsa. Não é falta de coragem — é prazo errado pra ativo errado.' },
    { tema: 'consenso',          pose: 'curioso',   texto: 'Quando todo analista diz "compre", já está caro. Quando dizem "venda", pode estar barato. Não vire contrarian por padrão — pense.' },
    { tema: 'estratégia',        pose: 'sentado',   texto: 'Estratégia não é só sobre maximizar retorno. É sobre não ser forçado a vender em mau momento. Sobrevivência é prioridade.' },
    { tema: 'previdência',       pose: 'sentado',   texto: 'Previdência privada não é unanimidade — TAC alta, IR diferido. Calcule. Em alguns casos, ETF + planejamento sucessório separado rende mais.' },
    { tema: 'fomo',              pose: 'espantado', texto: 'Investimento "que tá bombando"? Já não é oportunidade — é etapa final da euforia. Quem entra agora geralmente é o último a vender.' },
    { tema: 'risco-retorno',     pose: 'sentado',   texto: 'Retorno alto exige risco alto. Anúncio prometendo "ganho garantido de X%" é fraude ou ignorância. Mercado não dá almoço grátis.' },
    { tema: 'cenário',           pose: 'curioso',   texto: 'Cenário macro muda lentamente. Quem ajusta carteira mensalmente está reagindo a ruído. Trimestral ou semestral é suficiente.' },
    { tema: 'cripto',            pose: 'curioso',   texto: 'Criptoativos podem caber na carteira — máximo 5%. Acima disso, deixa de ser estratégia, vira aposta. Conheça os limites antes de entrar.' },
    { tema: 'inflação',          pose: 'sentado',   texto: 'Inflação corrói a renda fixa pré-fixada. IPCA+ protege. Em cenário inflacionário, parte da renda fixa precisa ser indexada — ou você perde poder de compra.' },
    { tema: 'global',            pose: 'curioso',   texto: 'Diversificação geográfica reduz risco de país. Investir 20-30% no exterior protege contra crises locais. Brasil ≠ mundo.' },
    { tema: 'taxa-real',         pose: 'sentado',   texto: 'Taxa real = taxa nominal − inflação. Selic 12%, inflação 5%: real 7%. Quando real é negativa, dinheiro parado perde poder de compra.' },
    { tema: 'momento',           pose: 'curioso',   texto: '"Não é momento de investir" disse alguém, todo ano, nos últimos 50 anos. Quem nunca achou momento, nunca investiu. Comece quando puder.' },
    { tema: 'manada',            pose: 'sentado',   texto: 'Quando táxi dá dica de bolsa, a euforia está perto do pico. Quando ninguém quer ouvir falar de investimento, está perto do fundo.' },
    { tema: 'estratégia',        pose: 'feliz',     texto: 'A melhor estratégia é a que você consegue executar com calma por 20 anos. Sofisticada demais, você abandona. Simples e consistente vence.' },

    // ── Lote curto (2026-12) — 50 dicas de bolso, 1 frase, pro celular/app ──
    { tema: 'custo-oportunidade', pose: 'sentado',   curta: true, texto: 'Dinheiro parado é dinheiro que deixou de render.' },
    { tema: 'fomo',               pose: 'curioso',   curta: true, texto: 'Quando todo mundo compra, o melhor preço já passou.' },
    { tema: 'diversificação',     pose: 'sentado',   curta: true, texto: 'Diversificar não é medo. É matemática.' },
    { tema: 'risco',              pose: 'espantado', curta: true, texto: 'Risco é perder o que você não pode repor — não é volatilidade.' },
    { tema: 'viés',               pose: 'curioso',   curta: true, texto: 'A dor de perder pesa mais que a alegria de ganhar. Saiba disso antes de decidir.' },
    { tema: 'decisão',            pose: 'sentado',   curta: true, texto: 'Não decidir também é decidir — e geralmente custa caro.' },
    { tema: 'cenário',            pose: 'curioso',   curta: true, texto: 'Mudou a notícia ou mudou o fundamento? Só o segundo importa.' },
    { tema: 'tempo',              pose: 'sentado',   curta: true, texto: 'Prazo errado em ativo certo também dá problema.' },
    { tema: 'manada',             pose: 'curioso',   curta: true, texto: 'As melhores compras aparecem quando todo mundo quer vender.' },
    { tema: 'âncora',             pose: 'curioso',   curta: true, texto: 'Preço passado não é referência de valor justo.' },
    { tema: 'risco-real',         pose: 'sentado',   curta: true, texto: 'Rendimento abaixo da inflação não é seguro. É perda disfarçada.' },
    { tema: 'oportunidade',       pose: 'feliz',     curta: true, texto: 'Reserva é o que te dá liberdade de comprar na crise.' },
    { tema: 'liquidez',           pose: 'curioso',   curta: true, texto: 'Misture liquidez com o prazo do seu plano, não com a pressa.' },
    { tema: 'fundamentos',        pose: 'sentado',   curta: true, texto: 'Fundamento da empresa pesa mais que a narrativa do momento.' },
    { tema: 'tempo-mercado',      pose: 'curioso',   curta: true, texto: 'Tempo no mercado vence tentar acertar o momento certo.' },
    { tema: 'narrativa',          pose: 'espantado', curta: true, texto: 'Quando a manchete explode, a oportunidade já passou.' },
    { tema: 'expectativa',        pose: 'sentado',   curta: true, texto: 'O mercado precifica expectativa, não o fato em si.' },
    { tema: 'concentração',       pose: 'espantado', curta: true, texto: 'Mais de 20% num só ativo é aposta, não estratégia.' },
    { tema: 'ciclo',              pose: 'curioso',   curta: true, texto: 'Saber em qual fase do ciclo você está ajuda a não seguir a multidão.' },
    { tema: 'taxa-juros',         pose: 'curioso',   curta: true, texto: 'Juro alto favorece renda fixa. Juro baixo favorece bolsa.' },
    { tema: 'volatilidade',       pose: 'sentado',   curta: true, texto: 'Quem não aguenta queda de 30% não deveria estar em bolsa.' },
    { tema: 'previsão',           pose: 'curioso',   curta: true, texto: 'Ninguém acerta previsão de mercado com consistência. Não pague por ela.' },
    { tema: 'cenário',            pose: 'curioso',   curta: true, texto: 'Pergunte sempre: "e se eu estiver errado?"' },
    { tema: 'imposto',            pose: 'curioso',   curta: true, texto: 'Imposto é parte do retorno. Calcule sempre o líquido.' },
    { tema: 'foco',               pose: 'sentado',   curta: true, texto: 'Não existe melhor investimento — existe o melhor pra você.' },
    { tema: 'medo',               pose: 'espantado', curta: true, texto: 'Quem vendeu no pânico de 2008 perdeu duas vezes.' },
    { tema: 'narrativa',          pose: 'sentado',   curta: true, texto: '"Vai a 1 milhão" é narrativa, não análise.' },
    { tema: 'expectativa',        pose: 'curioso',   curta: true, texto: 'Retorno passado nunca garante retorno futuro.' },
    { tema: 'mercado',            pose: 'sentado',   curta: true, texto: 'Mercado é leitura, não palpite.' },
    { tema: 'rebalanceamento',    pose: 'curioso',   curta: true, texto: 'Vender o que subiu e comprar o que caiu parece estranho — e funciona.' },
    { tema: 'taxa',               pose: 'espantado', curta: true, texto: 'Taxa de 2% ao ano engole metade do retorno em 30 anos.' },
    { tema: 'autoengano',         pose: 'curioso',   curta: true, texto: 'A memória lembra mais do ganho que da perda. O extrato não mente.' },
    { tema: 'crise',              pose: 'sentado',   curta: true, texto: 'Crise separa ativo bom de ativo ruim — só depois você descobre qual era qual.' },
    { tema: 'tempo',              pose: 'sentado',   curta: true, texto: 'Quanto mais longo o prazo, mais a renda variável costuma vencer.' },
    { tema: 'liquidez',           pose: 'curioso',   curta: true, texto: 'Dinheiro que você precisa em 1 ano não entra na bolsa.' },
    { tema: 'consenso',           pose: 'curioso',   curta: true, texto: 'Quando todo analista recomenda comprar, já ficou caro.' },
    { tema: 'estratégia',         pose: 'sentado',   curta: true, texto: 'Sobreviver vem antes de maximizar retorno.' },
    { tema: 'fomo',               pose: 'espantado', curta: true, texto: 'O que "tá bombando" já é a fase final da euforia.' },
    { tema: 'risco-retorno',      pose: 'sentado',   curta: true, texto: 'Promessa de retorno alto sem risco é fraude, não oportunidade.' },
    { tema: 'cenário',            pose: 'curioso',   curta: true, texto: 'Mudar a carteira todo mês é reagir a ruído, não a fato.' },
    { tema: 'cripto',             pose: 'curioso',   curta: true, texto: 'Cripto pode caber na carteira — com limite, não com empolgação.' },
    { tema: 'inflação',           pose: 'sentado',   curta: true, texto: 'Em cenário inflacionário, parte da renda fixa precisa ser indexada.' },
    { tema: 'global',             pose: 'curioso',   curta: true, texto: 'Brasil não é o mundo. Diversificar geografia reduz risco de país.' },
    { tema: 'taxa-real',          pose: 'sentado',   curta: true, texto: 'Taxa real negativa significa perder poder de compra mesmo rendendo.' },
    { tema: 'momento',            pose: 'curioso',   curta: true, texto: 'Sempre existe um motivo pra não investir agora. Comece de qualquer jeito.' },
    { tema: 'manada',             pose: 'sentado',   curta: true, texto: 'Quando todo mundo só fala de investimento, cuidado — pode ser o pico.' },
    { tema: 'estratégia',         pose: 'feliz',     curta: true, texto: 'A melhor estratégia é a que você consegue seguir por 20 anos.' },
    { tema: 'viés',               pose: 'curioso',   curta: true, texto: 'Ancoragem no preço antigo engana mais do que ajuda.' },
    { tema: 'risco',              pose: 'sentado',   curta: true, texto: 'Conheça seu limite de risco antes da crise te mostrar o real.' },
    { tema: 'liquidez',           pose: 'curioso',   curta: true, texto: 'Liquidez alta sem necessidade real é retorno desperdiçado.' },
  ],
}

// ──────────────────────────────────────────────────────────────────────────
// Lições — texto longo (3-5 frases), usado em telas educacionais
// ──────────────────────────────────────────────────────────────────────────

export interface Licao {
  titulo:  string
  autor:   MascoteNome
  pose:    MascotePose
  corpo:   string
}

export const LICOES: Licao[] = [
  {
    titulo: 'A regra dos 72 — o feitiço que dobra dinheiro',
    autor:  'gato',
    pose:   'feliz',
    corpo:  'Divida 72 pela taxa anual: o resultado é o número de anos para o dinheiro dobrar. ' +
            'A 6% ao ano: 12 anos. A 12%: 6 anos. A 18%: 4 anos. ' +
            'Funciona por causa dos juros compostos — cada ano o "feitiço" se aplica sobre um total maior. ' +
            'É a única "fórmula mágica" da economia que vale o nome.',
  },
  {
    titulo: 'Reserva de emergência: a base de tudo',
    autor:  'arquiteta',
    pose:   'curioso',
    corpo:  'Antes de qualquer investimento, calcule seus gastos mensais essenciais — moradia, comida, transporte, saúde, dívidas. ' +
            'Multiplique por 6 (autônomo: por 12). Esse é o tamanho da sua reserva. ' +
            'Guarde em produto líquido e seguro (Tesouro Selic, CDB com liquidez diária). ' +
            'Sem essa base, qualquer plano de longo prazo desaba na primeira crise pessoal.',
  },
  {
    titulo: 'O tempo é seu maior ativo',
    autor:  'sabio',
    pose:   'sentado',
    corpo:  'O dinheiro investido cedo trabalha por mais tempo. ' +
            'Investidor A: R$ 200/mês dos 25 aos 35, depois nada. Investidor B: R$ 200/mês dos 35 aos 65. ' +
            'A 8% ao ano, aos 65 o A tem mais dinheiro que o B — mesmo tendo aportado 1/3. ' +
            'A diferença? Dez anos a mais de juros sobre juros. ' +
            'Comece quando puder. O começo é o tijolo mais importante.',
  },
  {
    titulo: 'FOMO — o vilão silencioso',
    autor:  'raposa',
    pose:   'curioso',
    corpo:  'FOMO (Fear Of Missing Out) é o medo de ficar de fora. ' +
            'Quando você vê amigos ganhando em ações que dobraram, sente vontade de entrar. ' +
            'Mas a ação que dobrou já não é o investimento que era — agora é o dobro do preço. ' +
            'Estratégia ruim: comprar o que subiu porque subiu. Estratégia boa: decidir antes do hype se aquele ativo cabe no seu plano.',
  },
  {
    titulo: 'Categorize ou se perca',
    autor:  'arquiteta',
    pose:   'sentado',
    corpo:  'Não dá pra cortar o que você não consegue ver. ' +
            'Lance toda despesa numa categoria específica: "Mercado", "Restaurante", "Transporte", "Assinaturas". ' +
            'Evite "Outros" — qualquer coisa que cai aí é cinza no seu mapa. ' +
            'Depois de 3 meses, padrões aparecem: você gasta o quê, com quem, em qual época do mês.',
  },
  {
    titulo: 'Pequeno e constante > grande e raro',
    autor:  'gato',
    pose:   'feliz',
    corpo:  'Aportar R$ 100 todo mês durante 10 anos rende mais que aportar R$ 12.000 de uma vez no fim. ' +
            'Por quê? Cada aporte mensal tem mais tempo no mercado. ' +
            'O ritmo importa mais que o volume. ' +
            '"Quanto mais cedo, mais mágico" é literalmente verdade.',
  },
  {
    titulo: 'Diversificação: a matemática a seu favor',
    autor:  'raposa',
    pose:   'sentado',
    corpo:  'Um único ativo carrega dois riscos: o de mercado (todo mundo cai junto) e o específico (só aquele ativo cai). ' +
            'Diversificação elimina o segundo risco sem custo — você reduz a volatilidade da carteira sem reduzir o retorno esperado. ' +
            'É raro o mercado oferecer "almoço grátis". Esse é um deles.',
  },
  {
    titulo: 'Não-decidir é decidir',
    autor:  'sabio',
    pose:   'curioso',
    corpo:  'Deixar o dinheiro na poupança parece a opção "segura" — mas se a inflação está em 5% e a poupança rende 6%, você ganha 1% real. ' +
            'Quando rende 4% e inflação está em 5%, você está perdendo 1% por ano, em silêncio. ' +
            'Toda inação é uma decisão — só que com custo invisível.',
  },
]

// ──────────────────────────────────────────────────────────────────────────
// Falas contextuais — usadas pelas MascoteDicas em telas dinâmicas.
// Cada função recebe o contexto e devolve { pose, texto } adaptado.
// ──────────────────────────────────────────────────────────────────────────

export interface FalaContextual {
  pose:  MascotePose
  texto: string
}

/**
 * Dica para o Dashboard com base no resultado do mês.
 * O mascote que falará é decidido externamente (preferência do usuário).
 *
 * Gradação de poses (em ordem de prioridade):
 *   1. SEM DADOS                              → curioso
 *   2. VENCIDOS RELEVANTES (>10% da receita)  → espantado  (alerta urgente)
 *   3. ESTOURO GRANDE (>30% da receita)       → triste     (decepção, vazou demais)
 *   4. ESTOURO LEVE (<=30%)                   → espantado  (atenção, dá pra corrigir)
 *   5. EMPATE EXATO                           → sentado
 *   6. APERTADO (sobra <10% da receita)       → sentado    (positivo mas sem folga)
 *   7. FOLGA GRANDE (sobra >40%)              → feliz      (com texto reforçando)
 *   8. CONFORTÁVEL (sobra 10..40%)            → feliz      (caminho do meio)
 */
export function falaResultadoMes(opts: {
  receitas: number
  despesas: number
  mascote:  MascoteNome
  /** Total absoluto de despesas vencidas e não pagas (opcional). */
  vencidos?: number
}): FalaContextual {
  const { receitas, despesas, mascote } = opts
  const vencidos    = Math.abs(opts.vencidos ?? 0)
  const resultado   = receitas - despesas
  const pctGasto    = receitas > 0 ? (despesas / receitas) * 100 : 0
  const pctSobra    = receitas > 0 ? (resultado / receitas) * 100 : 0
  const pctEstouro  = receitas > 0 ? (Math.abs(resultado) / receitas) * 100 : 0
  const pctVencido  = receitas > 0 ? (vencidos / receitas) * 100 : 0

  // 1. Sem dados ────────────────────────────────────────────────────
  if (receitas === 0 && despesas === 0) {
    const texto: Record<MascoteNome, string> = {
      sabio:     'Nenhum movimento neste mês ainda. A jornada começa com o primeiro lançamento.',
      arquiteta: 'Sem dados ainda — comece lançando suas transações. Em 30 dias, o padrão aparece.',
      gato:      'Hmm, planilha em branco. Cadê seus dados pra eu fazer mágica?',
      raposa:    'Nada lançado ainda. Sem informação, não há estratégia.',
    }
    return { pose: 'curioso', texto: texto[mascote] }
  }

  // 2. Vencidos relevantes — prioridade alta (independente do resultado) ─
  if (pctVencido > 10) {
    const texto: Record<MascoteNome, string> = {
      sabio:     `Atenção: há contas vencidas equivalentes a ${pctVencido.toFixed(0)}% da sua receita. Resolver atraso antes de qualquer outra estratégia.`,
      arquiteta: `Vencidos somam ${pctVencido.toFixed(0)}% da receita. Liste e priorize por juros — pague o mais caro primeiro.`,
      gato:      `Pchsst! Tem fatura vencida pendente — juros estão correndo. Apague o incêndio antes do próximo feitiço.`,
      raposa:    `Vencidos = ${pctVencido.toFixed(0)}% da receita. Custo de oportunidade negativo: cada dia em atraso piora seu retorno real.`,
    }
    return { pose: 'espantado', texto: texto[mascote] }
  }

  // 3-4. Resultado negativo ─────────────────────────────────────────
  if (resultado < 0) {
    if (pctEstouro > 30) {
      // Estouro grande — decepção
      const texto: Record<MascoteNome, string> = {
        sabio:     `Estouro pesado: ${pctEstouro.toFixed(0)}% acima da receita. Um mês não é tendência — mas se repetir, é estrutural. Revise.`,
        arquiteta: `Despesas excederam receitas em ${pctEstouro.toFixed(0)}%. Não é desvio, é padrão a quebrar. Vamos achar as 3 maiores categorias.`,
        gato:      `O feitiço foi pro lado errado com força — ${pctEstouro.toFixed(0)}% de estouro. Magia precisa de ingredientes certos: gastar menos que entra.`,
        raposa:    `Déficit de ${pctEstouro.toFixed(0)}% sobre a receita. Antes de cortar tudo no susto, separe gasto pontual de padrão estrutural.`,
      }
      return { pose: 'triste', texto: texto[mascote] }
    }
    // Estouro leve — alerta moderado
    const texto: Record<MascoteNome, string> = {
      sabio:     `Despesas ${pctEstouro.toFixed(0)}% acima das receitas. Pequeno desvio, fácil de reverter no próximo mês.`,
      arquiteta: `Estouro de ${pctEstouro.toFixed(0)}% — manejável. Identifique a categoria responsável e ajuste.`,
      gato:      `Quase no zero a zero, mas faltou um truque de mágica. ${pctEstouro.toFixed(0)}% de estouro — pequeno acerto resolve.`,
      raposa:    `Pequeno déficit (${pctEstouro.toFixed(0)}%). Não é crise — é sinal pra olhar onde pode comprimir.`,
    }
    return { pose: 'espantado', texto: texto[mascote] }
  }

  // 5. Empate exato ─────────────────────────────────────────────────
  if (resultado === 0) {
    const texto: Record<MascoteNome, string> = {
      sabio:     'Receitas e despesas se equilibraram. Próximo passo: criar margem para investimento.',
      arquiteta: 'Resultado zero. Sem sobra, sem rombo — mas também sem reserva. Vamos buscar 10% de margem.',
      gato:      'Empate técnico! Cabe um truque pra criar sobra — começa cortando 5% dos variáveis.',
      raposa:    'Equilíbrio é melhor que déficit, mas pior que superávit. Sem margem, qualquer imprevisto vira problema.',
    }
    return { pose: 'sentado', texto: texto[mascote] }
  }

  // 6. Apertado — sobra menor que 10% ───────────────────────────────
  if (pctSobra < 10) {
    const texto: Record<MascoteNome, string> = {
      sabio:     `Sobrou ${pctSobra.toFixed(0)}% — fechou no positivo, mas a margem é fina. Cuidado com imprevistos.`,
      arquiteta: `Margem de ${pctSobra.toFixed(0)}%. Ideal é construir 15-20% de folga — vamos olhar onde apertar.`,
      gato:      `Sobrou pouquinho (${pctSobra.toFixed(0)}%). O feitiço dos juros precisa de ingrediente — quanto mais aporta, mais mágico.`,
      raposa:    `Margem estreita (${pctSobra.toFixed(0)}%). Qualquer despesa não-prevista vira déficit. Robustez antes de retorno.`,
    }
    return { pose: 'sentado', texto: texto[mascote] }
  }

  // 7. Folga grande — sobra > 40% ───────────────────────────────────
  if (pctSobra > 40) {
    const destino = pctSobra > 50 ? 'investimento de longo prazo' : 'reserva ou abater dívida cara'
    const texto: Record<MascoteNome, string> = {
      sabio:     `Excelente: sobrou ${pctSobra.toFixed(0)}% da receita. Mês assim merece destino: ${destino}.`,
      arquiteta: `Sobra de ${pctSobra.toFixed(0)}%! Defina hoje pra onde vai — sem destino, dilui no próximo mês.`,
      gato:      `Abracadinheiro! ${pctSobra.toFixed(0)}% sobrou. Esse é o ingrediente principal pra mágica dos juros compostos.`,
      raposa:    `Folga de ${pctSobra.toFixed(0)}% — terreno fértil pra alocar. Renda fixa cobre custo de oportunidade; bolsa, para horizonte de 5+ anos.`,
    }
    return { pose: 'feliz', texto: texto[mascote] }
  }

  // 8. Confortável — sobra 10..40% (caminho do meio) ────────────────
  const texto: Record<MascoteNome, string> = {
    sabio:     `Resultado positivo. Comprometeu ${pctGasto.toFixed(0)}% das receitas — boa margem. O capital trabalha a seu favor.`,
    arquiteta: `${pctGasto.toFixed(0)}% das receitas usadas. Sobra ${pctSobra.toFixed(0)}% — direcione antes que se dilua em "Outros".`,
    gato:      `Sobrou dinheiro! Esse é o momento da mágica começar — bote pra render e veja o feitiço acontecer.`,
    raposa:    `Saldo positivo. A pergunta não é "guardar ou gastar" — é "onde alocar pra render mais que a poupança".`,
  }
  return { pose: 'feliz', texto: texto[mascote] }
}

/**
 * Dica para a tela de Comparativo (insights entre dois períodos).
 */
export function falaComparativoPeriodos(opts: {
  temAlerta:    boolean
  temPositivo:  boolean
  mascote:      MascoteNome
}): FalaContextual {
  const { temAlerta, temPositivo, mascote } = opts
  if (temAlerta) {
    const texto: Record<MascoteNome, string> = {
      sabio:     'Detectei mudanças relevantes no período. Os alertas em vermelho merecem atenção — clique para ver as categorias responsáveis.',
      arquiteta: 'Variações fora do padrão. Os alertas vermelhos mostram onde o orçamento desviou — vamos diagnosticar.',
      gato:      'Pchsst — algo mudou bastante. Os alertas em vermelho contam onde a mágica fugiu do controle.',
      raposa:    'Detectei pontos de atenção no período final. Veja os alertas em vermelho — clique para destacar as categorias responsáveis.',
    }
    return { pose: 'espantado', texto: texto[mascote] }
  }
  if (temPositivo) {
    const texto: Record<MascoteNome, string> = {
      sabio:     'Boa leitura do período: tendências positivas dominam. A consistência é o que mais importa.',
      arquiteta: 'Os números melhoraram. Os insights verdes mostram o que está funcionando — vale entender o porquê pra manter.',
      gato:      'A mágica está funcionando! Os números verdes mostram onde os juros estão a seu favor.',
      raposa:    'Boa leitura: tendências positivas dominam. Os insights destacam o que está funcionando — mantenha o ritmo.',
    }
    return { pose: 'feliz', texto: texto[mascote] }
  }
  const texto: Record<MascoteNome, string> = {
    sabio:     'O período está estável. Estabilidade é base — agora dá pra pensar em crescer.',
    arquiteta: 'Sem variações fortes — base estável. Bom momento pra projetar próximos passos.',
    gato:      'Tudo calmo no reino. Hora ideal pra começar um feitiço novo.',
    raposa:    'Cenário estável. Observe variações pequenas — às vezes contam mais que as grandes.',
  }
  return { pose: 'curioso', texto: texto[mascote] }
}

/**
 * Seleciona uma dica aleatória de tema específico para o mascote.
 * Se o tema não tiver dica, devolve qualquer dica do mascote (dentro do
 * pool já restrito por `apenasCurtas`, se passado).
 *
 * `apenasCurtas: true` restringe ao pool de dicas "de bolso" (`curta`) —
 * use no app Android e no navegador em celular/tablet, onde o balão
 * compacto do mentor não tem espaço pra uma dica de 2-3 frases. O
 * navegador desktop pode usar qualquer dica (não passe a opção).
 */
export function escolherDica(mascote: MascoteNome, tema?: string, opcoes?: { apenasCurtas?: boolean }): Dica {
  const poolCompleto = DICAS[mascote]
  const poolRestrito = opcoes?.apenasCurtas ? poolCompleto.filter(d => d.curta) : poolCompleto
  // Se o filtro de "curta" não deixar nada (não deveria acontecer, já que
  // cada mascote tem seu lote de dicas de bolso), cai pro pool completo em
  // vez de quebrar a tela.
  const pool = poolRestrito.length > 0 ? poolRestrito : poolCompleto
  if (tema) {
    const filtradas = pool.filter(d => d.tema === tema)
    if (filtradas.length > 0) return filtradas[Math.floor(Math.random() * filtradas.length)]
  }
  return pool[Math.floor(Math.random() * pool.length)]
}

/**
 * Pega uma assinatura aleatória do mascote — usado em momentos
 * decorativos (carregamento, transições).
 */
export function frase(mascote: MascoteNome): string {
  const pool = ASSINATURAS[mascote]
  return pool[Math.floor(Math.random() * pool.length)]
}

// ──────────────────────────────────────────────────────────────────────────
// Tutorial — texto explicativo por página, em 4 vozes diferentes
// (Sábio / Arquiteta / Mago Gato / Raposa). Aparece como dica
// compacta no topo da página enquanto o usuário está aprendendo.
// ──────────────────────────────────────────────────────────────────────────

/** Páginas com tutorial disponível. */
export type PaginaTutorial =
  | 'dashboard'
  | 'lancamentos'
  | 'contas'
  | 'categorias'
  | 'relatorios'
  | 'comparativo'
  | 'assinaturas'
  | 'projecao'
  | 'importexport'

const TUTORIAIS: Record<PaginaTutorial, Record<MascoteNome, string>> = {
  dashboard: {
    sabio:     'Bem-vindo ao seu painel. Aqui se vê o todo: receitas, despesas e o saldo do mês. Olhar todo dia transforma em hábito — e hábito vira riqueza.',
    arquiteta: 'Esta é a planta-baixa das suas finanças. Receitas, despesas, saldo e calendário do mês — tudo em uma página. Lance suas transações e os números falam por si.',
    gato:      'O painel mágico! Aqui você vê o feitiço acontecer mês a mês. Quanto entrou, quanto saiu, e quanto sobrou pra investir. Pchsst — quanto mais tempo, mais bonito fica.',
    raposa:    'Visão estratégica do mês. O painel mostra padrão; padrão revela tendência; tendência guia decisão. Comece pelos cards de cima — o resto é detalhe.',
  },
  lancamentos: {
    sabio:     'Aqui é o caderno de toda movimentação. Lance todo gasto e toda receita, sem julgamento. A verdade nos números vem antes da disciplina.',
    arquiteta: 'Sua planilha-base. Botão "Novo lançamento" cria entradas e saídas. Filtros no topo refinam o que você vê. Cada lançamento precisa de uma categoria — sem isso, não há análise.',
    gato:      'Caderninho mágico de feitiços financeiros! Cada lançamento é um ingrediente da poção. Mais ingredientes = poção mais precisa. Use a calculadora ao adicionar valor, fica mais rápido.',
    raposa:    'O extrato. Toda decisão financeira deixa rastro aqui. Filtre por mês, conta ou status pra ver só o que importa agora — clareza vem antes da estratégia.',
  },
  contas: {
    sabio:     'Suas contas são as raízes da árvore — banco, carteira, investimento, cartão. Cada uma com seu propósito. Cadastre todas pra ter o quadro completo.',
    arquiteta: 'Aqui você modela a estrutura: conta corrente, cartão de crédito, investimento, carteira. Cartão precisa do dia de fechamento e pagamento. Conta inativa não some — fica arquivada.',
    gato:      'Os baús mágicos onde mora seu ouro! Cada conta é um baú diferente. O baú "Investimento" é o favorito — é nele que a magia dos juros acontece.',
    raposa:    'Pontos de origem do seu fluxo. Diversificar contas (não confundir com diversificar investimentos) reduz risco operacional. Não concentre tudo num só banco.',
  },
  categorias: {
    sabio:     'Categorias dão sentido ao gasto. "Mercado" é diferente de "restaurante", "lazer" é diferente de "saúde". Separar é o primeiro passo pra entender.',
    arquiteta: 'A taxonomia das suas despesas. Crie categorias-pai amplas (Alimentação, Moradia) e filhas específicas (Supermercado, Restaurante). Quanto mais granular, melhor a análise. A categoria "Transferências" é protegida — não mexa nela.',
    gato:      'Os feitiços de organização! Cada categoria é um livro de magia. "Salário" vai pra um, "Café" vai pra outro. Quanto mais arrumado, mais fácil enxergar onde o ouro escorre.',
    raposa:    'Estrutura semântica do seu dinheiro. Categorização ruim = análise ruim. Reveja a cada 3 meses: qualquer categoria "Outros" acima de 5% pede subdivisão.',
  },
  relatorios: {
    sabio:     'Aqui o passado conversa com você. Escolha o período, gere o relatório, e leia o que os números têm a dizer. Padrão é mais importante que mês isolado.',
    arquiteta: 'Análise consolidada por categoria/conta/mês. Escolha período, gere o relatório, exporte se quiser levar pra fora. A aba Pareto mostra quem responde por 80% — é onde mora a alavanca.',
    gato:      'A bola de cristal dos relatórios! Olha o passado pra revelar o feitiço — onde o dinheiro foi, em quais categorias o ouro evaporou. Use a aba Pareto pra ver onde está a maior parte da mágica.',
    raposa:    'O painel de leitura. Dados sem contexto são ruído — período + comparativo + Pareto entregam o sinal. Foque nas categorias que respondem pela maior fatia: a alavanca está lá.',
  },
  comparativo: {
    sabio:     'Comparar dois períodos revela tendência. Use com período de mesmo tamanho — ano vs. ano, trimestre vs. trimestre — pra a comparação ser justa.',
    arquiteta: 'A análise comparativa: período A vs. período B. Os dois precisam ter o mesmo número de dias (já ajusto automaticamente). A coluna "Diferença" mostra onde a mudança aconteceu — clique numa categoria pra investigar.',
    gato:      'O cofre comparador! Vê dois momentos do tempo lado a lado. "Era assim antes — virou isso agora." A mágica está nas variações: subiu? caiu? por quê? Pchsst — vamos descobrir!',
    raposa:    'Comparar é a base de toda análise estratégica. A pergunta certa: o que mudou — e por quê? Mudanças estruturais (aumento de fixos) merecem atenção diferente de mudanças pontuais (uma viagem).',
  },
  assinaturas: {
    sabio:     'Recorrências silenciosas são as mais perigosas — você nem nota R$ 30 mensais até virarem R$ 360 no ano. Aqui o sistema as detecta automaticamente.',
    arquiteta: 'O sistema agrupa lançamentos por padrão temporal (mesma descrição, mesma categoria, intervalos regulares) e classifica como recorrência. Use o filtro pra ver "Inativas" — pode haver assinatura zumbi cobrando ainda.',
    gato:      'Os feitiços silenciosos! Cada assinatura é um feitiço de cobrança contínua. Alguns valem — Netflix, internet. Outros, você esqueceu que existem. Pchsst — vamos identificar quais reativar e quais soltar.',
    raposa:    'Recorrências representam comprometimento de fluxo futuro. Cada assinatura é uma decisão repetida — vale revisitar se ainda compensa. Aumento de preço silencioso (reajuste) é o sinal mais comum de "ficar atento".',
  },
  projecao: {
    sabio:     'Aqui se projeta o amanhã. Os números são estimativa, não promessa — mas mostram a direção que você está tomando. Ajuste taxa e horizonte pra simular cenários.',
    arquiteta: 'Modelo de projeção: pega sua média de economia mensal e simula crescimento com juros compostos. Ajuste a taxa anual e o horizonte (anos). Cenário "otimista" supõe que você corta X% das despesas variáveis.',
    gato:      'A varinha do futuro! Mexe na taxa (% ao mês) e no tempo (anos), e veja o ouro multiplicar. O cenário "otimista" mostra a mágica que aconteceria se você cortasse uns gastos. *Voilà!*',
    raposa:    'Simulação de cenários futuros. Lembre: projeção é hipótese, não previsão. Compare cenário base com otimista — a distância entre eles é o valor da sua ação. Decisões hoje compõem amanhã.',
  },
  importexport: {
    sabio:     'Aqui se trazem dados de fora — extratos do banco, planilhas. Importar acelera, mas confira se as categorias casam com o que você tem. Cuide do que entra.',
    arquiteta: 'Importação de XLSX e backup completo. No XLSX, mapeie colunas → campos (data, descrição, valor, categoria, conta). Backup gera arquivo único com TODOS os dados — guarde com vida.',
    gato:      'Portal mágico de dados! Traz lançamentos de fora num só feitiço de importação. Backup é o seu pergaminho de proteção — guarde antes de qualquer experimento ousado.',
    raposa:    'Pontos de entrada e saída de dados. Importar de extrato bancário acelera muito o histórico. Sempre revise as primeiras 20 linhas — categoria mal mapeada se propaga.',
  },
}

/**
 * Devolve o texto do tutorial para uma página específica, na voz do
 * mascote escolhido. Pose padrão é `curioso` (modo "explicador").
 */
export function falaTutorial(pagina: PaginaTutorial, mascote: MascoteNome): FalaContextual {
  return {
    pose:  'curioso',
    texto: TUTORIAIS[pagina][mascote],
  }
}
