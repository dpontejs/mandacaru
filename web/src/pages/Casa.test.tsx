import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as api from "../api";
import Aviso from "./Aviso";
import Checagem from "./Checagem";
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
  modo: "simples",
  intervalo_dias: null,
  dias_semana: [0],
  proxima_em: "2026-12-28",
  estado: "bem",
  pode_desfazer: false,
  ...mais,
});
const jiboia = planta(1, { apelido: "Jiboia", estado: "sede", proxima_em: "2026-12-24" });
const zami = planta(2, { apelido: "Zami", lugar: "sala", estado: "sede", proxima_em: "2026-12-24" });

/** Janela de mentira: `redimensionar(false)` vira celular. */
let larga = true;
const ouvintes = new Set<() => void>();
function redimensionar(valor: boolean) {
  larga = valor;
  act(() => ouvintes.forEach((avisar) => avisar()));
}

beforeEach(() => {
  larga = true;
  ouvintes.clear();
  vi.stubGlobal("matchMedia", (consulta: string) => ({
    matches: consulta.includes("min-width") && larga,
    addEventListener: (_: string, f: () => void) => ouvintes.add(f),
    removeEventListener: (_: string, f: () => void) => ouvintes.delete(f),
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
          <Route path="/planta/:id/checar" element={<Checagem />} />
          <Route path="/aviso" element={<Aviso />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}
const quadro = async (nome: string) => within(await screen.findByRole("region", { name: nome }));
const gavetaDe = async (nome: string) => within(await screen.findByRole("dialog", { name: nome }));
const semGaveta = () => expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

it("mostra os quatro cômodos de uma vez, sem abas", async () => {
  abrir();
  for (const nome of ["Varanda", "Sala", "Cozinha", "Quintal"]) await quadro(nome);
  expect((await quadro("Sala")).getByRole("button", { name: "Zami, está com sede" })).toBeInTheDocument();
  expect(screen.queryByRole("navigation", { name: "Lugares da casa" })).not.toBeInTheDocument();
});

it("cômodo vazio convida a pôr uma planta ali", async () => {
  abrir();
  await userEvent.click((await quadro("Cozinha")).getByRole("link", { name: "Adicionar aqui" }));
  const gaveta = await gavetaDe("Nova planta");
  expect(gaveta.getByRole("heading", { name: "Nova planta" })).toBeInTheDocument();
  expect(gaveta.getByRole("button", { name: "Cozinha" })).toHaveAttribute("aria-pressed", "true");
  await quadro("Varanda"); // a casa continua na tela, mas sem receber cliques
  expect(screen.getByRole("main", { hidden: true })).toHaveAttribute("inert");
});

it("rega pela lista, e um clique duplo não rega a de baixo", async () => {
  vi.mocked(api.regar).mockImplementation(async (id) => ({
    ...(id === 1 ? jiboia : zami),
    estado: "bem",
    pode_desfazer: true,
    proxima_em: "2026-12-28",
  }));
  abrir();
  const lista = await quadro("Para hoje");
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
  const linhas = (await quadro("Próximos dias")).getAllByRole("listitem");
  expect(linhas.map((l) => l.textContent)).toEqual(["sex 25Hortelã", `seg 28${comprido}Lírio`]);
  await userEvent.click(within(linhas[0]).getByRole("button", { name: "Hortelã" }));
  expect(screen.getByRole("heading", { name: "Hortelã está bem" })).toBeInTheDocument();
});

it("ninguém com sede é dito com todas as letras", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1)]);
  abrir();
  expect(await (await quadro("Para hoje")).findByText("Ninguém precisa de você hoje.")).toBeInTheDocument();
});

it("mais de cinco no cômodo: setas dentro dele", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([1, 2, 3, 4, 5, 6].map((n) => planta(n)));
  abrir();
  const varanda = await quadro("Varanda");
  expect(varanda.queryByRole("button", { name: /Planta 6/ })).not.toBeInTheDocument();
  await userEvent.click(varanda.getByRole("button", { name: "Mais plantas em Varanda, 1 de 2" }));
  expect(varanda.getByRole("button", { name: "Planta 6, está bem" })).toBeInTheDocument();
});

it("editar abre ao lado, e salvar atualiza a casa e fecha", async () => {
  vi.mocked(api.editarPlanta).mockResolvedValue({ ...jiboia, lugar: "quintal" });
  abrir();
  await userEvent.click(await screen.findByRole("link", { name: "Editar" }));
  const gaveta = await gavetaDe("Editar planta");
  await userEvent.click(await gaveta.findByRole("button", { name: "Quintal" }));
  vi.mocked(api.listarPlantas).mockResolvedValue([{ ...jiboia, lugar: "quintal" }]);
  await userEvent.click(gaveta.getByRole("button", { name: "Salvar" }));
  expect(await (await quadro("Quintal")).findByRole("button", { name: /Jiboia/ })).toBeInTheDocument();
  await waitFor(semGaveta);
});

it("Esc fecha o que está ao lado", async () => {
  abrir("/planta/nova");
  expect(await screen.findByRole("dialog", { name: "Nova planta" })).toHaveFocus();
  await userEvent.keyboard("{Escape}");
  semGaveta();
});

