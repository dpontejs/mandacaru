// Aviso do dia por Web Push. No iPhone só funciona no app instalado na tela inicial (iOS 16.4+), e
// a permissão só pode ser pedida a partir de um toque.
import { ApiError, chavePush, desinscreverPush, inscreverPush } from "./api";

export type EstadoPush = "ativo" | "inativo" | "bloqueado" | "instalar" | "indisponivel" | "desligado";

function temSuporte(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function iosForaDoApp(): boolean {
  // iPadOS 13+ se apresenta como Mac: o toque denuncia.
  const ipad = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || ipad;
  const instalado =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !instalado;
}

export function registrarServiceWorker(): void {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
}

function bytes(b64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64url.length % 4)) % 4);
  const bruto = atob((b64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0));
}

/** O registro do service worker, sem esperar para sempre se ele não registrou. */
function pronto(): Promise<ServiceWorkerRegistration> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, falha) => setTimeout(() => falha(new Error("service worker não registrou")), 5000)),
  ]);
}

function mesmaChave(inscricao: PushSubscription, chave: string): boolean {
  const atual = inscricao.options?.applicationServerKey;
  if (!atual) return true;
  const a = new Uint8Array(atual);
  const b = bytes(chave);
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** Onde este aparelho está. Também devolve a chave do servidor, que ativarPush usa sem novo await. */
export async function estadoPush(): Promise<{ estado: EstadoPush; chave: string | null }> {
  if (!temSuporte()) return { estado: iosForaDoApp() ? "instalar" : "indisponivel", chave: null };
  let chave: string;
  try {
    chave = (await chavePush()).chave;
  } catch (e) {
    // 404: o servidor está sem as chaves VAPID.
    if (e instanceof ApiError && e.status === 404) return { estado: "desligado", chave: null };
    throw e;
  }
  if (Notification.permission === "denied") return { estado: "bloqueado", chave };
  const registro = await pronto();
  let inscricao = await registro.pushManager.getSubscription();
  if (inscricao && Notification.permission === "granted" && !mesmaChave(inscricao, chave)) {
    // O servidor trocou as chaves: a inscrição velha só daria erro. Refaz (a permissão já foi dada).
    await inscricao.unsubscribe();
    inscricao = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(chave) });
  }
  if (inscricao && Notification.permission === "granted") {
    // Mantém a cópia do servidor em dia (a conta pode ter mudado neste aparelho). Sem ela o aviso não chega,
    // então só está ligado se o servidor guardou.
    const guardou = await inscreverPush(inscricao.toJSON()).then(() => true, () => false);
    return { estado: guardou ? "ativo" : "inativo", chave };
  }
  return { estado: "inativo", chave };
}

/** Chamada direto do toque no botão: o pedido de permissão precisa ser o primeiro await. */
export async function ativarPush(chave: string): Promise<EstadoPush> {
  const permissao = await Notification.requestPermission();
  if (permissao === "denied") return "bloqueado";
  if (permissao !== "granted") return "inativo";
  const registro = await pronto();
  const inscricao = await registro.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: bytes(chave),
  });
  await inscreverPush(inscricao.toJSON());
  return "ativo";
}

/** Melhor esforço, com prazo: sair da conta nunca fica preso nisto. */
async function comInscricao(fazer: (i: PushSubscription) => Promise<unknown>): Promise<void> {
  if (!temSuporte()) return;
  const tarefa = (async () => {
    const inscricao = await (await pronto()).pushManager.getSubscription();
    if (inscricao) await fazer(inscricao);
  })().catch(() => {});
  await Promise.race([tarefa, new Promise((r) => setTimeout(r, 3000))]);
}

/** O servidor esquece este aparelho; a inscrição local fica, e `estadoPush` a registra de novo. */
export const soltarAparelho = () => comInscricao((i) => desinscreverPush(i.endpoint));

/** Desliga de vez. Se só a parte local der certo, o servidor descobre no próximo envio e apaga. */
export const desligarPush = () =>
  comInscricao(async (i) => {
    await desinscreverPush(i.endpoint).catch(() => {});
    await i.unsubscribe();
  });
