// CA-NOT — regras dos avisos e validação do endpoint de push (puro, sem rede).
import { montarAvisos } from "../supabase/functions/_shared/avisos";
import { endpointValido } from "../supabase/functions/notificacoes/destino";

const contas = [
  { id: "cc", nome: "Corrente", tipo: "CORRENTE", saldo: 100 },
  { id: "ct", nome: "Nubank", tipo: "CARTAO", saldo: -500, dia_pagamento: 31 },
];
const despesa = (extra: object) => ({
  data: "2027-02-10", descricao: "Luz", valor: 1234.5, conta_id: "cc", tipo: "DESPESA", status: "PENDENTE", ...extra,
});

describe("montarAvisos", () => {
  it("CA-NOT01 — conta a vencer: ignora paga, cartão e transferência", () => {
    const r = montarAvisos({ contas, datasCom: [], despesas: [
      despesa({}), despesa({ status: "PAGO" }), despesa({ conta_id: "ct" }), despesa({ id_par_transferencia: "p" }),
    ] }, "2027-02-10");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ tipo: "contas", titulo: "1 conta vence hoje", corpo: "Luz (R$ 1.234,50)" });
  });
  it("CA-NOT02 — fatura no dia 31 cai no último dia do mês curto; sem dívida não avisa", () => {
    const r = montarAvisos({ contas, datasCom: [], despesas: [] }, "2027-02-20", 10);
    expect(r.map((a) => a.data)).toEqual(["2027-02-28"]);
    expect(montarAvisos({ contas: [{ ...contas[1], saldo: 0 }], datasCom: [], despesas: [] }, "2027-02-28")).toEqual([]);
  });
  it("CA-NOT03 — data COM agrupa os ativos do dia sem repetir", () => {
    const datasCom = ["ABCD3", "ABCD3", "XPTO11"].map((ticker) => ({ ticker, data_com: "2027-02-11" }));
    const r = montarAvisos({ contas: [], despesas: [], datasCom }, "2027-02-10", 3);
    expect(r).toEqual([expect.objectContaining({ data: "2027-02-11", corpo: "Último dia com direito ao provento: ABCD3, XPTO11" })]);
  });
});

describe("montarAvisos — proventos", () => {
  it("CA-NOT05 — proventos do dia: um aviso com os ativos e o total", () => {
    const proventos = [
      { ticker: "ABCD11", data_pagamento: "2027-02-12", valor: 10.5 },
      { ticker: "ABCD11", data_pagamento: "2027-02-12", valor: 1 },
      { ticker: "XPTO11", data_pagamento: "2027-02-12", valor: 1000 },
      { ticker: "ZZZZ11", data_pagamento: "2027-03-12", valor: 5 },
    ];
    const r = montarAvisos({ contas: [], despesas: [], datasCom: [], proventos }, "2027-02-12");
    expect(r).toEqual([expect.objectContaining({ tipo: "proventos", corpo: "ABCD11, XPTO11 (R$ 1.011,50)" })]);
  });
});

describe("endpointValido", () => {
  it("CA-NOT04 — só aceita serviços de push conhecidos em https", () => {
    expect(endpointValido("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(endpointValido("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    for (const ruim of ["http://fcm.googleapis.com/x", "https://exemplo.com/x", "https://fcm.googleapis.com.evil.com/x",
      "https://127.0.0.1/x", "https://fcm.googleapis.com:8443/x", "nada", 1]) {
      expect(endpointValido(ruim)).toBe(false);
    }
  });
});
