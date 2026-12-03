//   deno test --node-modules-dir=auto --allow-env --allow-net=none bazin.test.ts
import { assertAlmostEquals, assertEquals } from "jsr:@std/assert@1";
import { dividendoMedioAnual } from "./bazin.ts";

const ev = (iso: string, amount: number) => ({ date: Date.parse(iso) / 1000, amount });

Deno.test("média dos 5 anos fechados; ignora o ano corrente e os anteriores", () => {
  const r = dividendoMedioAnual(
    [ev("2020-05-01", 100), ev("2021-05-01", 1), ev("2023-05-01", 2), ev("2025-12-01", 2), ev("2026-02-01", 100)], 2026);
  assertEquals(r!.anos, 5);
  assertAlmostEquals(r!.dpa, 1);
});

Deno.test("listada há menos de 5 anos divide pelos anos completos", () => {
  const r = dividendoMedioAnual([ev("2024-05-01", 1), ev("2025-05-01", 3)], 2026, Date.parse("2023-08-01") / 1000);
  assertEquals(r, { dpa: 2, anos: 2 });
});

Deno.test("sem ano fechado de negociação → null", () => {
  assertEquals(dividendoMedioAnual([], 2026, Date.parse("2025-03-01") / 1000), null);
});
