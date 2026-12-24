import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, it, vi } from "vitest";
import * as api from "../api";
import PlantaForm from "./PlantaForm";

vi.mock("../api", { spy: true });

const jiboia: api.Planta = {
  id: 7,
  apelido: "Jiboia da sala",
  forma: "pendente",
  especie: "Jiboia",
  lugar: "varanda",
  modo: "simples",
  intervalo_dias: null,
  dias_semana: [0, 3],
  proxima_em: "2026-12-28",
  estado: "bem",
  pode_desfazer: false,
};

function abrir(rota: string) {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/" element={<p>jardim</p>} />
        <Route path="/planta/nova" element={<PlantaForm />} />
        <Route path="/planta/:id" element={<PlantaForm />} />
      </Routes>
    </MemoryRouter>,
  );
}
const clicar = (papel: "button" | "radio", nome: string | RegExp) =>
  userEvent.click(screen.getByRole(papel, { name: nome }));

it("o nome escolhe a forma e vira o apelido", async () => {
  vi.mocked(api.criarPlanta).mockResolvedValue(jiboia);
  abrir("/planta/nova");
  await userEvent.type(screen.getByLabelText(/Nome da planta/), "Zamioculca");
  expect(screen.getByRole("radio", { name: /Haste com folhinhas/ })).toBeChecked();
  await clicar("radio", /Já sei os dias/);
  await clicar("button", "segunda");
  await clicar("button", "quinta");
  await clicar("button", "Colocar na varanda");
  expect(await screen.findByText("jardim")).toBeInTheDocument();
  expect(api.criarPlanta).toHaveBeenCalledWith({
    apelido: "Zamioculca",
    especie: "Zamioculca",
    forma: "haste",
    lugar: "varanda",
    modo: "simples",
    dias_semana: [0, 3],
    ultima_rega: null,
  });
});

it("sem saber o nome, usa a forma escolhida e o app guia a rega", async () => {
  vi.mocked(api.criarPlanta).mockResolvedValue(jiboia);
  abrir("/planta/nova");
  await clicar("radio", /Cacto/);
  await clicar("button", "Colocar na varanda");
  await waitFor(() =>
    expect(api.criarPlanta).toHaveBeenCalledWith(
      expect.objectContaining({ apelido: "Cacto", especie: null, forma: "cacto", modo: "guiado" }),
    ),
  );
});

it("a planta nova começa no lugar que estava aberto", async () => {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/planta/nova", state: { lugar: "cozinha" } }]}>
      <PlantaForm />
    </MemoryRouter>,
  );
  expect(screen.getByRole("button", { name: "Cozinha" })).toHaveAttribute("aria-pressed", "true");
});

it("sem forma e sem dia, mostra o erro em cada campo e não envia", async () => {
  abrir("/planta/nova");
  await clicar("radio", /Já sei os dias/);
  await clicar("button", "Colocar na varanda");
  expect(screen.getByText("Escolha a planta mais parecida.")).toBeInTheDocument();
  expect(screen.getByText("Marque pelo menos um dia.")).toBeInTheDocument();
  expect(api.criarPlanta).not.toHaveBeenCalled();
});

it("editar carrega os dados e salva sem a última rega", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([jiboia]);
  vi.mocked(api.editarPlanta).mockResolvedValue(jiboia);
  abrir("/planta/7");
  const apelido = await screen.findByLabelText(/Apelido/);
  expect(apelido).toHaveValue("Jiboia da sala");
  expect(screen.queryByText(/última vez/)).not.toBeInTheDocument();
  await userEvent.clear(apelido);
  await userEvent.type(apelido, "Bia");
  await clicar("button", "Quintal");
  await clicar("button", "Salvar");
  await waitFor(() =>
    expect(api.editarPlanta).toHaveBeenCalledWith(7, {
      apelido: "Bia",
      especie: "Jiboia",
      forma: "pendente",
      lugar: "quintal",
      modo: "simples",
      dias_semana: [0, 3],
    }),
  );
});

it("editar no modo guiado não apaga os dias fixos guardados", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([{ ...jiboia, modo: "guiado", intervalo_dias: 7 }]);
  vi.mocked(api.editarPlanta).mockClear().mockResolvedValue(jiboia);
  abrir("/planta/7");
  await userEvent.click(await screen.findByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(api.editarPlanta).toHaveBeenCalled());
  expect(vi.mocked(api.editarPlanta).mock.calls[0][1]).not.toHaveProperty("dias_semana");
});

it("apagar pede confirmação", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([jiboia]);
  vi.mocked(api.apagarPlanta).mockResolvedValue(undefined);
  abrir("/planta/7");
  await userEvent.click(await screen.findByRole("button", { name: "Apagar planta" }));
  expect(api.apagarPlanta).not.toHaveBeenCalled();
  await clicar("button", "Apagar de vez");
  expect(await screen.findByText("jardim")).toBeInTheDocument();
  expect(api.apagarPlanta).toHaveBeenCalledWith(7);
});
