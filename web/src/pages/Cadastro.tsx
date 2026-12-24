import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, cadastrar } from "../api";
import { Botao, Campo, Erro } from "../ui";
import { mensagemDeErro, TelaDeEntrada } from "./Entrar";

export default function Cadastro() {
  const navegar = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [convite, setConvite] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setEnviando(true);
    setErro(null);
    setCampos({});
    try {
      await cadastrar(email, senha, convite);
      navegar("/", { replace: true });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 403) setErro("Convite inválido.");
      else if (status === 409) setErro("Esse e-mail já tem conta. Tente entrar.");
      else {
        if (e instanceof ApiError) setCampos(e.campos);
        setErro(mensagemDeErro(e));
      }
      setEnviando(false);
    }
  }

  return (
    <TelaDeEntrada titulo="Criar conta">
      <form className="formulario" onSubmit={enviar}>
        <Campo rotulo="E-mail" erro={campos.email}>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={"email" in campos}
          />
        </Campo>
        <Campo rotulo="Senha" dica="Pelo menos 8 caracteres" erro={campos.senha}>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            aria-invalid={"senha" in campos}
          />
        </Campo>
        <Campo rotulo="Código de convite">
          <input
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={convite}
            onChange={(e) => setConvite(e.target.value)}
          />
        </Campo>
        {erro && <Erro>{erro}</Erro>}
        <Botao type="submit" disabled={enviando}>
          {enviando ? "Criando…" : "Criar conta"}
        </Botao>
      </form>
      <p className="entrada__troca">
        Já tem conta? <Link to="/entrar">Entrar</Link>
      </p>
    </TelaDeEntrada>
  );
}
