// Os cenários do jardim, em 130 × 200 pixels de arte. Tudo é visto de frente, então todo vaso fica apoiado: três
// sobre a mureta ou o móvel (TAMPO) e dois embaixo, no chão junto da parede ou numa prateleira (BASE).
import type { Forma, Lugar, Planta } from "../api";
import { esqueleto, limites } from "./esqueleto";
import { alturaDoVaso, desenharPlanta } from "./pixel";

type Ctx = CanvasRenderingContext2D;

export const LARGURA = 130;
export const ALTURA = 200;

/** Faixa de cima do apoio, onde os vasos pousam; a frente do móvel ou da mureta começa logo abaixo. */
const TAMPO = 92;
const FRENTE = 100;
/** Encontro da parede com o chão, ou o tampo da prateleira de baixo. */
const BASE = 168;

/** Centro da boca de cada vaso. */
export const POSICOES = [
  { x: 24, y: 79, escala: 0.6 },
  { x: 66, y: 79, escala: 0.6 },
  { x: 107, y: 79, escala: 0.6 },
  { x: 33, y: 155, escala: 0.64 },
  { x: 97, y: 155, escala: 0.64 },
] as const;
export const POR_CENA = POSICOES.length;

/** Onde e em que tamanho a planta entra na vaga: embaixo, a alta encolhe para não atravessar o tampo. */
export function encaixe(i: number, forma: Forma): { x: number; y: number; escala: number } {
  const { x, y, escala } = POSICOES[i];
  if (y < FRENTE) return { x, y, escala };
  const chao = y + alturaDoVaso(escala);
  // Vaso (30) mais planta têm que caber entre o chão e a borda do tampo (2 px), com folga para o contorno.
  const cabe = (chao - FRENTE - 4) / (30 + limites(esqueleto(forma, "bem")).altura);
  const nova = Math.min(escala, cabe);
  return { x, y: chao - alturaDoVaso(nova), escala: nova };
}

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
    c.fillRect(x, topo, 1, TAMPO - topo);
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
}

/** Varanda: a serra ao entardecer, mureta caiada com rodapé e ladrilho hidráulico. */
function varanda(c: Ctx) {
  const longe = "#4c2850";
  ceu(c, LARGURA, 84);
  sol(c, 90, 48, 13);
  serra(c, 64, 4, "#7a3a63", 3);
  serra(c, 74, 3, longe, 8);
  mandacaruAoLonge(c, 5, 76, 20, longe);
  mandacaruAoLonge(c, 45, 78, 13, longe);
  mandacaruAoLonge(c, 124, 77, 16, longe);
  tampo(c, TAMPO, "#fff3dc", "#f3dcc0", "#c98f74");
  c.fillStyle = "#eec79a";
  c.fillRect(0, FRENTE + 2, LARGURA, BASE - FRENTE - 2);
  c.fillStyle = "#e3b488"; // manchas da cal
  for (let i = 0; i < 70; i++) c.fillRect((i * 37) % LARGURA, FRENTE + 5 + ((i * 23) % 50), 3, 1);
  c.fillStyle = "#2f7480"; // rodapé
  c.fillRect(0, BASE - 10, LARGURA, 10);
  c.fillStyle = "#5f9db3";
  c.fillRect(0, BASE - 10, LARGURA, 1);
  ladrilho(c, BASE);
  sombraNoPiso(c);
}

/** Retângulo com contorno. */
function caixa(c: Ctx, x: number, y: number, w: number, h: number, cor: string, contorno: string) {
  c.fillStyle = contorno;
  c.fillRect(x, y, w, h);
  c.fillStyle = cor;
  c.fillRect(x + 1, y + 1, w - 2, h - 2);
}

/** Superfície vista de leve por cima: o plano onde o vaso pousa e a borda da frente. */
function tampo(c: Ctx, y: number, cor: string, luz: string, borda: string) {
  c.fillStyle = cor;
  c.fillRect(0, y, LARGURA, 8);
  c.fillStyle = luz;
  c.fillRect(0, y, LARGURA, 1);
  c.fillStyle = borda;
  c.fillRect(0, y + 8, LARGURA, 2);
}

/** Móvel aberto: tampo, fundo escuro, laterais e a prateleira de baixo, com pés. */
function estante(c: Ctx, [cor, luz, borda]: [string, string, string], fundo: string, madeira: string) {
  tampo(c, TAMPO, cor, luz, borda);
  c.fillStyle = madeira;
  c.fillRect(0, FRENTE + 2, LARGURA, BASE - FRENTE + 12);
  c.fillStyle = fundo;
  c.fillRect(4, FRENTE + 5, LARGURA - 8, BASE - FRENTE - 5);
  c.fillStyle = "rgba(23,14,30,.35)"; // sombra do tampo no fundo
  c.fillRect(4, FRENTE + 5, LARGURA - 8, 4);
  c.fillStyle = cor;
  c.fillRect(4, BASE, LARGURA - 8, 8);
  c.fillStyle = luz;
  c.fillRect(4, BASE, LARGURA - 8, 1);
  c.fillStyle = borda;
  c.fillRect(0, BASE + 8, LARGURA, 6);
}

