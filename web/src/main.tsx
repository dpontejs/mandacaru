import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";
import { definirNavegacao } from "./api";
import Aviso from "./pages/Aviso";
import Cadastro from "./pages/Cadastro";
import Entrar from "./pages/Entrar";
import Jardim from "./pages/Jardim";
import PlantaForm from "./pages/PlantaForm";
import { registrarServiceWorker } from "./push";
import "./theme.css";

/** Deixa o api.ts redirecionar pelo router, sem recarregar a página, e abre cada tela do começo. */
function LigarNavegacao() {
  const navegar = useNavigate();
  useEffect(() => definirNavegacao((para) => navegar(para, { replace: true })), [navegar]);
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  return null;
}

registrarServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <LigarNavegacao />
      <Routes>
        <Route path="/" element={<Jardim />} />
        <Route path="/planta/nova" element={<PlantaForm key="nova" />} />
        <Route path="/planta/:id" element={<PlantaForm />} />
        <Route path="/aviso" element={<Aviso />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
