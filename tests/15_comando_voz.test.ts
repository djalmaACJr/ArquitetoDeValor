// CA-VOZ — interpretação do lançamento falado (lib pura, sem rede).
import { interpretarComando, tipoDoComando, interpretarLembrete, interpretarNota } from "../FrontEnd/src/lib/comandoVoz";

const contas = [{ id: "n", nome: "Nubank" }, { id: "cn", nome: "Cartão Nubank" }, { id: "c", nome: "Carteira" }];
const ler = (f: string) => interpretarComando(f, contas, "2027-03-15");

describe("interpretarComando", () => {
  it("CA-VOZ01 — despesa com valor, descrição, data relativa e conta", () => {
    expect(ler("Gastei 45 reais no mercado ontem no Nubank")).toEqual(
      { tipo: "DESPESA", valor: 45, descricao: "Mercado", data: "2027-03-14", contaId: "n", categoriaId: null });
  });
  it("CA-VOZ02 — nome de conta mais longo vence", () => {
    expect(ler("paguei R$ 30,50 de farmácia no cartão Nubank")).toMatchObject(
      { valor: 30.5, descricao: "Farmácia", contaId: "cn", data: "2027-03-15" });
  });
  it("CA-VOZ03 — receita, milhar e centavos falados", () => {
    expect(ler("recebi 1.200 reais de salário")).toMatchObject({ tipo: "RECEITA", valor: 1200, descricao: "Salário" });
    expect(ler("despesa de 12 reais e 5 centavos padaria")).toMatchObject({ valor: 12.05, descricao: "Padaria" });
    expect(ler("gastei 2 mil reais com oficina")).toMatchObject({ valor: 2000, descricao: "Oficina" });
  });
  it("CA-VOZ05 — milhar com centenas e número antes do preço", () => {
    expect(ler("gastei 2 mil e 500 reais no carro")).toMatchObject({ valor: 2500, descricao: "Carro" });
    expect(ler("comprei 2 pizzas por 80 reais")).toMatchObject({ valor: 80, descricao: "2 pizzas" });
  });
  it("CA-VOZ06 — recebido e crédito são receita; no crédito não", () => {
    expect(ler("Recebido de Fulano, 200 reais hoje")).toMatchObject(
      { tipo: "RECEITA", valor: 200, descricao: "Recebido de Fulano", data: "2027-03-15" });
    expect(ler("crédito de 50 reais de Ana")).toMatchObject({ tipo: "RECEITA", descricao: "Ana" });
    expect(ler("mercado 30 reais no cartão de crédito Nubank")).toMatchObject({ tipo: "DESPESA", contaId: "n" });
    expect(ler("gastei 30 reais no crédito")).toMatchObject({ tipo: "DESPESA" });
  });
  it("CA-VOZ07 — categoria falada e conta com 'na conta do'", () => {
    const cats = [{ id: "a", nome: "Alimentação" }, { id: "s", nome: "Salário" }];
    const comCats = (f: string) => interpretarComando(f, contas, "2027-03-15", cats);
    expect(comCats("gastei 40 reais padaria categoria alimentação na conta do Nubank")).toMatchObject(
      { descricao: "Padaria", categoriaId: "a", contaId: "n" });
    expect(comCats("recebi 1.200 reais de salário")).toMatchObject({ descricao: "Salário", categoriaId: "s" });
  });
  it("CA-VOZ08 — data por extenso e numérica", () => {
    expect(ler("recebi 100 reais de Ana dia 10 de fevereiro")).toMatchObject({ descricao: "Ana", data: "2027-02-10", valor: 100 });
    expect(ler("luz 90 reais em 05/04")).toMatchObject({ descricao: "Luz", data: "2027-04-05" });
  });
  it("CA-VOZ04 — dia do mês e frase sem valor", () => {
    expect(ler("aluguel 900 dia 20")).toMatchObject({ valor: 900, descricao: "Aluguel", data: "2027-03-20" });
    expect(ler("cinema hoje")).toMatchObject({ valor: null, descricao: "Cinema" });
  });
});

describe("comando de voz — lembretes e notas", () => {
  // 2027-03-15 é segunda-feira.
  const lem = (f: string) => interpretarLembrete(f, "2027-03-15");

  it("CA-VOZ09 — decide entre lançamento, lembrete e nota", () => {
    expect(tipoDoComando("me lembre de pagar o aluguel amanhã")).toBe("LEMBRETE");
    expect(tipoDoComando("Lembrar de ligar para o João")).toBe("LEMBRETE");
    expect(tipoDoComando("criar evento reunião sexta às 10")).toBe("LEMBRETE");
    expect(tipoDoComando("nota: ideia de projeto")).toBe("NOTA");
    expect(tipoDoComando("criar uma nota sobre a viagem")).toBe("NOTA");
    expect(tipoDoComando("anotar comprar tinta")).toBe("NOTA");
    expect(tipoDoComando("anotar 30 reais no mercado")).toBe("LANCAMENTO");
    expect(tipoDoComando("gastei 45 reais no mercado")).toBe("LANCAMENTO");
  });

  it("CA-VOZ10 — lembrete com data e hora faladas", () => {
    expect(lem("me lembre de pagar o aluguel amanhã às 15h")).toEqual({ descricao: "Pagar o aluguel", data: "2027-03-16", hora: "15:00" });
    expect(lem("lembrar de ligar para o João às 9 e meia")).toEqual({ descricao: "Ligar para o João", data: "2027-03-15", hora: "09:30" });
    expect(lem("lembrete dentista dia 20 de março às 14:45")).toEqual({ descricao: "Dentista", data: "2027-03-20", hora: "14:45" });
    expect(lem("me avise de buscar o carro depois de amanhã às 3 da tarde")).toEqual({ descricao: "Buscar o carro", data: "2027-03-17", hora: "15:00" });
  });

  it("CA-VOZ11 — dia da semana vira a próxima ocorrência; sem hora fica nulo", () => {
    expect(lem("criar evento reunião na sexta")).toEqual({ descricao: "Reunião", data: "2027-03-19", hora: null });
    expect(lem("lembrar de ligar na segunda")).toMatchObject({ data: "2027-03-22" });   // hoje é segunda: semana que vem
  });

  it("CA-VOZ12 — nota: tira o gatilho e mantém o resto", () => {
    expect(interpretarNota("nota: comprar tinta e pincel")).toBe("Comprar tinta e pincel");
    expect(interpretarNota("criar uma nota sobre a reunião de amanhã")).toBe("A reunião de amanhã");
    expect(interpretarNota("anotar ligar para o contador")).toBe("Ligar para o contador");
  });

  it("CA-VOZ13 — lançamento não é afetado por dia da semana ou por 'depois de amanhã'", () => {
    expect(ler("gastei 40 reais no almoço de domingo")).toMatchObject({ descricao: "Almoço de domingo", data: "2027-03-15" });
  });
});