/** Uma pilha em pé, pousada na prateleira de baixo. */
function livros(c: Ctx, x: number) {
  const lombadas = [["#a83f3f", 24], ["#f0b04e", 20], ["#2f7480", 26], ["#fbe9cf", 21]] as const;
  lombadas.forEach(([cor, h], i) => {
    caixa(c, x + i * 4, BASE + 5 - h, 5, h, cor, "#2a1b33");
    c.fillStyle = "rgba(255,243,220,.6)";
    c.fillRect(x + i * 4 + 1, BASE + 9 - h, 3, 1);
  });
}

function janela(c: Ctx, x: number, y: number, w: number, h: number, madeira: string) {
  caixa(c, x - 3, y - 3, w + 6, h + 6, madeira, "#2a1b33");
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.translate(x, y);
  ceu(c, w, h);
  sol(c, Math.round(w * 0.68), Math.round(h * 0.6), 7);
  c.fillStyle = "#4c2850";
  c.fillRect(0, h - 7, w, 7);
  mandacaruAoLonge(c, Math.round(w * 0.25), h - 5, 13, "#4c2850");
  c.restore();
  c.fillStyle = madeira;
  c.fillRect(x + Math.floor(w / 2) - 1, y, 2, h);
  c.fillRect(x, y + Math.floor(h / 2) - 1, w, 2);
}

/** Sala: janela, quadro de cordel e uma estante com livros; o taco aparece embaixo. */
function sala(c: Ctx) {
  c.fillStyle = "#2c5560";
  c.fillRect(0, 0, LARGURA, TAMPO);
  c.fillStyle = "#34626c"; // listras do papel de parede
  for (let x = 4; x < LARGURA; x += 12) c.fillRect(x, 0, 4, TAMPO);
  janela(c, 76, 32, 40, 40, "#c98a55");
  for (const [x, w] of [[66, 11], [115, 11]]) {
    c.fillStyle = "#a83f3f";
    c.fillRect(x, 29, w, 52);
    c.fillStyle = "#7d2c39";
    for (let i = 2; i < w; i += 4) c.fillRect(x + i, 31, 1, 50);
  }
  c.fillStyle = "#e8b27c";
  c.fillRect(62, 26, 68, 3);
  // Quadro de cordel: o sol e o mandacaru em xilogravura.
  caixa(c, 12, 34, 32, 38, "#2a1b33", "#e8b27c");
  c.fillStyle = "#f3bd3c";
  c.fillRect(15, 37, 26, 32);
  solDeCordel(c, 33, 46, 4);
  mandacaruAoLonge(c, 24, 66, 21, "#17120f");
  c.fillRect(17, 65, 22, 2);
  estante(c, ["#e0a066", "#f0be88", "#8a4f31"], "#54303a", "#a8643c");
  livros(c, 58);
  // Taco
  for (let y = BASE + 14; y < ALTURA; y++)
    for (let x = 0; x < LARGURA; x++) {
      const bloco = (Math.floor(x / 8) + Math.floor((y - BASE) / 8)) % 2;
      const junta = bloco ? (y - BASE) % 4 === 0 : x % 4 === 0;
      c.fillStyle = junta ? "#6e3a2a" : bloco ? "#a8623e" : "#96543a";
      c.fillRect(x, y, 1, 1);
    }
}

function solDeCordel(c: Ctx, cx: number, cy: number, r: number) {
  c.fillStyle = "#17120f";
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) c.fillRect(cx + x, cy + y, 1, 1);
}

