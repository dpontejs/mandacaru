import { useCallback, useEffect, useRef } from "react";
import type { Estado, Forma, Lugar, Planta } from "../api";
import { ALTURA, ceu, desenharCena, LARGURA } from "./cena";
import { desenharPlanta } from "./pixel";

/** O canvas é decorativo: quem usa leitor de tela tem os botões e os textos ao lado. */
function Tela({ largura, altura, desenhar }: { largura: number; altura: number; desenhar: (c: CanvasRenderingContext2D) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (c) desenhar(c);
  }, [desenhar]);
  return <canvas ref={ref} width={largura} height={altura} aria-hidden="true" />;
}

export function Cena(props: { lugar: Lugar; plantas: Planta[]; selecionada: number | null }) {
  const { lugar, plantas, selecionada } = props;
  // Chave em texto: só redesenha quando muda algo visível.
  const chave = JSON.stringify([lugar, plantas.map(({ forma, estado }) => ({ forma, estado })), selecionada]);
  const desenhar = useCallback(
    (c: CanvasRenderingContext2D) => desenharCena(c, ...(JSON.parse(chave) as [Lugar, Planta[], number | null])),
    [chave],
  );
  return <Tela largura={LARGURA} altura={ALTURA} desenhar={desenhar} />;
}

export function Miniatura({ forma, estado = "bem" }: { forma: Forma; estado?: Estado }) {
  const desenhar = useCallback(
    (c: CanvasRenderingContext2D) => {
      ceu(c, 60, 72);
      c.fillStyle = "#eec79a";
      c.fillRect(0, 65, 60, 7);
      desenharPlanta(c, forma, estado, 30, 51, 0.52);
    },
    [forma, estado],
  );
  return <Tela largura={60} altura={72} desenhar={desenhar} />;
}
