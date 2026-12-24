import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import * as api from "../api";
import * as push from "../push";
import Jardim from "./Jardim";

vi.mock("../api", { spy: true });
vi.mock("../push", { spy: true });

const planta = (id: number, mais: Partial<api.Planta> = {}): api.Planta => ({
  id,
  apelido: `Planta ${id}`,
  forma: "pendente",
  especie: null,
  lugar: "varanda",
  modo: "simples",
  intervalo_dias: null,
  dias_semana: [0, 3],
  proxima_em: "2026-12-28",
  estado: "bem",
  pode_desfazer: false,
  ...mais,
});
const comSede = planta(2, { apelido: "Jiboia", estado: "sede", proxima_em: "2026-12-24" });
const regada = { ...comSede, estado: "bem", proxima_em: "2026-12-28", pode_desfazer: true } as const;

beforeEach(() => {
  // Celular: a tela larga está em Casa.test.tsx.
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1), comSede]);
});

const abrir = () =>
  render(
    <MemoryRouter>
      <Jardim />
    </MemoryRouter>,
  );

it("abre na planta com sede, e regar muda a fala e o rótulo", async () => {
  vi.mocked(api.regar).mockResolvedValue(regada);
  abrir();
  expect(await screen.findByRole("heading", { name: "Jiboia está com sede" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Reguei" }));
  expect(await screen.findByRole("heading", { name: "Jiboia está bem" })).toBeInTheDocument();
  expect(screen.getByText(/segunda-feira, 28 de dezembro/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Jiboia, está bem" })).toBeInTheDocument();
});

it("desfazer volta para a sede", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([regada]);
  vi.mocked(api.desfazerRega).mockResolvedValue(comSede);
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
  expect(await screen.findByRole("heading", { name: "Jiboia está com sede" })).toBeInTheDocument();
});

it("falha ao regar avisa e a planta segue com sede", async () => {
  vi.mocked(api.regar).mockRejectedValue(new TypeError("Failed to fetch"));
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Reguei" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para anotar. Tente de novo.");
  expect(screen.getByRole("heading", { name: "Jiboia está com sede" })).toBeInTheDocument();
});

it("tocar em outra planta troca a conversa", async () => {
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Planta 1, está bem" }));
  expect(screen.getByRole("heading", { name: "Planta 1 está bem" })).toBeInTheDocument();
});

it("varanda vazia convida a adicionar", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([]);
  abrir();
  const titulo = await screen.findByRole("heading", { name: "Sua varanda está vazia" });
  expect(within(titulo.parentElement!).getByRole("link", { name: "Adicionar planta" })).toHaveAttribute(
    "href",
    "/planta/nova",
  );
});

it("sem conexão, oferece tentar de novo", async () => {
  vi.mocked(api.listarPlantas).mockRejectedValueOnce(new TypeError("Failed to fetch"));
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Tentar de novo" }));
  expect(await screen.findByRole("heading", { name: "Jiboia está com sede" })).toBeInTheDocument();
});

it("toque duplo em Reguei não cai no Desfazer", async () => {
  vi.mocked(api.regar).mockResolvedValue(regada);
  vi.mocked(api.desfazerRega).mockResolvedValue(comSede);
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Reguei" }));
  const desfazer = await screen.findByRole("button", { name: "Desfazer" });
  expect(screen.getByRole("heading", { name: "Jiboia está bem" })).toHaveFocus();
  await userEvent.click(desfazer);
  expect(api.desfazerRega).not.toHaveBeenCalled();
});

it("voltar ao app sem rede avisa que o jardim pode estar velho e atualiza quando a rede volta", async () => {
  vi.mocked(api.listarPlantas)
    .mockResolvedValueOnce([regada])
    .mockRejectedValueOnce(new TypeError("Failed to fetch"))
    .mockResolvedValue([comSede]);
  abrir();
  await screen.findByRole("heading", { name: "Jiboia está bem" });
  document.dispatchEvent(new Event("visibilitychange"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Sem conexão. O jardim pode estar desatualizado.");
  window.dispatchEvent(new Event("online"));
  expect(await screen.findByRole("heading", { name: "Jiboia está com sede" })).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("planta apagada em outro aparelho some, com explicação", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValueOnce([planta(1), comSede]).mockResolvedValue([planta(1)]);
  vi.mocked(api.regar).mockRejectedValue(new api.ApiError(404, "planta_nao_encontrada"));
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Reguei" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("O jardim mudou desde a última vez. Já atualizei.");
  expect(screen.queryByText(/Jiboia/)).not.toBeInTheDocument();
});

it("apelido de 40 letras aparece inteiro", async () => {
  const apelido = "Ã".repeat(40);
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1, { apelido })]);
  abrir();
  expect(await screen.findByRole("heading", { name: `${apelido} está bem` })).toBeInTheDocument();
});

it("sair tira o aparelho da conta, encerra a sessão e só então cancela a inscrição", async () => {
  const ordem: string[] = [];
  vi.mocked(push.soltarAparelho).mockImplementation(async () => void ordem.push("servidor"));
  vi.mocked(api.sair).mockImplementation(async () => void ordem.push("sessão"));
  vi.mocked(push.desligarPush).mockImplementation(async () => void ordem.push("aparelho"));
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Sair" }));
  await waitFor(() => expect(ordem).toEqual(["servidor", "sessão", "aparelho"]));
});

it("se não deu para sair, o aviso continua ligado", async () => {
  vi.mocked(push.soltarAparelho).mockResolvedValue(undefined);
  vi.mocked(push.desligarPush).mockClear();
  vi.mocked(push.estadoPush).mockClear().mockResolvedValue({ estado: "ativo", chave: "AAAA" });
  vi.mocked(api.sair).mockRejectedValue(new TypeError("Failed to fetch"));
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Sair" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para sair. Tente de novo.");
  expect(push.desligarPush).not.toHaveBeenCalled();
  expect(push.estadoPush).toHaveBeenCalledTimes(2); // a segunda inscreve o aparelho de novo
});

it("com o aviso desligado, o rodapé convida a ligar", async () => {
  vi.mocked(push.estadoPush).mockResolvedValue({ estado: "inativo", chave: "AAAA" });
  abrir();
  expect(await screen.findByRole("link", { name: "Ligar aviso" })).toHaveAttribute("href", "/aviso");
});

it("cada lugar com planta vira uma aba, com o seu título", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1), planta(2, { apelido: "Zami", lugar: "cozinha" })]);
  abrir();
  expect(await screen.findByRole("heading", { level: 1, name: "Varanda" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Sala|Quintal/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Zami/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Cozinha" }));
  expect(screen.getByRole("heading", { level: 1, name: "Cozinha" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Cozinha" })).toHaveAttribute("aria-current", "true");
  expect(screen.getByRole("heading", { name: "Zami está bem" })).toBeInTheDocument();
});

it("com um lugar só, não há abas", async () => {
  abrir();
  await screen.findByRole("heading", { level: 1, name: "Varanda" });
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
});

it("a sexta planta do mesmo lugar abre outra página dele", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([1, 2, 3, 4, 5, 6].map((n) => planta(n, { lugar: "sala" })));
  abrir();
  await screen.findByRole("heading", { level: 1, name: "Sala" });
  expect(screen.queryByRole("button", { name: /Planta 6/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Sala 2" }));
  expect(screen.getByRole("heading", { name: "Planta 6 está bem" })).toBeInTheDocument();
});

it("se a última planta de um lugar some, volta para um lugar com planta", async () => {
  const longe = planta(2, { lugar: "quintal", estado: "sede" });
  vi.mocked(api.listarPlantas).mockResolvedValueOnce([planta(1), longe]).mockResolvedValue([planta(1)]);
  abrir();
  await screen.findByRole("heading", { level: 1, name: "Quintal" });
  document.dispatchEvent(new Event("visibilitychange"));
  expect(await screen.findByRole("heading", { level: 1, name: "Varanda" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Planta 1 está bem" })).toBeInTheDocument();
});

it("a aba diz onde há sede, e o aviso leva até a planta", async () => {
  const longe = planta(6, { apelido: "Zami", estado: "sede", lugar: "cozinha" });
  vi.mocked(api.listarPlantas).mockResolvedValue([comSede, longe]);
  abrir();
  expect(await screen.findByRole("button", { name: "Cozinha, precisa de você" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Zami também está com sede" }));
  expect(screen.getByRole("heading", { level: 1, name: "Cozinha" })).toBeInTheDocument();
});

it("a aba do lugar atual vem para a vista ao trocar de página", async () => {
  const rolar = vi.fn();
  Element.prototype.scrollIntoView = rolar;
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1), planta(2, { lugar: "quintal" })]);
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Quintal" }));
  expect(rolar.mock.instances.at(-1)).toBe(screen.getByRole("button", { name: "Quintal" }));
  // @ts-expect-error: o jsdom não tem scrollIntoView
  delete Element.prototype.scrollIntoView;
});

it("planta de um lugar que esta tela não conhece aparece na varanda, não some", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1, { lugar: "sótão" as api.Lugar })]);
  abrir();
  expect(await screen.findByRole("heading", { level: 1, name: "Varanda" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Planta 1, está bem" })).toBeInTheDocument();
});

it("deslizar troca de lugar e para nas pontas", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1), planta(2, { lugar: "sala" })]);
  abrir();
  const titulo = await screen.findByRole("heading", { level: 1, name: "Varanda" });
  const deslizar = (de: number, ate: number) => {
    fireEvent.touchStart(titulo, { touches: [{ clientX: de }] });
    fireEvent.touchEnd(titulo, { changedTouches: [{ clientX: ate }] });
  };
  deslizar(100, 300);
  expect(titulo).toHaveTextContent("Varanda");
  deslizar(300, 100);
  expect(titulo).toHaveTextContent("Sala");
  deslizar(300, 100);
  expect(titulo).toHaveTextContent("Sala");
});

it("durante a pausa depois de anotar, o botão aparece desligado", async () => {
  vi.mocked(api.regar).mockResolvedValue(regada);
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Reguei" }));
  const desfazer = await screen.findByRole("button", { name: "Desfazer" });
  expect(desfazer).toBeDisabled();
  await waitFor(() => expect(desfazer).toBeEnabled());
});

it("planta guiada que venceu pede a checagem antes da rega", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1, { apelido: "Zami", modo: "guiado", estado: "checar" })]);
  abrir();
  expect(await screen.findByRole("heading", { name: "Zami espera uma checagem" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Checar a terra" })).toHaveAttribute("href", "/planta/1/checar");
  expect(screen.getByRole("button", { name: "Já reguei" })).toBeInTheDocument();
});

it("planta com água demais não oferece rega", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1, { apelido: "Zami", estado: "encharcada" })]);
  abrir();
  expect(await screen.findByRole("heading", { name: "Zami pode ter água demais" })).toBeInTheDocument();
  expect(screen.getByText(/Não regue por enquanto/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /[Rr]eguei/ })).not.toBeInTheDocument();
});

it("quem usa dias fixos também pode checar", async () => {
  abrir();
  expect(await screen.findByRole("link", { name: "Algo estranho?" })).toHaveAttribute("href", "/planta/2/checar");
});