it("Esc não joga fora o que já foi preenchido", async () => {
  abrir("/planta/nova");
  const gaveta = await gavetaDe("Nova planta");
  await userEvent.click(gaveta.getByRole("radio", { name: /Já sei os dias/ }));
  await userEvent.click(gaveta.getByRole("button", { name: "segunda" }));
  await userEvent.keyboard("{Escape}");
  expect(gaveta.getByRole("button", { name: "segunda" })).toHaveAttribute("aria-pressed", "true");
});

it("virar o tablet ou encolher a janela não apaga o que foi digitado", async () => {
  abrir("/planta/nova");
  await userEvent.type(await screen.findByLabelText(/Apelido/), "Rosa");
  redimensionar(false);
  semGaveta();
  expect(screen.getByLabelText(/Apelido/)).toHaveValue("Rosa");
  redimensionar(true);
  expect(screen.getByLabelText(/Apelido/)).toHaveValue("Rosa");
});

it("lista pedida antes da rega e que chega depois não desfaz o que está na tela", async () => {
  abrir();
  await screen.findByRole("button", { name: "Reguei Jiboia" });
  let chegar = (_: api.Planta[]) => {};
  const regada = { ...jiboia, estado: "bem", pode_desfazer: true, proxima_em: "2026-12-28" } as const;
  vi.mocked(api.listarPlantas)
    .mockReturnValueOnce(new Promise((r) => (chegar = r)))
    .mockResolvedValue([regada, zami]);
  vi.mocked(api.regar).mockResolvedValue(regada);
  document.dispatchEvent(new Event("visibilitychange"));
  await userEvent.click(screen.getByRole("button", { name: "Reguei Jiboia" }));
  await screen.findByRole("heading", { name: "Jiboia está bem" });
  await act(async () => chegar([jiboia, zami]));
  expect(screen.getByRole("heading", { name: "Jiboia está bem" })).toBeInTheDocument();
  expect(api.listarPlantas).toHaveBeenCalledTimes(3); // a resposta descartada é pedida de novo
});

it("planta apagada some na hora, mesmo que a lista nova demore", async () => {
  vi.mocked(api.apagarPlanta).mockResolvedValue(undefined);
  abrir("/planta/1");
  await userEvent.click(await screen.findByRole("button", { name: "Apagar planta" }));
  vi.mocked(api.listarPlantas).mockReturnValue(new Promise(() => {}));
  await userEvent.click(screen.getByRole("button", { name: "Apagar de vez" }));
  await waitFor(semGaveta);
  expect(screen.queryByRole("button", { name: /Jiboia/ })).not.toBeInTheDocument();
});

it("salvar que responde depois de a tela fechar não fecha a próxima", async () => {
  let responder = (_: api.Planta) => {};
  vi.mocked(api.editarPlanta).mockReturnValue(new Promise((r) => (responder = r)));
  abrir("/planta/1");
  await userEvent.click(await screen.findByRole("button", { name: "Salvar" }));
  await userEvent.click(screen.getByRole("link", { name: "Voltar ao jardim" }));
  await userEvent.click(screen.getByRole("link", { name: "Adicionar planta" }));
  await userEvent.type(await screen.findByLabelText(/Apelido/), "Rosa");
  await act(async () => responder({ ...jiboia, apelido: "Jiboia nova" }));
  expect(screen.getByLabelText(/Apelido/)).toHaveValue("Rosa");
  expect(screen.getByRole("button", { name: "Reguei Jiboia nova", hidden: true })).toBeInTheDocument();
});

it("cômodo com duas páginas abre onde há sede", async () => {
  const seis = [1, 2, 3, 4, 5].map((n) => planta(n + 10, { lugar: "sala" }));
  vi.mocked(api.listarPlantas).mockResolvedValue([jiboia, ...seis, zami]);
  abrir();
  expect(await (await quadro("Sala")).findByRole("button", { name: "Zami, está com sede" })).toBeInTheDocument();
});

it("quem espera checagem entra na lista do dia, com o atalho para checar", async () => {
  vi.mocked(api.listarPlantas).mockResolvedValue([planta(1, { apelido: "Zami", modo: "guiado", estado: "checar" })]);
  abrir();
  const link = (await quadro("Para hoje")).getByRole("link", { name: "Checar Zami" });
  expect(link).toHaveAttribute("href", "/planta/1/checar");
  expect(screen.queryByRole("button", { name: "Reguei Zami" })).not.toBeInTheDocument();
});

it("Esc fecha depois do resultado da checagem", async () => {
  vi.mocked(api.checar).mockResolvedValue({ veredito: "esperar", titulo: "Ainda não regue", porque: "x", planta: jiboia });
  abrir("/planta/1/checar");
  const gaveta = await gavetaDe("Checar a terra");
  await userEvent.click(await gaveta.findByRole("radio", { name: "Úmida" }));
  await userEvent.click(gaveta.getByRole("radio", { name: "Normais" }));
  await userEvent.click(gaveta.getByRole("button", { name: "Ver o que fazer" }));
  await gaveta.findByRole("heading", { name: "Ainda não regue" });
  await userEvent.keyboard("{Escape}");
  semGaveta();
});
