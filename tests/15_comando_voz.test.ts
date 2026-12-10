// CA-VOZ — interpretação do lançamento falado (lib pura, sem rede).
import { interpretarComando } from "../FrontEnd/src/lib/comandoVoz";

const contas = [{ id: "n", nome: "Nubank" }, { id: "cn", nome: "Cartão Nubank" }, { id: "c", nome: "Carteira" }];
const ler = (f: string) => interpretarComando(f, contas, "2027-03-15");

describe("interpretarComando", () => {
  it("CA-VOZ01 — despesa com valor, descrição, data relativa e conta", () => {
    expect(ler("Gastei 45 reais no mercado ontem no Nubank")).toEqual(
      { tipo: "DESPESA", valor: 45, descricao: "Mercado", data: "2027-03-14", contaId: "n" });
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
  it("CA-VOZ04 — dia do mês e frase sem valor", () => {
    expect(ler("aluguel 900 dia 20")).toMatchObject({ valor: 900, descricao: "Aluguel", data: "2027-03-20" });
    expect(ler("cinema hoje")).toMatchObject({ valor: null, descricao: "Cinema" });
  });
});
