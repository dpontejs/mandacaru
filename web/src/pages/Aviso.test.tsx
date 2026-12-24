import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import * as api from "../api";
import * as push from "../push";
import Aviso from "./Aviso";

vi.mock("../api", { spy: true });
vi.mock("../push", { spy: true });

beforeEach(() => {
  vi.mocked(api.eu).mockResolvedValue({ email: "a@x.com", hora_aviso: 8 });
});

function abrir(estado: push.EstadoPush) {
  vi.mocked(push.estadoPush).mockResolvedValue({ estado, chave: "AAAA" });
  render(
    <MemoryRouter>
      <Aviso />
    </MemoryRouter>,
  );
}

it("liga o aviso e mostra a hora", async () => {
  vi.mocked(push.ativarPush).mockResolvedValue("ativo");
  abrir("inativo");
  await userEvent.click(await screen.findByRole("button", { name: "Ligar aviso" }));
  expect(await screen.findByText(/O aviso está ligado neste aparelho/)).toBeInTheDocument();
  expect(screen.getByLabelText("Hora do aviso")).toHaveValue("8");
});

it("muda a hora", async () => {
  vi.mocked(api.mudarHora).mockResolvedValue({ hora: 19 });
  abrir("ativo");
  await userEvent.selectOptions(await screen.findByLabelText("Hora do aviso"), "19");
  expect(api.mudarHora).toHaveBeenCalledWith(19);
  expect(await screen.findByText("Hora salva.")).toBeInTheDocument();
});

it("se a hora não salva, volta para a anterior e avisa", async () => {
  vi.mocked(api.mudarHora).mockRejectedValue(new TypeError("Failed to fetch"));
  abrir("ativo");
  await userEvent.selectOptions(await screen.findByLabelText("Hora do aviso"), "19");
  expect(await screen.findByRole("alert")).toHaveTextContent("Sem conexão com o servidor.");
  expect(screen.getByLabelText("Hora do aviso")).toHaveValue("8");
});

it("desliga", async () => {
  vi.mocked(push.desligarPush).mockResolvedValue(undefined);
  abrir("ativo");
  await screen.findByLabelText("Hora do aviso");
  vi.mocked(push.estadoPush).mockResolvedValue({ estado: "inativo", chave: "AAAA" });
  await userEvent.click(await screen.findByRole("button", { name: "Desligar neste aparelho" }));
  expect(await screen.findByRole("button", { name: "Ligar aviso" })).toBeInTheDocument();
});

it("no iPhone fora do app, ensina a instalar", async () => {
  abrir("instalar");
  expect(await screen.findByText(/Adicionar à Tela de Início/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Ligar aviso" })).not.toBeInTheDocument();
});

it("bloqueado, diz onde liberar", async () => {
  abrir("bloqueado");
  expect(await screen.findByText(/ajustes do aparelho/)).toBeInTheDocument();
});

it("falha ao ligar mostra o erro e deixa tentar de novo", async () => {
  vi.mocked(push.ativarPush).mockRejectedValue(new Error("service worker não registrou"));
  abrir("inativo");
  await userEvent.click(await screen.findByRole("button", { name: "Ligar aviso" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para ligar o aviso. Tente de novo.");
  expect(screen.getByRole("button", { name: "Ligar aviso" })).toBeEnabled();
});

it("a hora pode ser escolhida antes de ligar", async () => {
  abrir("inativo");
  expect(await screen.findByLabelText("Hora do aviso")).toHaveValue("8");
});

it("ao voltar dos ajustes do aparelho, olha de novo", async () => {
  abrir("bloqueado");
  await screen.findByText(/ajustes do aparelho/);
  vi.mocked(push.estadoPush).mockResolvedValue({ estado: "inativo", chave: "AAAA" });
  document.dispatchEvent(new Event("visibilitychange"));
  expect(await screen.findByRole("button", { name: "Ligar aviso" })).toBeInTheDocument();
});
