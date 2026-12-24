import { describe, expect, it } from "vitest";
import { FORMAS } from "../api";
import { esqueleto, limites } from "./esqueleto";

describe.each(FORMAS)("%s", (forma) => {
  it("tem desenho nos dois estados, sempre igual", () => {
    for (const estado of ["bem", "sede", "encharcada"] as const) {
      expect(esqueleto(forma, estado).length).toBeGreaterThan(0);
      expect(esqueleto(forma, estado)).toEqual(esqueleto(forma, estado));
    }
  });

  it(forma === "cacto" ? "com sede, afina" : "com sede, murcha", () => {
    const bem = limites(esqueleto(forma, "bem"));
    const sede = limites(esqueleto(forma, "sede"));
    if (forma === "cacto") expect(sede.largura).toBeLessThan(bem.largura);
    else expect(sede.altura).toBeLessThan(bem.altura * 0.95);
  });
});
