import { afterEach, expect, it, vi } from "vitest";
import { diaAtras } from "./datas";

afterEach(() => void vi.useRealTimers());

it("hoje e ontem são os de Fortaleza, em qualquer aparelho", () => {
  vi.useFakeTimers({ now: new Date("2026-12-25T01:00:00Z") });
  expect(diaAtras(0)).toBe("2026-12-24");
  expect(diaAtras(1)).toBe("2026-12-23");
});
