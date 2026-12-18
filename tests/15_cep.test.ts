// CA-CEP — leitura das respostas de CEP (ViaCEP / BrasilAPI), lib pura.
import { lerViaCep, lerBrasilApi } from "../FrontEnd/src/lib/cep";

describe("CA-CEP — endereço pelo CEP", () => {
  test("CA-CEP01 ViaCEP: lê rua, bairro, cidade e UF", () => {
    expect(lerViaCep({ cep: "40015-970", logradouro: "Avenida Estados Unidos ", bairro: "Comércio", localidade: "Salvador", uf: "ba" }))
      .toEqual({ logradouro: "Avenida Estados Unidos", bairro: "Comércio", cidade: "Salvador", uf: "BA" });
  });
  test("CA-CEP02 ViaCEP: CEP inexistente ({erro:true}) e lixo → null; CEP geral sem rua é aceito", () => {
    expect(lerViaCep({ erro: true })).toBeNull();
    expect(lerViaCep(null)).toBeNull();
    expect(lerViaCep({ localidade: "", uf: "SP" })).toBeNull();
    expect(lerViaCep({ localidade: "Cidadezinha", uf: "MG" })).toEqual({ logradouro: "", bairro: "", cidade: "Cidadezinha", uf: "MG" });
  });
  test("CA-CEP03 BrasilAPI v2: lê street/neighborhood/city/state", () => {
    expect(lerBrasilApi({ street: "Rua A", neighborhood: "Centro", city: "Recife", state: "pe" }))
      .toEqual({ logradouro: "Rua A", bairro: "Centro", cidade: "Recife", uf: "PE" });
    expect(lerBrasilApi({ message: "CEP não encontrado" })).toBeNull();
  });
});
