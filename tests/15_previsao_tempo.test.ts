// CA-TMP — previsão do tempo da Agenda: leitura da resposta Open-Meteo e títulos (lib pura).
import { lerPrevisao, tituloPrevisao, descreverTempo, fundoTempo, desenhoTempo } from "../FrontEnd/src/lib/previsaoTempo";

describe("CA-TMP — previsão do tempo", () => {
  test("CA-TMP01 lê os dias da resposta e descarta dias incompletos", () => {
    const r = lerPrevisao({ daily: {
      time: ["2026-12-18", "2026-12-19", "2026-12-20"],
      weather_code: [3, 61, null],
      temperature_2m_max: [29.4, 25.1, 27],
      temperature_2m_min: [20.2, 19.8, 21],
      precipitation_probability_max: [10, 80, 5],
    } });
    expect(r).toHaveLength(2);
    expect(r[1]).toEqual({ data: "2026-12-19", codigo: 61, max: 25.1, min: 19.8, chuva: 80 });
  });

  test("CA-TMP02 resposta inválida vira lista vazia", () => {
    expect(lerPrevisao(null)).toEqual([]);
    expect(lerPrevisao({})).toEqual([]);
  });

  test("CA-TMP03 título arredonda e só cita chuva a partir de 30%", () => {
    const base = { data: "2026-12-18", codigo: 2, max: 28.6, min: 19.2 };
    expect(tituloPrevisao({ ...base, chuva: 10 })).toBe("⛅ 29°/19°");
    expect(tituloPrevisao({ ...base, chuva: 60 })).toBe("⛅ 29°/19° · chuva 60%");
    expect(tituloPrevisao({ ...base, chuva: null })).toBe("⛅ 29°/19°");
  });

  test("CA-TMP04 códigos WMO mapeiam para descrição", () => {
    expect(descreverTempo(0).texto).toBe("Céu limpo");
    expect(descreverTempo(81).texto).toBe("Pancadas de chuva");
    expect(descreverTempo(99).texto).toBe("Tempestade");
  });

  test("CA-TMP05 imagem de fundo: um desenho por condição, em data URI de SVG", () => {
    for (const c of [0, 2, 3, 45, 61, 73, 95]) expect(fundoTempo(c)).toMatch(/^url\("data:image\/svg\+xml,/);
    expect(desenhoTempo(0)).not.toBe(desenhoTempo(61));
    expect(desenhoTempo(61)).toContain("#4fa3d9"); // gotas de chuva
  });
});
