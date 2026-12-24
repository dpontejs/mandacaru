import type { Forma, Lugar } from "./api";

export const NOME_DO_LUGAR: Record<Lugar, string> = {
  varanda: "Varanda",
  sala: "Sala",
  cozinha: "Cozinha",
  quintal: "Quintal",
};

export const ROTULOS: Record<Forma, { nome: string; exemplos: string }> = {
  pendente: { nome: "Pendente", exemplos: "jiboia, hera" },
  samambaia: { nome: "Samambaia", exemplos: "folhas de renda" },
  folha_em_pe: { nome: "Folha em pé", exemplos: "espada-de-são-jorge" },
  folha_grande: { nome: "Folha grande", exemplos: "costela-de-adão" },
  haste: { nome: "Haste com folhinhas", exemplos: "zamioculca" },
  tempero: { nome: "Tempero", exemplos: "manjericão, hortelã" },
  cacto: { nome: "Cacto", exemplos: "mandacaru" },
  suculenta: { nome: "Suculenta", exemplos: "babosa, echeveria" },
  flor: { nome: "Com flor", exemplos: "orquídea, violeta" },
};

export const ESPECIES: Record<string, Forma> = {
  Alecrim: "tempero",
  Antúrio: "flor",
  "Árvore-da-felicidade": "haste",
  Babosa: "suculenta",
  Cacto: "cacto",
  "Costela-de-adão": "folha_grande",
  Echeveria: "suculenta",
  "Espada-de-são-jorge": "folha_em_pe",
  Hera: "pendente",
  Hortelã: "tempero",
  Jiboia: "pendente",
  "Lírio-da-paz": "flor",
  Mandacaru: "cacto",
  Manjericão: "tempero",
  Orquídea: "flor",
  Samambaia: "samambaia",
  Suculenta: "suculenta",
  Violeta: "flor",
  Zamioculca: "haste",
};

/** Minúsculas, sem acento e com espaço no lugar do hífen; o espaço inicial marca começo de palavra. */
const normalizar = (texto: string) =>
  ` ${texto}`
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[\s-]+/g, " ");

export function formaDaEspecie(texto: string): Forma | null {
  const t = normalizar(texto);
  return Object.entries(ESPECIES).find(([nome]) => t.includes(normalizar(nome)))?.[1] ?? null;
}
