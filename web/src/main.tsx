import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import Navegacao from "./Navegacao";
import Aviso from "./pages/Aviso";
import Cadastro from "./pages/Cadastro";
import Checagem from "./pages/Checagem";
import Entrar from "./pages/Entrar";
import Jardim from "./pages/Jardim";
import PlantaForm from "./pages/PlantaForm";
import { registrarServiceWorker } from "./push";
import "./theme.css";

registrarServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Navegacao />
      <Routes>
        <Route element={<Jardim />}>
          <Route path="/" />
          <Route path="/planta/nova" element={<PlantaForm />} />
          <Route path="/planta/:id" element={<PlantaForm />} />
          <Route path="/planta/:id/checar" element={<Checagem />} />
          <Route path="/aviso" element={<Aviso />} />
        </Route>
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
