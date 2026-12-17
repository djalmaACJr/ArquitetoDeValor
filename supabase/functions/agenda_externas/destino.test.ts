import { assertEquals } from "jsr:@std/assert@1";
import { normalizarUrl, validarUrlExterna, ipPrivado } from "./destino.ts";

Deno.test("webcal vira https", () => {
  assertEquals(normalizarUrl(" webcal://calendar.google.com/a.ics "), "https://calendar.google.com/a.ics");
});
Deno.test("aceita https de domínio público", () => {
  assertEquals(validarUrlExterna("https://calendar.google.com/calendar/ical/x/private-abc/basic.ics"), null);
  assertEquals(validarUrlExterna("https://outlook.live.com/owa/calendar/x/reachcalendar.ics"), null);
});
Deno.test("rejeita http, IP, localhost, porta e credenciais", () => {
  for (const u of ["http://calendar.google.com/a.ics", "https://127.0.0.1/a.ics", "https://localhost/a.ics",
    "https://meu.local/a.ics", "https://exemplo.com:8443/a.ics", "https://u:p@exemplo.com/a.ics", "https://[::1]/a.ics", "ftp://x.com/a", "nada"]) {
    assertEquals(typeof validarUrlExterna(u), "string", u);
  }
});
Deno.test("ipPrivado", () => {
  for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.5.1", "192.168.0.1", "::1", "fd00::1", "::ffff:10.0.0.1"]) assertEquals(ipPrivado(ip), true, ip);
  for (const ip of ["8.8.8.8", "142.250.1.1", "2607:f8b0::1"]) assertEquals(ipPrivado(ip), false, ip);
});
