import type { Estado, Lugar, Planta } from "../api";
import { ALTURA, LARGURA, POSICOES } from "../arte/cena";
import { alturaDoVaso } from "../arte/pixel";
import { Cena } from "../arte/Telas";

export const ESTADO: Record<Estado, string> = {
  bem: "está bem",
  sede: "está com sede",
  checar: "espera uma checagem",
  encharcada: "pode ter água demais",
};

/** Precisa de alguém hoje: regar ou olhar a terra. */
export const chama = (p: Planta) => p.estado === "sede" || p.estado === "checar";

/** O desenho de um lugar com um botão invisível sobre cada planta. O elemento em volta dá o tamanho. */
export function Cenario(props: {
  lugar: Lugar;
  plantas: Planta[];
  escolhida: Planta | undefined;
  escolher: (p: Planta) => void;
}) {
  const { lugar, plantas, escolhida, escolher } = props;
  const indice = escolhida ? plantas.indexOf(escolhida) : -1;
  return (
    <>
      <Cena lugar={lugar} plantas={plantas} selecionada={indice < 0 ? null : indice} />
      {plantas.map((p, i) => {
        const { x, y, escala } = POSICOES[i];
        const topo = y - 74 * escala;
        return (
          <button
            key={p.id}
            type="button"
            className="cena__planta"
            aria-label={`${p.apelido}, ${ESTADO[p.estado]}`}
            aria-pressed={p === escolhida}
            onClick={() => escolher(p)}
            style={{
              left: `${((x - 19) / LARGURA) * 100}%`,
              width: `${(38 / LARGURA) * 100}%`,
              top: `${(topo / ALTURA) * 100}%`,
              height: `${((y + alturaDoVaso(escala) - topo) / ALTURA) * 100}%`,
            }}
          />
        );
      })}
    </>
  );
}

export function Gota() {
  return (
    <svg viewBox="0 0 5 7" width="10" height="14" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#8fd0ee" d="M2 0h1v2h1v1h1v3h-1v1h-3v-1h-1v-3h1v-1h1z" />
    </svg>
  );
}
