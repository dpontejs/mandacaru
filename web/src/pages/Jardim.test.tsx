import { render, screen, waitFor, within } from "@testing-library/react";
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
  dias_semana: [0, 3],
  proxima_em: "2026-12-28",
  estado: "bem",
  pode_desfazer: false,
  ...mais,
});
const comSede = planta(2, { apelido: "Jiboia", estado: "sede", proxima_em: "2026-12-24" });
const regada = { ...comSede, estado: "bem", proxima_em: "2026-12-28", pode_desfazer: true } as const;

beforeEach(() => {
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

it("a sexta planta fica na segunda varanda", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([1, 2, 3, 4, 5, 6].map((n) => planta(n)));
  abrir();
  expect(await screen.findByText("Varanda 1 de 2")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Planta 6/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Próxima varanda" }));
  expect(screen.getByText("Varanda 2 de 2")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Planta 6 está bem" })).toBeInTheDocument();
});

it("se a planta da segunda varanda some, volta para a primeira", async () => {
  const seis = [1, 2, 3, 4, 5, 6].map((n) => planta(n, n === 6 ? { estado: "sede" } : {}));
  vi.mocked(api.listarPlantas).mockResolvedValueOnce(seis).mockResolvedValue(seis.slice(0, 5));
  abrir();
  await screen.findByText("Varanda 2 de 2");
  document.dispatchEvent(new Event("visibilitychange"));
  await waitFor(() => expect(screen.queryByText(/Varanda/)).not.toBeInTheDocument());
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

it("avisa de outra planta com sede, mesmo em outra varanda", async () => {
  const outras = [3, 4, 5].map((n) => planta(n));
  const longe = planta(6, { apelido: "Zami", estado: "sede" });
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1), comSede, ...outras, longe]);
  abrir();
  await userEvent.click(await screen.findByRole("button", { name: "Zami também está com sede" }));
  expect(screen.getByText("Varanda 2 de 2")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Zami está com sede" })).toBeInTheDocument();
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
