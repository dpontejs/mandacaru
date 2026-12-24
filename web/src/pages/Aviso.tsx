import { useEffect, useState } from "react";
import { Link } from "react-router";
import { eu, mudarHora } from "../api";
import { ativarPush, desligarPush, estadoPush, type EstadoPush } from "../push";
import { Botao, Caixa, Campo, Erro } from "../ui";
import { mensagemDeErro } from "./Entrar";

const TEXTO: Record<EstadoPush, string> = {
  ativo: "O aviso está ligado neste aparelho. Ele chega uma vez por dia, só quando há planta com sede.",
  inativo: "Uma vez por dia, só quando há planta com sede, chega uma notificação com o nome delas.",
  bloqueado:
    "As notificações do Mandacaru estão bloqueadas. Libere nos ajustes do aparelho, em Notificações, e volte aqui.",
  instalar:
    "No iPhone, o aviso só funciona com o app instalado. No Safari, toque em Compartilhar e em “Adicionar à Tela de Início”. Depois abra o Mandacaru pelo ícone e volte aqui.",
  indisponivel: "Este navegador não recebe notificações. Abra o Mandacaru no celular para ligar o aviso.",
};

export default function Aviso() {
  const [push, setPush] = useState<{ estado: EstadoPush; chave: string | null } | null>(null);
  const [hora, setHora] = useState<number | null>(null);
  const [salva, setSalva] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vivo = true;
    Promise.all([eu(), estadoPush()])
      .then(([pessoa, estado]) => {
        if (!vivo) return;
        setHora(pessoa.hora_aviso);
        setPush(estado);
      })
      .catch((e) => vivo && setErro(mensagemDeErro(e)));
    return () => {
      vivo = false;
    };
  }, []);

  async function ligar(chave: string) {
    setEnviando(true);
    setErro(null);
    try {
      setPush({ chave, estado: await ativarPush(chave) });
    } catch {
      setErro("Não deu para ligar o aviso. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  async function desligar() {
    setEnviando(true);
    await desligarPush();
    setPush((p) => p && { ...p, estado: "inativo" });
    setEnviando(false);
  }

  async function escolherHora(nova: number) {
    const antes = hora;
    setHora(nova);
    setSalva(false);
    setErro(null);
    try {
      await mudarHora(nova);
      setSalva(true);
    } catch (e) {
      setHora(antes);
      setErro(mensagemDeErro(e));
    }
  }

  return (
    <main className="pagina">
      <Link className="pagina__voltar" to="/">
        Voltar ao jardim
      </Link>
      <Caixa>
        <h1>Aviso do dia</h1>
        {!push && !erro && <p>Olhando este aparelho…</p>}
        {push && (
          <div className="formulario">
            <p aria-live="polite">{TEXTO[push.estado]}</p>
            {push.estado === "inativo" && push.chave && (
              <Botao disabled={enviando} onClick={() => void ligar(push.chave!)}>
                {enviando ? "Ligando…" : "Ligar aviso"}
              </Botao>
            )}
            {push.estado === "ativo" && hora !== null && (
              <>
                <Campo rotulo="Hora do aviso">
                  <select value={hora} onChange={(e) => void escolherHora(Number(e.target.value))}>
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {h}h
                      </option>
                    ))}
                  </select>
                </Campo>
                {salva && <p role="status">Hora salva.</p>}
                <Botao secundario disabled={enviando} onClick={() => void desligar()}>
                  Desligar neste aparelho
                </Botao>
              </>
            )}
          </div>
        )}
        {erro && <Erro>{erro}</Erro>}
      </Caixa>
    </main>
  );
}
