import { describe, expect, it } from "vitest";
import { FORMAS, LUGARES } from "../api";
import { ALTURA, desenharCena, encaixe, LARGURA, POSICOES } from "./cena";
import { esqueleto, limites } from "./esqueleto";
import { alturaDoVaso } from "./pixel";

/** Um contexto 2D que só anota os retângulos. */
function papel() {
  const rects: { cor: string; x: number; y: number; w: number; h: number }[] = [];
  const nada = () => {};
  const c = {
    fillStyle: "",
    fillRect: (x: number, y: number, w: number, h: number) => rects.push({ cor: c.fillStyle, x, y, w, h }),
    save: nada,
    restore: nada,
    beginPath: nada,
    rect: nada,
    clip: nada,
    translate: nada,
  };
  return { c: c as unknown as CanvasRenderingContext2D, rects };
}

describe.each(LUGARES)("%s", (lugar) => {
  it("pinta a tela inteira, vazia e cheia", () => {
    for (const n of [0, 5]) {
      const { c, rects } = papel();
      desenharCena(c, lugar, FORMAS.slice(0, n).map((forma) => ({ forma, estado: "sede" as const })), n ? 0 : null);
      const pintado = new Uint8Array(LARGURA * ALTURA);
      for (const r of rects)
        for (let y = Math.max(0, r.y); y < Math.min(ALTURA, r.y + r.h); y++)
          for (let x = Math.max(0, r.x); x < Math.min(LARGURA, r.x + r.w); x++) pintado[y * LARGURA + x] = 1;
      expect(pintado.every(Boolean)).toBe(true);
      expect(rects.every((r) => Number.isInteger(r.x) && Number.isInteger(r.y))).toBe(true);
    }
  });

  it("a seta da planta escolhida fica por cima das outras", () => {
    const { c, rects } = papel();
    desenharCena(c, lugar, FORMAS.slice(0, 5).map((forma) => ({ forma, estado: "bem" as const })), 0);
    expect(rects.at(-1)!.cor).toBe("#241a35");
  });
});

it("em cada vaga, toda planta cabe: nada atravessa o tampo, e o vaso pousa sempre na mesma altura", () => {
  for (const forma of FORMAS)
    POSICOES.forEach((vaga, i) => {
      const { y, escala } = encaixe(i, forma);
      expect(y + alturaDoVaso(escala)).toBe(vaga.y + alturaDoVaso(vaga.escala));
      if (i >= 3) expect(y - limites(esqueleto(forma, "bem")).altura * escala).toBeGreaterThanOrEqual(103);
    });
});

it("quem espera checagem ganha um balão; a encharcada, água no pé do vaso", () => {
  const cores = (estado: "bem" | "checar" | "encharcada") => {
    const { c, rects } = papel();
    desenharCena(c, "sala", [{ forma: "haste", estado }], null);
    return new Set(rects.map((r) => r.cor));
  };
  const novas = (a: Set<string>) => [...a].filter((cor) => !cores("bem").has(cor));
  expect(novas(cores("checar"))).toContain("#fffaf0");
  expect(novas(cores("encharcada"))).toContain("#8fd0ee");
});

it("estado que esta versão não conhece desenha a planta bem, em vez de derrubar o app", () => {
  const { c } = papel();
  expect(() => desenharCena(c, "sala", [{ forma: "haste", estado: "futuro" as "bem" }], null)).not.toThrow();
});
