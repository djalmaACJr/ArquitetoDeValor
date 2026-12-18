import { assertEquals } from "jsr:@std/assert@1";
import { validarModeloLink } from "./modelo.ts";

Deno.test("modelos válidos", () => {
  assertEquals(validarModeloLink("{url}?tag={id}"), null);
  assertEquals(validarModeloLink("https://amzn.to/{id}"), null);
  assertEquals(validarModeloLink("https://www.awin1.com/cread.php?awinmid=1&awinaffid={id}&ued={url_codificada}"), null);
});

Deno.test("rejeita esquema perigoso, http e marcador desconhecido", () => {
  assertEquals(validarModeloLink("javascript:alert(1)//{url}") !== null, true);
  assertEquals(validarModeloLink("http://exemplo.com/{id}") !== null, true);
  assertEquals(validarModeloLink("{url}?tag={outro}") !== null, true);
  assertEquals(validarModeloLink("{url_codificada}") !== null, true); // sozinho não vira endereço
  assertEquals(validarModeloLink("https://user:senha@exemplo.com/{id}") !== null, true);
});
