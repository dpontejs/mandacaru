import { afterEach, expect, it, vi } from "vitest";
import * as api from "./api";
import { ativarPush, desligarPush, estadoPush } from "./push";

vi.mock("./api", { spy: true });

const ENDPOINT = "https://web.push.apple.com/x";
const JSON_INSCRICAO = { endpoint: ENDPOINT, keys: { p256dh: "p", auth: "a" } };

afterEach(() => {
  // @ts-expect-error: some só neste teste
  delete navigator.serviceWorker;
});

function aparelho({ permissao = "granted", inscrito = true, resposta = "granted" } = {}) {
  const inscricao = { endpoint: ENDPOINT, unsubscribe: vi.fn(async () => true), toJSON: () => JSON_INSCRICAO };
  const subscribe = vi.fn(async () => inscricao);
  vi.stubGlobal("PushManager", function PushManager() {});
  vi.stubGlobal("Notification", { permission: permissao, requestPermission: async () => resposta });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      ready: Promise.resolve({
        pushManager: { getSubscription: async () => (inscrito ? inscricao : null), subscribe },
      }),
    },
  });
  vi.mocked(api.chavePush).mockResolvedValue({ chave: "AAAA" });
  vi.mocked(api.inscreverPush).mockResolvedValue(undefined);
  vi.mocked(api.desinscreverPush).mockResolvedValue(undefined);
  return { inscricao, subscribe };
}

it("reconhece ligado, desligado e bloqueado", async () => {
  aparelho();
  expect((await estadoPush()).estado).toBe("ativo");
  aparelho({ inscrito: false });
  expect((await estadoPush()).estado).toBe("inativo");
  aparelho({ permissao: "denied" });
  expect((await estadoPush()).estado).toBe("bloqueado");
});

it("sem suporte: no iPhone pede para instalar; no resto, indisponível", async () => {
  expect((await estadoPush()).estado).toBe("indisponivel");
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)");
  expect((await estadoPush()).estado).toBe("instalar");
});

it("ligar pede permissão e inscreve o aparelho; recusar não inscreve", async () => {
  const { subscribe } = aparelho({ permissao: "default", inscrito: false, resposta: "granted" });
  expect(await ativarPush("AAAA")).toBe("ativo");
  expect(api.inscreverPush).toHaveBeenCalledWith(JSON_INSCRICAO);
  const outro = aparelho({ permissao: "default", inscrito: false, resposta: "denied" });
  expect(await ativarPush("AAAA")).toBe("bloqueado");
  expect(outro.subscribe).not.toHaveBeenCalled();
  expect(subscribe).toHaveBeenCalledOnce();
});

it("desligar tira o aparelho da conta e cancela a inscrição", async () => {
  const { inscricao } = aparelho();
  await desligarPush();
  expect(api.desinscreverPush).toHaveBeenCalledWith(ENDPOINT);
  expect(inscricao.unsubscribe).toHaveBeenCalled();
});

it("não diz que está ligado se o servidor não guardou o aparelho", async () => {
  aparelho();
  vi.mocked(api.inscreverPush).mockRejectedValue(new api.ApiError(500, null));
  expect((await estadoPush()).estado).toBe("inativo");
});

it("servidor sem chaves não vira culpa do navegador; falha de rede é erro", async () => {
  aparelho();
  vi.mocked(api.chavePush).mockRejectedValue(new api.ApiError(404, null));
  expect((await estadoPush()).estado).toBe("desligado");
  vi.mocked(api.chavePush).mockRejectedValue(new TypeError("Failed to fetch"));
  await expect(estadoPush()).rejects.toThrow();
});
