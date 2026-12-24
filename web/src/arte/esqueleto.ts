// Geometria das plantas, sem pintura. Unidades próprias: (0, 0) é o centro da boca do vaso, y cresce para
// baixo, e uma planta tem perto de 90 de altura. A sede aumenta a gravidade: tudo o que é mole cai.
import type { Estado, Forma } from "../api";

type Ponto = [number, number];
/** Ponto do eixo da folha com a normal, para a pintura saber que lado pega luz. */
type Eixo = { x: number; y: number; nx: number; ny: number };
type Perfil = "coracao" | "lamina" | "oval" | "recortada" | "gota";
type Tom = "normal" | "seca" | "petala" | "miolo";

export type Haste = { tipo: "haste"; pontos: Ponto[]; largura: number };
export type Folha = { tipo: "folha"; contorno: Ponto[]; eixo: Eixo[]; perfil: Perfil; tom: Tom };
export type Coluna = { tipo: "coluna"; pontos: Ponto[]; raio: number };
export type Peca = Haste | Folha | Coluna;

const GRAU = Math.PI / 180;

/** Largura relativa da folha ao longo do comprimento (t de 0 a 1). */
const PERFIS: Record<Perfil, (t: number) => number> = {
  coracao: (t) =>
    t < 0.12 ? Math.sqrt(t / 0.12) * 0.86 : Math.pow(1 - (t - 0.12) / 0.88, 0.75) * (0.86 + 0.5 * (t - 0.12)),
  lamina: (t) => (t < 0.55 ? 0.62 + (0.38 * t) / 0.55 : Math.pow(1 - (t - 0.55) / 0.45, 0.7)),
  oval: (t) => Math.sin(Math.PI * Math.pow(t, 0.75)),
  gota: (t) => (t < 0.65 ? 0.45 + 0.55 * Math.sin(((t / 0.65) * Math.PI) / 2) : Math.pow(1 - (t - 0.65) / 0.35, 0.55)),
  recortada: (t) => {
    const cheia = t < 0.15 ? Math.sqrt(t / 0.15) : Math.pow(1 - (t - 0.15) / 0.85, 0.55);
    const corte = t > 0.22 && t < 0.93 && (t * 5.2) % 1 < 0.34;
    return cheia * (corte ? 0.3 : 1);
  },
};

/** Curva que sai de (x, y) no ângulo dado e é puxada para baixo pela gravidade. */
function curva(x: number, y: number, angulo: number, comprimento: number, gravidade: number, passos = 12) {
  const pontos: Ponto[] = [[x, y]];
  const passo = comprimento / passos;
  for (let i = 0; i < passos; i++) {
    angulo += (gravidade * Math.cos(angulo)) / passos;
    x += Math.cos(angulo) * passo;
    y += Math.sin(angulo) * passo;
    pontos.push([x, y]);
  }
  return { pontos, fim: [x, y] as Ponto, angulo };
}

/** A haste quase vertical não sente a gravidade: com sede, tomba para o lado. */
const tomba = (graus: number, s: number) => (Math.abs(graus + 90) < 2 ? graus + 28 * s : graus) * GRAU;

const direcao = (p: Ponto[], i: number) => Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]);

function folha(meio: Ponto[], largura: number, perfil: Perfil, tom: Tom = "normal"): Folha {
  const n = perfil === "recortada" ? 46 : 18;
  const um: Ponto[] = [];
  const outro: Ponto[] = [];
  const eixo: Eixo[] = [];
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * (meio.length - 1);
    const k = Math.min(meio.length - 2, Math.floor(f));
    const [ax, ay] = meio[k];
    const [bx, by] = meio[k + 1];
    const x = ax + (bx - ax) * (f - k);
    const y = ay + (by - ay) * (f - k);
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / l;
    const ny = (bx - ax) / l;
    const h = PERFIS[perfil](i / n) * largura;
    eixo.push({ x, y, nx, ny });
    um.push([x + nx * h, y + ny * h]);
    outro.push([x - nx * h, y - ny * h]);
  }
  return { tipo: "folha", contorno: [...um, ...outro.reverse()], eixo, perfil, tom };
}

/** Sorteio com semente fixa: a mesma planta sai sempre igual. */
function sorteio(semente: number) {
  return () => (semente = (semente * 16807) % 2147483647) / 2147483647;
}

