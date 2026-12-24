import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, useNavigate } from "react-router";
import { definirNavegacao } from "./api";
import Cadastro from "./pages/Cadastro";
import Entrar from "./pages/Entrar";
import "./theme.css";

/** Deixa o api.ts redirecionar pelo router, sem recarregar a página. */
function LigarNavegacao() {
  const navegar = useNavigate();
  useEffect(() => definirNavegacao((para) => navegar(para, { replace: true })), [navegar]);
  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <LigarNavegacao />
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/cadastro" element={<Cadastro />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
