// Pinta o esqueleto num canvas de baixa resolução: um fillRect por pixel de arte.
import type { Estado, Forma } from "../api";
import { esqueleto, type Coluna, type Folha, type Haste } from "./esqueleto";

type Ctx = CanvasRenderingContext2D;
/** Contorno, sombra, base e luz. */
type Paleta = [string, string, string, string];

/** Quem só espera a checagem parece bem. */
type Aparencia = Exclude<Estado, "checar">;

const VERDE: Record<Aparencia, Paleta> = {
  bem: ["#173a35", "#2f7d4f", "#5fb45a", "#a9dc72"],
  sede: ["#4a3a24", "#8a8a3c", "#b5a94a", "#d9cb6e"],
  encharcada: ["#1d3b3a", "#3f7f55", "#6ea85a", "#9cc96a"],
};
const SUCULENTA: Record<Aparencia, Paleta> = {
  bem: ["#1f3f4a", "#3f8a80", "#79bfa0", "#d2efbf"],
  sede: ["#4d3a35", "#8f8468", "#b9a883", "#ddd0a6"],
  encharcada: ["#2a4540", "#5f8f70", "#93b98a", "#cfdca0"],
};
const CACTO: Record<Aparencia, Paleta> = {
  bem: ["#12332f", "#24664a", "#3f8f5a", "#7cc06a"],
  sede: ["#3f3a22", "#6f7a3a", "#98994a", "#c5bb6c"],
  encharcada: ["#243a2a", "#4f7a45", "#7f9f50", "#b5c268"],
};
const PETALA: Record<Aparencia, Paleta> = {
  bem: ["#6b1f4a", "#c94a86", "#f086ae", "#ffd0dc"],
  sede: ["#5a3340", "#9c6470", "#c19090", "#dcb9ac"],
  encharcada: ["#63294a", "#b0587c", "#d88ca4", "#f0c4c8"],
};
const SECA: Paleta = ["#6b4a1c", "#c98f2c", "#edc04a", "#ffe07a"];
const MIOLO: Paleta = ["#8a5a14", "#e8a92e", "#ffd75a", "#fff0a0"];

const BARRO: Paleta = ["#5a2a24", "#a84f34", "#d2754a", "#f0a672"];
const AZUL: Paleta = ["#23405a", "#3f7391", "#5f9db3", "#a5d3d8"];
const AREIA: Paleta = ["#6b3b2a", "#c9885a", "#e8b27c", "#ffe0ae"];
const VASOS: Partial<Record<Forma, Paleta>> = { folha_grande: AZUL, flor: AZUL, cacto: AREIA, suculenta: AREIA };

function dentro(poligono: [number, number][], x: number, y: number): boolean {
  let sim = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [ax, ay] = poligono[i];
    const [bx, by] = poligono[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) sim = !sim;
  }
  return sim;
}

function pintarFolha(c: Ctx, f: Folha, ox: number, oy: number, e: number, paleta: Paleta) {
  const contorno = f.contorno.map(([x, y]): [number, number] => [ox + x * e, oy + y * e]);
  const xs = contorno.map((p) => p[0]);
  const ys = contorno.map((p) => p[1]);
  const cheios = new Set<string>();
  const pixels: [number, number][] = [];
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++)
      if (dentro(contorno, x + 0.5, y + 0.5)) {
        cheios.add(`${x},${y}`);
        pixels.push([x, y]);
      }
  c.fillStyle = paleta[0];
  for (const [x, y] of pixels)
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (!cheios.has(`${x + a},${y + b}`)) c.fillRect(x + a, y + b, 1, 1);
  for (const [x, y] of pixels) {
    let perto = Infinity;
    let i = 0;
    f.eixo.forEach((m, k) => {
      const d = (ox + m.x * e - x - 0.5) ** 2 + (oy + m.y * e - y - 0.5) ** 2;
      if (d < perto) [perto, i] = [d, k];
    });
    const m = f.eixo[i];
    const lado = (x + 0.5 - ox - m.x * e) * m.nx + (y + 0.5 - oy - m.y * e) * m.ny;
    const luz = m.ny < 0 ? lado > 0 : lado < 0;
    let tom = luz ? 2 : 1;
    // A lâmina (espada-de-são-jorge) tem borda clara e faixas; as outras têm nervura e brilho pontilhado.
    if (f.perfil === "lamina") tom = Math.abs(lado) > e * 2.1 ? 3 : Math.floor(i / 2) % 3 === 0 ? 1 : 2;
    else if (perto < 0.45 && f.perfil !== "gota") tom = 3;
    else if (f.perfil === "gota" && i > 15) tom = 3;
    else if (luz && perto > 9 * e * e && (x + y) % 2 === 0) tom = 3;
    c.fillStyle = paleta[tom];
    c.fillRect(x, y, 1, 1);
  }
}