/** Cozinha: azulejo, janela, panelas penduradas e uma bancada aberta com o filtro de barro. */
function cozinha(c: Ctx) {
  c.fillStyle = "#7a3b38";
  c.fillRect(0, 0, LARGURA, TAMPO);
  for (let y = 52; y < TAMPO; y++)
    for (let x = 0; x < LARGURA; x++) {
      const u = Math.abs((x % 10) - 5);
      const v = Math.abs(((y - 52) % 10) - 5);
      c.fillStyle = u === 5 || v === 5 ? "#b9c9c4" : u + v === 3 ? "#3f7391" : u + v < 1 ? "#5f9db3" : "#e9efe4";
      c.fillRect(x, y, 1, 1);
    }
  c.fillStyle = "#2f7480";
  c.fillRect(0, 49, LARGURA, 3);
  janela(c, 84, 12, 36, 32, "#e8b27c");
  caixa(c, 6, 31, 62, 4, "#e0a066", "#5a2f24");
  for (const [x, r, cor, luz] of [[16, 6, "#8f979c", "#d3dadc"], [34, 5, "#b4643a", "#f0a672"], [51, 7, "#8f979c", "#d3dadc"]] as const) {
    c.fillStyle = "#2a1b33";
    c.fillRect(x, 35, 1, 6);
    for (let y = -r; y <= r; y++)
      for (let k = -r; k <= r; k++) {
        const d = k * k + y * y;
        if (d > r * r + 1) continue;
        c.fillStyle = d > (r - 1) * (r - 1) + 1 ? "#2a1b33" : k + y < -r * 0.6 ? luz : cor;
        c.fillRect(x + k, 41 + r + y, 1, 1);
      }
  }
  estante(c, ["#d9d2c8", "#f4f0e8", "#8d8791"], "#23404a", "#56a89b");
  filtroDeBarro(c, 65, BASE + 5 - 27);
  // Vermelhão encerado
  for (let y = BASE + 14; y < ALTURA; y++)
    for (let x = 0; x < LARGURA; x++) {
      c.fillStyle = x % 26 === 0 ? "#7a2a2c" : (x + 2 * y) % 26 < 3 ? "#c8574a" : "#a83f3a";
      c.fillRect(x, y, 1, 1);
    }
}

/** O filtro São João, na prateleira entre os vasos; `y` é o topo do corpo. */
function filtroDeBarro(c: Ctx, cx: number, y: number) {
  const [escuro, sombra, base, luz] = ["#5a2a24", "#a84f34", "#d2754a", "#f0a672"];
  const corpo = (topo: number, h: number, r: number) => {
    for (let j = 0; j < h; j++)
      for (let x = -r; x <= r; x++) {
        const borda = Math.abs(x) === r || j === 0 || j === h - 1;
        c.fillStyle = borda ? escuro : x < -r * 0.45 ? luz : x < r * 0.4 ? base : sombra;
        c.fillRect(cx + x, topo + j, 1, 1);
      }
  };
  corpo(y - 3, 4, 6);
  corpo(y, 13, 8);
  corpo(y + 12, 14, 9);
  c.fillStyle = "#e9efe4"; // torneira
  c.fillRect(cx - 1, y + 20, 3, 2);
  c.fillRect(cx, y + 22, 1, 2);
}

/** Quintal: cajueiro, varal, muro baixo de tijolo, chão de terra e uma galinha. */
function quintal(c: Ctx) {
  ceu(c, LARGURA, TAMPO);
  sol(c, 26, 58, 11);
  serra(c, 84, 3, "#7a3a63", 2);
  // Copa e tronco do cajueiro, à direita
  c.fillStyle = "#5a3040";
  c.fillRect(113, 40, 6, TAMPO - 40);
  for (const [x, y, r] of [[116, 26, 15], [101, 33, 10], [127, 38, 12]]) folhagem(c, x, y, r);
  for (const [x, y] of [[98, 41], [109, 40], [121, 48]]) {
    c.fillStyle = "#6b1f2c";
    c.fillRect(x - 1, y - 1, 5, 7);
    c.fillStyle = "#ee5a3c";
    c.fillRect(x, y, 3, 5);
    c.fillStyle = "#ffb84d";
    c.fillRect(x, y, 1, 3);
    c.fillStyle = "#6e5a4a"; // castanha
    c.fillRect(x + 1, y + 6, 2, 2);
  }
  // Varal
  c.fillStyle = "#fff3dc";
  for (let x = 0; x < 112; x++) c.fillRect(x, 44 + Math.round(5 * Math.sin((x / 112) * Math.PI)), 1, 1);
  for (const [x, w, h, cor, sombra] of [[12, 14, 17, "#fff3dc", "#d8c3b4"], [44, 11, 12, "#f0b04e", "#c4803a"], [66, 16, 15, "#5f9db3", "#3f7391"]] as const) {
    const y = 45 + Math.round(5 * Math.sin((x / 112) * Math.PI));
    c.fillStyle = cor;
    c.fillRect(x, y, w, h);
    c.fillStyle = sombra;
    c.fillRect(x + w - 3, y, 3, h);
    c.fillRect(x, y + h - 1, w, 1);
  }
  // Muro baixo de tijolo, com capa de cimento
  for (let y = FRENTE + 2; y < BASE; y++)
    for (let x = 0; x < LARGURA; x++) {
      const fiada = Math.floor((y - FRENTE - 2) / 6);
      const junta = (y - FRENTE - 2) % 6 === 5 || (x + (fiada % 2) * 7) % 14 === 0;
      const claro = (fiada * 5 + Math.floor((x + (fiada % 2) * 7) / 14) * 3) % 4 === 0;
      c.fillStyle = junta ? "#6a3440" : claro ? "#a8503d" : "#96443a";
      c.fillRect(x, y, 1, 1);
    }
  tampo(c, TAMPO, "#d8b49a", "#f0d3ba", "#8a5648");
  // Chão de terra
  c.fillStyle = "#c98a5c";
  c.fillRect(0, BASE, LARGURA, ALTURA - BASE);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = i % 3 ? "#b57549" : "#e0ab7c";
    c.fillRect((i * 53) % LARGURA, BASE + 3 + ((i * 11) % 28), i % 4 === 0 ? 3 : 1, 1);
  }
  for (const [x, y] of [[4, 171], [125, 172], [13, 194], [112, 191]]) {
    c.fillStyle = "#2f7d4f";
    for (const d of [-2, 0, 2]) c.fillRect(x + d, y - (d ? 3 : 5), 1, d ? 3 : 5);
  }
  sombraNoPiso(c);
  galinha(c, 58, 167);
}

