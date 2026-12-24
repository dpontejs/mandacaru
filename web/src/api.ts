// Cliente da API. Toda chamada leva o cookie de sessão; 401 fora do login leva a /entrar.

export const FORMAS = [
  "pendente",
  "samambaia",
  "folha_em_pe",
  "folha_grande",
  "haste",
  "tempero",
  "cacto",
  "suculenta",
  "flor",
] as const;
export type Forma = (typeof FORMAS)[number];
/** Na ordem em que aparecem no jardim. */
export const LUGARES = ["varanda", "sala", "cozinha", "quintal"] as const;
export type Lugar = (typeof LUGARES)[number];
/** `checar`: hora de olhar a terra. `encharcada`: a última checagem sugeriu água demais. */
export type Estado = "bem" | "sede" | "checar" | "encharcada";
/** `simples`: dias fixos. `guiado`: o app pergunta da terra e ajusta o intervalo. */
export type Modo = "simples" | "guiado";
export type Terra = "seca" | "umida" | "encharcada";
export type Folhas = "normais" | "murchas" | "amarelas";

export interface Planta {
  id: number;
  apelido: string;
  forma: Forma;
  especie: string | null;
  lugar: Lugar;
  modo: Modo;
  /** 0 = segunda … 6 = domingo; vazio no modo guiado. */
  dias_semana: number[];
  intervalo_dias: number | null;
  /** AAAA-MM-DD */
  proxima_em: string;
  estado: Estado;
  pode_desfazer: boolean;
}

export interface PlantaPatch {
  apelido: string;
  forma: Forma;
  especie: string | null;
  lugar: Lugar;
  modo: Modo;
  /** Só no modo simples. */
  dias_semana?: number[];
}

export interface PlantaIn extends PlantaPatch {
  ultima_rega: string | null;
}

export class ApiError extends Error {
  readonly status: number;
  /** Para 422: campo do corpo → mensagem. */
  readonly campos: Record<string, string>;

  constructor(status: number, detail: unknown) {
    super(typeof detail === "string" ? detail : `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.campos = status === 422 ? extrairCampos(detail) : {};
  }
}

const POR_CAMPO: Record<string, string> = {
  email: "Confira o e-mail.",
  senha: "Use pelo menos 8 caracteres.",
  apelido: "Dê um apelido de até 40 letras.",
  especie: "Use até 60 letras.",
  dias_semana: "Marque pelo menos um dia.",
  ultima_rega: "A última rega não pode ser no futuro.",
};

function extrairCampos(detail: unknown): Record<string, string> {
  const campos: Record<string, string> = {};
  if (!Array.isArray(detail)) return campos;
  for (const erro of detail) {
    const loc = (erro as { loc?: unknown } | null)?.loc;
    // loc = ["body", campo, ...índices]
    const campo = Array.isArray(loc) ? String(loc[1]) : "";
    if (campo in POR_CAMPO) campos[campo] = POR_CAMPO[campo];
  }
  return campos;
}

let navegar = (para: string) => window.location.assign(para);

/** O app registra o `navigate` do router para redirecionar sem recarregar. */
export function definirNavegacao(fn: (para: string) => void): void {
  navegar = fn;
}

async function pedir<T>(metodo: string, caminho: string, corpo?: unknown, login = false): Promise<T> {
  const resp = await fetch(`/api${caminho}`, {
    method: metodo,
    credentials: "include",
    headers: corpo === undefined ? {} : { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  if (resp.status === 204) return undefined as T;
  // Um proxy no caminho pode responder HTML num erro.
  const dados: unknown = await resp.json().catch(() => null);
  if (resp.ok) return dados as T;
  if (resp.status === 401 && !login) navegar("/entrar");
  throw new ApiError(resp.status, (dados as { detail?: unknown } | null)?.detail);
}

export const entrar = (email: string, senha: string) =>
  pedir<unknown>("POST", "/auth/login", { email, senha }, true);
export const cadastrar = (email: string, senha: string, convite: string) =>
  pedir<unknown>("POST", "/auth/signup", { email, senha, convite }, true);
export const sair = () => pedir<void>("POST", "/auth/logout");
export const listarPlantas = () => pedir<Planta[]>("GET", "/plantas");
export const criarPlanta = (p: PlantaIn) => pedir<Planta>("POST", "/plantas", p);
export const editarPlanta = (id: number, p: PlantaPatch) => pedir<Planta>("PATCH", `/plantas/${id}`, p);
export const apagarPlanta = (id: number) => pedir<void>("DELETE", `/plantas/${id}`);
export const regar = (id: number) => pedir<Planta>("POST", `/plantas/${id}/regas`);
export interface Checagem {
  veredito: "regar" | "esperar";
  titulo: string;
  porque: string;
  planta: Planta;
}
export const checar = (id: number, respostas: { terra: Terra; folhas: Folhas }) =>
  pedir<Checagem>("POST", `/plantas/${id}/checagens`, respostas);
export const desfazerRega = (id: number) => pedir<Planta>("DELETE", `/plantas/${id}/regas/ultima`);
export const eu = () => pedir<{ email: string; hora_aviso: number }>("GET", "/me");
export const mudarHora = (hora: number) => pedir<{ hora: number }>("PUT", "/avisos/hora", { hora });
export const chavePush = () => pedir<{ chave: string }>("GET", "/push/chave");
export const inscreverPush = (inscricao: PushSubscriptionJSON) =>
  pedir<void>("POST", "/push/inscricao", { endpoint: inscricao.endpoint, keys: inscricao.keys });
export const desinscreverPush = (endpoint: string) => pedir<void>("DELETE", "/push/inscricao", { endpoint });