function linha(c: Ctx, pontos: [number, number][], ox: number, oy: number, e: number, largura: number, cor: string) {
  c.fillStyle = cor;
  for (let i = 1; i < pontos.length; i++) {
    const [ax, ay] = pontos[i - 1];
    const [bx, by] = pontos[i];
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) * e * 2) || 1;
    for (let j = 0; j <= n; j++) {
      const x = ox + (ax + ((bx - ax) * j) / n) * e;
      const y = oy + (ay + ((by - ay) * j) / n) * e;
      c.fillRect(Math.round(x - largura / 2), Math.round(y - largura / 2), largura, largura);
    }
  }
}

function pintarColuna(c: Ctx, p: Coluna, ox: number, oy: number, e: number, paleta: Paleta) {
  const largura = Math.max(3, Math.round(p.raio * 2 * e));
  const deslocada = (dx: number) => p.pontos.map(([x, y]): [number, number] => [x + dx, y]);
  linha(c, p.pontos, ox, oy, e, largura + 2, paleta[0]);
  linha(c, p.pontos, ox, oy, e, largura, paleta[1]);
  linha(c, deslocada(-p.raio * 0.45), ox, oy, e, Math.max(2, Math.floor(largura * 0.4)), paleta[2]);
  linha(c, deslocada(-p.raio * 0.55), ox, oy, e, 1, paleta[3]);
  c.fillStyle = "#f6e7b8"; // espinhos
  const [x, topo] = p.pontos[p.pontos.length - 1];
  const base = p.pontos[p.pontos.length - 2][1];
  for (let y = topo + 4; y < base - 4; y += 8) {
    c.fillRect(Math.round(ox + (x + p.raio * 0.35) * e), Math.round(oy + y * e), 1, 1);
    c.fillRect(Math.round(ox + (x - p.raio) * e), Math.round(oy + (y + 4) * e), 1, 1);
  }
}

function pintarVaso(c: Ctx, ox: number, oy: number, e: number, paleta: Paleta) {
  const largura = Math.round(38 * e);
  const altura = Math.round(30 * e);
  for (let y = 0; y < altura; y++) {
    const q = Math.round((largura / 2) * (1 - (0.28 * y) / altura));
    for (let x = -q; x < q; x++) {
      const u = (x + q) / (2 * q);
      const tom = x === -q || x === q - 1 || y === altura - 1 ? 0 : u < 0.2 ? 3 : u < 0.62 ? 2 : 1;
      c.fillStyle = paleta[tom];
      c.fillRect(ox + x, oy + y, 1, 1);
    }
  }
  const r = Math.round(largura / 2) + 2;
  const borda = Math.max(4, Math.round(altura * 0.24));
  for (let y = 0; y < borda; y++)
    for (let x = -r; x < r; x++) {
      const tom = x === -r || x === r - 1 || y === borda - 1 ? 0 : y === 0 || x < -r * 0.5 ? 3 : x < r * 0.4 ? 2 : 1;
      c.fillStyle = paleta[tom];
      c.fillRect(ox + x, oy + y, 1, 1);
    }
  c.fillStyle = paleta[3];
  for (let x = -r + 4; x < r - 4; x += 4) c.fillRect(ox + x, oy + borda + 2, 2, 1);
}

/** Altura do vaso em pixels de arte: quem desenha a cena apoia o vaso no chão. */
export const alturaDoVaso = (escala: number) => Math.round(30 * escala);

/** (x, y) é o centro da boca do vaso. */
export function desenharPlanta(c: Ctx, forma: Forma, estadoReal: Estado, x: number, y: number, escala: number) {
  // `checar`, ou um estado de um servidor mais novo que esta versão: desenha bem.
  const estado = estadoReal in VERDE ? (estadoReal as Aparencia) : "bem";
  const pecas = esqueleto(forma, estado);
  const vaso = () => pintarVaso(c, x, y, escala, VASOS[forma] ?? BARRO);
  // Na pendente e na samambaia as folhas caem por cima do vaso; nas outras a borda cobre a base.
  const caiPorCima = forma === "pendente" || forma === "samambaia";
  if (caiPorCima) vaso();
  const haste = (p: Haste) =>
    linha(c, p.pontos, x, y, escala, Math.max(1, Math.round(p.largura * escala)), estado === "sede" ? "#7d6a34" : "#2b6a45");
  const normal = forma === "suculenta" ? SUCULENTA[estado] : VERDE[estado];
  for (const p of pecas) {
    if (p.tipo === "haste") haste(p);
    else if (p.tipo === "coluna") pintarColuna(c, p, x, y, escala, CACTO[estado]);
    else pintarFolha(c, p, x, y, escala, { normal, seca: SECA, petala: PETALA[estado], miolo: MIOLO }[p.tom]);
  }
  if (!caiPorCima) vaso();
  if (estado === "encharcada") poca(c, x, y + alturaDoVaso(escala), Math.round(19 * escala) + 2);
}

/** Água no pratinho e escorrendo pelo vaso. */
function poca(c: Ctx, x: number, chao: number, raio: number) {
  c.fillStyle = "#3d7fb0";
  c.fillRect(x - raio - 2, chao - 1, 2 * raio + 4, 2);
  c.fillStyle = "#8fd0ee";
  c.fillRect(x - raio, chao - 1, raio, 1);
  c.fillRect(x - raio + 2, chao - 9, 1, 4);
  c.fillRect(x + raio - 4, chao - 7, 1, 3);
}
