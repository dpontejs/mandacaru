// A varanda: céu do entardecer, serra, mureta caiada e ladrilho hidráulico. 130 × 200 pixels de arte.
import type { Planta } from "../api";
import { alturaDoVaso, desenharPlanta } from "./pixel";

type Ctx = CanvasRenderingContext2D;

export const LARGURA = 130;
export const ALTURA = 200;

/** Centro da boca de cada vaso: três na mureta, dois no piso. */
export const POSICOES = [
  { x: 24, y: 88, escala: 0.62 },
  { x: 66, y: 88, escala: 0.62 },
  { x: 107, y: 88, escala: 0.62 },
  { x: 36, y: 157, escala: 0.74 },
  { x: 95, y: 157, escala: 0.74 },
] as const;
export const POR_CENA = POSICOES.length;

const CEU = ["#3a2a5c", "#6a3a6e", "#a84a6a", "#dd6a55", "#f5985a", "#ffc877"];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function ceu(c: Ctx, largura: number, altura: number) {
  for (let y = 0; y < altura; y++)
    for (let x = 0; x < largura; x++) {
      const v = (y / altura) * (CEU.length - 1);
      const i = Math.min(CEU.length - 2, Math.floor(v));
      c.fillStyle = CEU[(v - i) * 16 > BAYER[(y % 4) * 4 + (x % 4)] + 0.5 ? i + 1 : i];
      c.fillRect(x, y, 1, 1);
    }
}

export function sol(c: Ctx, cx: number, cy: number, raio: number) {
  for (const [r, cor] of [[raio, "#ffd98a"], [raio - 3, "#fff0bd"]] as const) {
    c.fillStyle = cor;
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) c.fillRect(cx + x, cy + y, 1, 1);
  }
}

function serra(c: Ctx, y: number, ondas: number, cor: string, fase: number) {
  c.fillStyle = cor;
  for (let x = 0; x < LARGURA; x++) {
    const topo = y + Math.round(Math.sin(x / 19 + fase) * ondas + (Math.sin(x / 7 + fase) * ondas) / 4);
    c.fillRect(x, topo, 1, 110 - topo);
  }
}

function mandacaruAoLonge(c: Ctx, x: number, y: number, h: number, cor: string) {
  const w = Math.max(2, Math.floor(h / 7));
  const bloco = (X: number, Y: number, A: number, B: number) => c.fillRect(X, Math.floor(Y), A, Math.ceil(B));
  c.fillStyle = cor;
  bloco(x, y - h, w, h);
  bloco(x - w * 2, y - h * 0.5, w * 2, w);
  bloco(x - w * 2, y - h * 0.82, w, h * 0.35);
  bloco(x + w, y - h * 0.38, w * 2, w);
  bloco(x + w * 2, y - h * 0.7, w, h * 0.35);
}

function ladrilho(c: Ctx, y0: number) {
  for (let y = y0; y < ALTURA; y++)
    for (let x = 0; x < LARGURA; x++) {
      const u = Math.abs(((x + 1) % 16) - 7.5);
      const v = Math.abs(((y - y0) % 16) - 7.5);
      let cor = "#e2c39a";
      if (u > 7 || v > 7) cor = "#5c3047";
      else if (u + v > 10.5) cor = "#2f7480";
      else if (Math.hypot(u, v) < 2) cor = "#f0b04e";
      else if (Math.abs(u - v) < 1.3 && Math.hypot(u, v) < 8) cor = "#a83f3f";
      c.fillStyle = cor;
      c.fillRect(x, y, 1, 1);
    }
  c.fillStyle = "rgba(36,20,50,.28)";
  c.fillRect(0, y0, LARGURA, 5);
}

function varanda(c: Ctx) {
  const longe = "#4c2850";
  ceu(c, LARGURA, 92);
  sol(c, 92, 58, 13);
  serra(c, 74, 4, "#7a3a63", 3);
  serra(c, 83, 3, longe, 8);
  mandacaruAoLonge(c, 6, 84, 20, longe);
  mandacaruAoLonge(c, 45, 86, 13, longe);
  mandacaruAoLonge(c, 124, 85, 16, longe);
  c.fillStyle = "#fff3dc";
  c.fillRect(0, 106, LARGURA, 4);
  c.fillStyle = "#eec79a";
  c.fillRect(0, 110, LARGURA, 24);
  c.fillStyle = "#d69a78";
  c.fillRect(0, 110, LARGURA, 2);
  c.fillRect(0, 131, LARGURA, 3);
  c.fillStyle = "#e0ae86"; // manchas da cal
  for (let i = 0; i < 40; i++) c.fillRect((i * 37) % LARGURA, 113 + ((i * 7) % 17), 2, 1);
  ladrilho(c, 134);
}

/** Triângulo claro com contorno escuro, visível na cal e no ladrilho. */
function seta(c: Ctx, x: number, y: number) {
  for (let linha = 0; linha < 7; linha++) {
    c.fillStyle = "#241a35";
    c.fillRect(x - linha, y + linha, linha * 2 + 1, 1);
    c.fillStyle = "#fff3dc";
    if (linha > 1 && linha < 6) c.fillRect(x - linha + 2, y + linha, linha * 2 - 3, 1);
  }
}

/** Desenha até POR_CENA plantas; `selecionada` é a posição na cena. */
export function desenharCena(c: Ctx, plantas: Pick<Planta, "forma" | "estado">[], selecionada: number | null) {
  varanda(c);
  plantas.slice(0, POR_CENA).forEach((p, i) => {
    const { x, y, escala } = POSICOES[i];
    const chao = y + alturaDoVaso(escala);
    c.fillStyle = "rgba(36,20,50,.35)";
    c.fillRect(x - 14, chao - 1, 30, 2);
    desenharPlanta(c, p.forma, p.estado, x, y, escala);
    if (i === selecionada) seta(c, x, chao + 1);
  });
}