function folhagem(c: Ctx, cx: number, cy: number, r: number) {
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y) + ((x * 7 + y * 13) % 5) * 0.5;
      if (d > r) continue;
      c.fillStyle = d > r - 1.6 ? "#173a35" : x + y < -r * 0.5 ? ((x + y) % 2 ? "#5fb45a" : "#a9dc72") : (x * 3 + y) % 7 === 0 ? "#5fb45a" : "#2f7d4f";
      c.fillRect(cx + x, cy + y, 1, 1);
    }
}

const GALINHA = [
  "...rr.........",
  "..rrr.........",
  "..www.......ww",
  ".owkw......www",
  "oowww.....wwww",
  "..rwwwwwwwwwws",
  "..wwwwwwwwwws.",
  "..wwwsssswwws.",
  "...wwwsswwws..",
  "....wwwwwss...",
  "......o.o.....",
  "......o.o.....",
  ".....oo.oo....",
];
const CORES_GALINHA: Record<string, string> = { r: "#d13b3b", w: "#fff3dc", s: "#d8b89c", o: "#f0a03c", k: "#2a1b33" };

function galinha(c: Ctx, x: number, y: number) {
  c.fillStyle = "rgba(36,20,50,.3)";
  c.fillRect(x + 2, y + 12, 11, 2);
  GALINHA.forEach((linha, j) =>
    [...linha].forEach((letra, i) => {
      if (letra === ".") return;
      c.fillStyle = CORES_GALINHA[letra];
      c.fillRect(x + i, y + j, 1, 1);
    }),
  );
}

function sombraNoPiso(c: Ctx) {
  c.fillStyle = "rgba(36,20,50,.25)";
  c.fillRect(0, BASE, LARGURA, 3);
}

const CENARIOS: Record<Lugar, (c: Ctx) => void> = { varanda, sala, cozinha, quintal };

const INTERROGACAO = [".##.", "#..#", "...#", "..#.", "....", "..#."];

/** Balão com "?": a planta espera alguém sentir a terra. */
function balao(c: Ctx, x: number, y: number) {
  caixa(c, x, y, 12, 12, "#fffaf0", "#241a35");
  c.fillStyle = "#241a35";
  c.fillRect(x + 1, y + 12, 4, 1);
  c.fillRect(x + 1, y + 13, 2, 1);
  c.fillStyle = "#fffaf0";
  c.fillRect(x + 2, y + 11, 2, 1);
  c.fillStyle = "#97262b";
  INTERROGACAO.forEach((linha, j) =>
    [...linha].forEach((ponto, i) => ponto === "#" && c.fillRect(x + 4 + i, y + 3 + j, 1, 1)),
  );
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
export function desenharCena(
  c: Ctx,
  lugar: Lugar,
  plantas: Pick<Planta, "forma" | "estado">[],
  selecionada: number | null,
) {
  CENARIOS[lugar](c);
  plantas.slice(0, POR_CENA).forEach((p, i) => {
    const { x, y, escala } = encaixe(i, p.forma);
    const chao = y + alturaDoVaso(escala);
    // Sombra estreita e colada no fundo do vaso: é ela que o prende ao apoio.
    c.fillStyle = "rgba(36,20,50,.4)";
    c.fillRect(x - 10, chao - 1, 22, 2);
    c.fillRect(x - 7, chao + 1, 18, 1);
    desenharPlanta(c, p.forma, p.estado, x, y, escala);
    if (p.estado === "checar") balao(c, x + 7, y - 17);
  });
  // Por último: a planta de baixo não pode cobrir a seta da de cima.
  if (selecionada !== null && POSICOES[selecionada]) {
    const { x, y, escala } = POSICOES[selecionada];
    seta(c, x, y + alturaDoVaso(escala) + 1);
  }
}
