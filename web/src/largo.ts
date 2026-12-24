import { useSyncExternalStore } from "react";

/** Computador e tablet: cabe a casa inteira. Celular deitado é largo, mas baixo, e fica com a tela do celular. */
export const LARGO = "(min-width: 700px) and (min-height: 600px)";

function assinar(avisar: () => void) {
  const consulta = window.matchMedia?.(LARGO);
  consulta?.addEventListener("change", avisar);
  return () => consulta?.removeEventListener("change", avisar);
}

export const useLargo = () => useSyncExternalStore(assinar, () => window.matchMedia?.(LARGO).matches ?? false);
