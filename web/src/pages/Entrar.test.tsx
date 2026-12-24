import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, it, vi } from "vitest";
import { definirNavegacao, listarPlantas } from "../api";
import Cadastro from "./Cadastro";
import Entrar from "./Entrar";

const responder = (status: number, corpo: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(corpo), { status })));

function abrir(rota: string) {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/" element={<p>jardim</p>} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/cadastro" element={<Cadastro />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function preencher(convite?: string) {
  await userEvent.type(screen.getByLabelText("E-mail"), "a@x.com");
  await userEvent.type(screen.getByLabelText(/^Senha/), "senha-forte-1");
  if (convite) await userEvent.type(screen.getByLabelText("Código de convite"), convite);
}

it("login errado mostra a mensagem e mantém o e-mail", async () => {
  responder(401, { detail: "credenciais_invalidas" });
  abrir("/entrar");
  await preencher();
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha não conferem.");
  expect(screen.getByLabelText("E-mail")).toHaveValue("a@x.com");
});

it("login certo abre o jardim", async () => {
  responder(200, { email: "a@x.com" });
  abrir("/entrar");
  await preencher();
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByText("jardim")).toBeInTheDocument();
});

it("cadastro mostra erro de convite", async () => {
  responder(403, { detail: "convite_invalido" });
  abrir("/cadastro");
  await preencher("errado");
  await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Convite inválido.");
});

it("sem rede, avisa em vez de travar", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
  abrir("/entrar");
  await preencher();
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Sem conexão com o servidor.");
});

it("401 fora do login navega para /entrar", async () => {
  responder(401, { detail: "nao_autenticado" });
  const navegar = vi.fn();
  definirNavegacao(navegar);
  await expect(listarPlantas()).rejects.toThrow();
  expect(navegar).toHaveBeenCalledWith("/entrar");
});
