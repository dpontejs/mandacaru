import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import * as api from "../api";
import Checagem from "./Checagem";

vi.mock("../api", { spy: true });

const zami: api.Planta = {
  id: 7,
  apelido: "Zami",
  forma: "haste",
  especie: null,
  lugar: "sala",
  modo: "guiado",
  intervalo_dias: 7,
  dias_semana: [],
  proxima_em: "2026-12-24",
  estado: "checar",
  pode_desfazer: false,
};

beforeEach(() => {
  vi.mocked(api.listarPlantas).mockResolvedValue([zami]);
});

function abrir() {
  render(
    <MemoryRouter initialEntries={["/planta/7/checar"]}>
      <Routes>
        <Route path="/" element={<p>jardim</p>} />
        <Route path="/planta/:id/checar" element={<Checagem />} />
      </Routes>
    </MemoryRouter>,
  );
}
async function responder(terra: string, folhas: string) {
  await userEvent.click(await screen.findByRole("radio", { name: terra }));
  await userEvent.click(screen.getByRole("radio", { name: folhas }));
  await userEvent.click(screen.getByRole("button", { name: "Ver o que fazer" }));
}

it("terra úmida e folha murcha: não rega, e diz por quê e quando volta", async () => {
  vi.mocked(api.checar).mockResolvedValue({
    veredito: "esperar",
    titulo: "Não regue agora",
    porque: "Folha murcha com terra úmida pode ser água demais.",
    planta: { ...zami, estado: "encharcada", proxima_em: "2026-12-27", intervalo_dias: 9 },
  });
  abrir();
  await responder("Úmida", "Murchas");
  expect(api.checar).toHaveBeenCalledWith(7, { terra: "umida", folhas: "murchas" });
  expect(await screen.findByRole("heading", { name: "Não regue agora" })).toHaveFocus();
  expect(screen.getByText(/pode ser água demais/)).toBeInTheDocument();
  expect(screen.getByText(/domingo, 27 de dezembro/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reguei" })).not.toBeInTheDocument();
});

it("terra seca: manda regar e anota a rega dali mesmo", async () => {
  const planta = { ...zami, estado: "sede" } as const;
  vi.mocked(api.checar).mockResolvedValue({ veredito: "regar", titulo: "Regue hoje", porque: "A terra secou.", planta });
  vi.mocked(api.regar).mockResolvedValue({ ...planta, estado: "bem", pode_desfazer: true });
  abrir();
  await responder("Seca", "Normais");
  await userEvent.click(await screen.findByRole("button", { name: "Reguei" }));
  expect(api.regar).toHaveBeenCalledWith(7);
  expect(await screen.findByText("jardim")).toBeInTheDocument();
});

it("sem responder as duas perguntas, diz o que falta e não envia", async () => {
  vi.mocked(api.checar).mockClear();
  abrir();
  await userEvent.click(await screen.findByRole("radio", { name: "Seca" }));
  await userEvent.click(screen.getByRole("button", { name: "Ver o que fazer" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Diga como estão as folhas.");
  expect(api.checar).not.toHaveBeenCalled();
});

it("sem conexão, mantém as respostas para tentar de novo", async () => {
  vi.mocked(api.checar).mockRejectedValue(new TypeError("Failed to fetch"));
  abrir();
  await responder("Seca", "Normais");
  expect(await screen.findByRole("alert")).toHaveTextContent("Sem conexão com o servidor.");
  expect(screen.getByRole("radio", { name: "Seca" })).toBeChecked();
});

it("dá para mudar a resposta depois do resultado", async () => {
  vi.mocked(api.checar).mockResolvedValue({ veredito: "regar", titulo: "Regue hoje", porque: "x", planta: zami });
  abrir();
  await responder("Seca", "Normais");
  await userEvent.click(await screen.findByRole("button", { name: "Mudar as respostas" }));
  expect(screen.getByRole("radio", { name: "Seca" })).toBeChecked();
  expect(screen.getByRole("heading", { name: "Checar Zami" })).toHaveFocus();
  await responder("Encharcada", "Normais");
  expect(api.checar).toHaveBeenLastCalledWith(7, { terra: "encharcada", folhas: "normais" });
});

it("enquanto envia, as respostas não mudam", async () => {
  vi.mocked(api.checar).mockReturnValue(new Promise(() => {}));
  abrir();
  await responder("Seca", "Normais");
  expect(screen.getByRole("radio", { name: "Encharcada" })).toBeDisabled();
});

it("cacto e suculenta: palito até o fundo, nunca o dedo", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([{ ...zami, forma: "cacto" }]);
  abrir();
  expect(await screen.findByRole("group", { name: /palito de madeira até o fundo/ })).toBeInTheDocument();
  expect(screen.queryByText(/dedo/)).not.toBeInTheDocument();
});
