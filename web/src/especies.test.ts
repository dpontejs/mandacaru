import { expect, it } from "vitest";
import { formaDaEspecie } from "./especies";

it.each([
  ["Zamioculca", "haste"],
  ["espada de são jorge", "folha_em_pe"],
  ["Espada-de-São-Jorge", "folha_em_pe"],
  ["HORTELA", "tempero"],
  ["minha jiboia", "pendente"],
  ["Lírio da paz", "flor"],
  ["costela-de-adão", "folha_grande"],
  ["babosa", "suculenta"],
])("%s é %s", (nome, forma) => expect(formaDaEspecie(nome)).toBe(forma));

it.each(["", "  ", "gerbera", "planta da vó"])("não adivinha %j", (nome) =>
  expect(formaDaEspecie(nome)).toBeNull(),
);
