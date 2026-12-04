import { alertaDoTexto, extrairPrazos } from "./prazosTexto.ts";

const igual = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`); };

Deno.test("prazo do custo médio: intervalo, 'até' e ano omitido", () => {
  const t = `No período entre o dia 10 de novembro de 2026 a 30 de novembro de 2026, os cotistas devem informar à Administradora o custo de aquisição médio.
    Peça ajuda até 20 de novembro de 2026. Envie seu custo médio até 30/11/2026.`;
  igual(extrairPrazos(t, "2026-11-09"), [{ tipo: "CUSTO_MEDIO", prazo: "2026-11-30" }]);
  igual(extrairPrazos("Você precisa informar seu preço médio até 30/11; senão paga mais imposto.", "2026-11-24"),
    [{ tipo: "CUSTO_MEDIO", prazo: "2026-11-30" }]);
});

Deno.test("sem ação pedida não há prazo", () => {
  igual(extrairPrazos("O preço médio das locações subiu entre janeiro e março.", "2026-11-01"), []);
  igual(extrairPrazos("", "2026-11-01"), []);
});

Deno.test("alerta pelo texto completo", () => {
  igual(alertaDoTexto("Dessa forma, o Fundo será liquidado."), "LIQUIDACAO");
  igual(alertaDoTexto("A liquidação financeira da oferta ocorre dia 5."), null);
  igual(alertaDoTexto("Em caso de liquidação do fundo, os cotistas receberão o saldo."), null);
  igual(alertaDoTexto("Na hipótese de incorporação do fundo, haverá assembleia."), null);
});
