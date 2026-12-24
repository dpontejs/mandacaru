import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, entrar } from "../api";
import { Botao, Caixa, Campo, Erro } from "../ui";

/** Moldura das telas sem sessão (entrar e cadastro). */
export function TelaDeEntrada({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="entrada">
      <h1 className="entrada__nome">Mandacaru</h1>
      <p className="entrada__lema">Suas plantas avisam quando têm sede.</p>
      <Caixa>
        <h2>{titulo}</h2>
        {children}
      </Caixa>
    </main>
  );
}

/** Mensagem comum às duas telas para o que não é erro de preenchimento. */
export function mensagemDeErro(e: unknown): string {
  if (!(e instanceof ApiError)) return "Sem conexão com o servidor. Tente de novo.";
  if (e.status === 429) return "Muitas tentativas. Espere 10 minutos e tente de novo.";
  if (e.status === 404) return "Essa planta não existe mais. Volte ao jardim.";
  if (e.status === 422) return "Confira os campos marcados.";
  return "O servidor falhou. Tente de novo daqui a pouco.";
}

export default function Entrar() {
  const navegar = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await entrar(email, senha);
      navegar("/", { replace: true });
    } catch (e) {
      const recusado = e instanceof ApiError && e.status === 401;
      setErro(recusado ? "E-mail ou senha não conferem." : mensagemDeErro(e));
      setEnviando(false);
    }
  }

  return (
    <TelaDeEntrada titulo="Entrar">
      <form className="formulario" onSubmit={enviar}>
        <Campo rotulo="E-mail">
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Campo>
        <Campo rotulo="Senha">
          <input
            type="password"
            autoComplete="current-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </Campo>
        {erro && <Erro>{erro}</Erro>}
        <Botao type="submit" disabled={enviando}>
          {enviando ? "Entrando…" : "Entrar"}
        </Botao>
      </form>
      <p className="entrada__troca">
        Tem um convite? <Link to="/cadastro">Criar conta</Link>
      </p>
    </TelaDeEntrada>
  );
}