/** `s` vai de 0 (firme) a 1 (com sede). */
const DESENHOS: Record<Forma, (s: number, tom: () => Tom) => Peca[]> = {
  pendente(s, tom) {
    const pecas: Peca[] = [];
    const ramos = [[-6, -150, 34, 3.6], [6, -32, 36, 3.8], [-2, -112, 30, 2], [3, -64, 31, 2.2], [0, -90, 24, 0.8]];
    ramos.forEach(([x, a, l, g], i) => {
      const cai = i < 2;
      const ramo = curva(x, 0, tomba(a, s), l * (cai ? 1.55 : 1.1), g + s * 2.6, 16);
      pecas.push({ tipo: "haste", pontos: ramo.pontos, largura: 1.3 });
      for (let j = 5; j < ramo.pontos.length; j += cai ? 4 : 5) {
        const lado = (j + i) % 2 ? 1 : -1;
        const angulo = direcao(ramo.pontos, j) + lado * (1 - 0.45 * s);
        const meio = curva(...ramo.pontos[j], angulo, 17 - s * 2, 0.5 + s * 2.2, 8).pontos;
        pecas.push(folha(meio, 7.4 - s * 2.6, "coracao", tom()));
      }
      pecas.push(folha(curva(...ramo.fim, ramo.angulo, 16 - s * 2, 0.4 + s, 8).pontos, 6.8 - s * 2.4, "coracao", tom()));
    });
    return pecas;
  },

  samambaia(s, tom) {
    const pecas: Peca[] = [];
    const frondes = [[-166, 40], [-14, 40], [-146, 48], [-34, 48], [-124, 54], [-56, 54], [-105, 54], [-75, 54], [-91, 48]];
    for (const [a, l] of frondes) {
      const fronde = curva(0, 0, tomba(a, s), l, 1.9 + s * 2.4, 14);
      const cor = tom();
      pecas.push({ tipo: "haste", pontos: fronde.pontos, largura: 1 });
      for (let j = 2; j < fronde.pontos.length; j++) {
        const tamanho = (11 - j * 0.55) * (1 - 0.25 * s);
        for (const lado of [-1, 1]) {
          const angulo = direcao(fronde.pontos, j) + lado * 1.15;
          pecas.push(folha(curva(...fronde.pontos[j], angulo, tamanho, s, 4).pontos, 2.2 - s * 0.5, "oval", cor));
        }
      }
    }
    return pecas;
  },

  folha_em_pe(s, tom) {
    const folhas = [[-11, -108, 52], [11, -71, 56], [-7, -99, 74], [8, -83, 70], [0, -91, 86], [-3, -116, 40], [5, -62, 38]];
    return folhas.map(([x, a, l]) =>
      folha(curva(x, 0, a * GRAU, l * (1 - 0.12 * s), s * 2.2).pontos, 4.6 - s * 1.2, "lamina", tom()),
    );
  },

  folha_grande(s, tom) {
    const pecas: Peca[] = [];
    const hastes = [[-5, -150, 20, 29], [5, -30, 20, 29], [-1, -97, 32, 30], [-3, -120, 42, 31], [3, -62, 40, 31]];
    for (const [x, a, l, f] of hastes) {
      const haste = curva(x, 0, a * GRAU, l, 0.5 + s * 1.7);
      pecas.push({ tipo: "haste", pontos: haste.pontos, largura: 1.7 });
      const meio = curva(...haste.fim, haste.angulo + (x < 0 ? -0.35 : 0.35), f - s * 4, 1.3 + s * 2).pontos;
      pecas.push(folha(meio, 17 - s * 4, "recortada", tom()));
    }
    return pecas;
  },

  haste(s, tom) {
    const pecas: Peca[] = [];
    const hastes = [[-9, -117, 60], [9, -63, 56], [-4, -99, 82], [5, -79, 76]];
    for (const [x, a, l] of hastes) {
      const haste = curva(x, 0, tomba(a, s), l, 0.35 + s * 2.4, 14);
      pecas.push({ tipo: "haste", pontos: haste.pontos, largura: 2.4 });
      for (let j = 3; j < haste.pontos.length; j += 2)
        for (const lado of [-1, 1]) {
          const angulo = direcao(haste.pontos, j) + lado * 0.85;
          pecas.push(folha(curva(...haste.pontos[j], angulo, 11.5 - s, s * 2, 8).pontos, 3.7 - s * 1.2, "oval", tom()));
        }
      pecas.push(folha(curva(...haste.fim, haste.angulo, 11, s, 8).pontos, 3.4 - s * 1.1, "oval", tom()));
    }
    return pecas;
  },

  tempero(s, tom) {
    const pecas: Peca[] = [];
    const ramos = [[-5, -122, 42], [5, -58, 42], [-2, -102, 54], [3, -76, 52], [0, -90, 60]];
    for (const [x, a, l] of ramos) {
      const ramo = curva(x, 0, tomba(a, s), l, s * 2.6);
      pecas.push({ tipo: "haste", pontos: ramo.pontos, largura: 1.4 });
      for (let j = 4; j < ramo.pontos.length; j += 2)
        for (const lado of [-1, 1]) {
          const angulo = direcao(ramo.pontos, j) + lado * 1.15;
          pecas.push(folha(curva(...ramo.pontos[j], angulo, 14 - s, s * 3.4, 8).pontos, 5 - s * 1.9, "oval", tom()));
        }
      pecas.push(folha(curva(...ramo.fim, ramo.angulo, 11, s * 2, 8).pontos, 4.4 - s * 1.4, "oval"));
    }
    return pecas;
  },

  cacto(s) {
    const coluna = (pontos: Ponto[], raio: number): Coluna => ({ tipo: "coluna", pontos, raio: raio * (1 - 0.3 * s) });
    return [
      coluna([[-4, -24], [-19, -27], [-21, -36], [-21, -58]], 5),
      coluna([[4, -34], [17, -37], [19, -46], [19, -74]], 5),
      coluna([[0, 2], [0, -88]], 7.5),
    ];
  },

  suculenta(s, tom) {
    const pecas: Peca[] = [];
    // De fora para dentro; achatada na vertical, como quem olha o vaso meio de cima.
    const aneis = [[9, 33, 10], [7, 21, 8.6], [5, 10, 6]];
    aneis.forEach(([n, l, w], anel) => {
      for (let i = 0; i < n; i++) {
        const a = ((i + (anel % 2) / 2) / n) * 2 * Math.PI - Math.PI / 2;
        const alcance = l * (1 - 0.2 * s);
        const ponta: Ponto = [Math.cos(a) * alcance, -13 + 5 * s + Math.sin(a) * alcance * (0.62 - 0.12 * s) + 3 * s];
        const base: Ponto = [0, -13 + 5 * s];
        const meio: Ponto = [(ponta[0] + base[0]) / 2, (ponta[1] + base[1]) / 2];
        pecas.push(folha([base, meio, ponta], w * (1 - 0.35 * s), "gota", anel === 0 ? tom() : "normal"));
      }
    });
    return pecas;
  },

  flor(s, tom) {
    const pecas: Peca[] = [];
    for (const [x, a, l] of [[-3, -158, 34], [3, -22, 34], [-3, -134, 32], [3, -46, 32]])
      pecas.push(folha(curva(x, 0, a * GRAU, l, 1.4 + s * 2.2).pontos, 6.4 - s * 2, "oval", tom()));
    for (const [x, a, l, g] of [[-2, -99, 84, 0.9], [2, -78, 74, 1.5]]) {
      const haste = curva(x, 0, a * GRAU, l, (a < -90 ? 2.2 : g) + s * 1.7, 16);
      pecas.push({ tipo: "haste", pontos: haste.pontos, largura: 1.4 });
      for (const j of [9, 12, 16]) {
        const [cx, cy] = haste.pontos[j];
        for (let p = 0; p < 5; p++) {
          const angulo = (-90 + p * 72) * GRAU;
          pecas.push(folha(curva(cx, cy, angulo, 9.5 - s * 2.5, s * 2.5, 6).pontos, 4 - s * 1.3, "oval", "petala"));
        }
        pecas.push(folha([[cx - 2, cy], [cx, cy], [cx + 2, cy]], 1.9, "oval", "miolo"));
      }
    }
    return pecas;
  },
};

/** Quanto a planta cai: a encharcada murcha pela metade. Quem só espera a checagem parece bem. */
const QUEDA: Record<Estado, number> = { bem: 0, checar: 0, encharcada: 0.45, sede: 1 };

export function esqueleto(forma: Forma, estado: Estado): Peca[] {
  // `??`: um servidor mais novo pode mandar um estado que esta versão não conhece.
  const s = QUEDA[estado] ?? 0;
  const sorte = sorteio(forma.length * 97 + 5);
  return DESENHOS[forma](s, () => (s && sorte() < 0.3 ? "seca" : "normal"));
}

export function limites(pecas: Peca[]): { altura: number; largura: number } {
  const pontos = pecas.flatMap((p): Ponto[] => {
    if (p.tipo === "folha") return p.contorno;
    if (p.tipo === "haste") return p.pontos;
    return p.pontos.flatMap(([x, y]): Ponto[] => [[x - p.raio, y - p.raio], [x + p.raio, y]]);
  });
  const xs = pontos.map((p) => p[0]);
  return { altura: -Math.min(...pontos.map((p) => p[1])), largura: Math.max(...xs) - Math.min(...xs) };
}
