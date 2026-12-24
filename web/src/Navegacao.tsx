import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { definirNavegacao } from "./api";
import { LARGO } from "./largo";

/** Deixa o api.ts redirecionar pelo router, sem recarregar a página, e abre cada tela do começo. */
export default function Navegacao() {
  const navegar = useNavigate();
  useEffect(() => definirNavegacao((para) => navegar(para, { replace: true })), [navegar]);
  const { pathname } = useLocation();
  useEffect(() => {
    // Com chaves: no Chrome recente scrollTo devolve uma promessa, e o React a chamaria como limpeza.
    // Na tela larga as telas abrem numa gaveta: rolar tiraria a casa do lugar.
    if (!window.matchMedia?.(LARGO).matches) window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
