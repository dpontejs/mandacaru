import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { expect, it, vi } from "vitest";
import Navegacao from "./Navegacao";

it("trocar de tela abre do começo, mesmo onde scrollTo devolve uma promessa", async () => {
  // Chrome recente: o retorno viraria a limpeza do efeito e derrubaria o app inteiro.
  const rolar = vi.fn(() => Promise.resolve());
  vi.stubGlobal("scrollTo", rolar);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  render(
    <MemoryRouter>
      <Navegacao />
      <Routes>
        <Route path="/" element={<Link to="/outra">ir</Link>} />
        <Route path="/outra" element={<p>outra tela</p>} />
      </Routes>
    </MemoryRouter>,
  );
  rolar.mockClear();
  await userEvent.click(screen.getByRole("link", { name: "ir" }));
  expect(screen.getByText("outra tela")).toBeInTheDocument();
  expect(rolar).toHaveBeenCalledWith(0, 0);
});
