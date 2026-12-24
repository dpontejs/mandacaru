import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as api from "../api";
import Aviso from "./Aviso";
import Jardim from "./Jardim";
import PlantaForm from "./PlantaForm";

vi.mock("../api", { spy: true });
vi.mock("../push", { spy: true });

const planta = (id: number, mais: Partial<api.Planta> = {}): api.Planta => ({
  id,
  apelido: `Planta ${id}`,
  forma: "pendente",
  especie: null,
  lugar: "varanda",
  dias_semana: [0],
  proxima_em: "2026-12-28",
  estado: "bem",
  pode_desfazer: false,
  ...mais,
});
const jiboia = planta(1, { apelido: "Jiboia", estado: "sede", proxima_em: "2026-12-24" });
const zami = planta(2, { apelido: "Zami", lugar: "sala", estado: "sede", proxima_em: "2026-12-24" });

beforeEach(() => {
  vi.stubGlobal("matchMedia", (consulta: string) => ({
    matches: consulta.includes("min-width"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.mocked(api.listarPlantas).mockResolvedValue([jiboia, zami, planta(3, { apelido: "Lírio" })]);
});
afterEach(() => vi.mocked(api.regar).mockReset());

function abrir(rota = "/") {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route element={<Jardim />}>
          <Route path="/" />
          <Route path="/planta/nova" element={<PlantaForm />} />
          <Route path="/planta/:id" element={<PlantaForm />} />
          <Route path="/aviso" element={<Aviso />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}
const quadro = async (nome: string) => within(await screen.findByRole("region", { name: nome }));

it("mostra os quatro cômodos de uma vez, sem abas", async () => {
  abrir();
  for (const nome of ["Varanda", "Sala", "Cozinha", "Quintal"]) await quadro(nome);
  expect((await quadro("Sala")).getByRole("button", { name: "Zami, está com sede" })).toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Lugares da casa" })).not.toBeInTheDocument();
});

it("cômodo vazio convida a pôr uma planta ali", async () => {
  abrir();
  await userEvent.click((await quadro("Cozinha")).getByRole("link", { name: "Adicionar aqui" }));
  const gaveta = await quadro("Ao lado do jardim");
  expect(gaveta.getByRole("heading", { name: "Nova planta" })).toBeInTheDocument();
  expect(gaveta.getByRole("button", { name: "Cozinha" })).toHaveAttribute("aria-pressed", "true");
  await quadro("Varanda"); // a casa continua na tela
});

it("rega pela lista, e um clique duplo não rega a de baixo", async () => {
  vi.mocked(api.regar).mockImplementation(async (id) => ({
    ...(id === 1 ? jiboia : zami),
    estado: "bem",
    pode_desfazer: true,
    proxima_em: "2026-12-28",
  }));
  abrir();
  const lista = await quadro("Com sede hoje");
  await userEvent.click(await lista.findByRole("button", { name: "Reguei Jiboia" }));
  await userEvent.click(await lista.findByRole("button", { name: "Reguei Zami" }));
  expect(api.regar).toHaveBeenCalledTimes(1);
  expect(lista.queryByText("Jiboia")).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Jiboia está bem" })).toBeInTheDocument();
});

it("próximas regas: uma linha por dia, com os nomes inteiros, sem quem já está com sede", async () => {
  const comprido = "Costela-de-adão que era da minha avó Lu";
  vi.mocked(api.listarPlantas).mockResolvedValue([
    planta(4, { apelido: comprido }),
    planta(5, { apelido: "Hortelã", proxima_em: "2026-12-25", lugar: "cozinha" }),
    jiboia,
    planta(6, { apelido: "Lírio" }),
  ]);
  abrir();
  const linhas = (await quadro("Próximas regas")).getAllByRole("listitem");
  expect(linhas.map((l) => l.textContent)).toEqual(["sex 25Hortelã", `seg 28${comprido}Lírio`]);
  await userEvent.click(within(linhas[0]).getByRole("button", { name: "Hortelã" }));
  expect(screen.getByRole("heading", { name: "Hortelã está bem" })).toBeInTheDocument();
});

it("ninguém com sede é dito com todas as letras", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1)]);
  abrir();
  expect(await (await quadro("Com sede hoje")).findByText("Ninguém com sede hoje.")).toBeInTheDocument();
});

it("mais de cinco no cômodo: setas dentro dele", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([1, 2, 3, 4, 5, 6].map((n) => planta(n)));
  abrir();
  const varanda = await quadro("Varanda");
  expect(varanda.queryByRole("button", { name: /Planta 6/ })).not.toBeInTheDocument();
  await userEvent.click(varanda.getByRole("button", { name: "Mais plantas em Varanda" }));
  expect(varanda.getByRole("button", { name: "Planta 6, está bem" })).toBeInTheDocument();
});

it("editar abre ao lado, e salvar atualiza a casa e fecha", async () => {
  vi.mocked(api.editarPlanta).mockResolvedValue({ ...jiboia, lugar: "quintal" });
  abrir();
  await userEvent.click(await screen.findByRole("link", { name: "Editar" }));
  const gaveta = await quadro("Ao lado do jardim");
  await userEvent.click(await gaveta.findByRole("button", { name: "Quintal" }));
  vi.mocked(api.listarPlantas).mockResolvedValue([{ ...jiboia, lugar: "quintal" }]);
  await userEvent.click(gaveta.getByRole("button", { name: "Salvar" }));
  expect(await (await quadro("Quintal")).findByRole("button", { name: /Jiboia/ })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Ao lado do jardim" })).not.toBeInTheDocument();
});

it("Esc fecha o que está ao lado", async () => {
  abrir("/planta/nova");
  await quadro("Ao lado do jardim");
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("region", { name: "Ao lado do jardim" })).not.toBeInTheDocument();
});
