import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router";
import {
  ApiError,
  checar,
  listarPlantas,
  regar,
  type Checagem as Resultado,
  type Folhas,
  type Planta,
  type Terra,
} from "../api";
import { Miniatura } from "../arte/Telas";
import { porExtenso } from "../datas";
import { Botao, Caixa, Erro, Escolha } from "../ui";
import { mensagemDeErro } from "./Entrar";
import type { Mudancas } from "./Jardim";

const TERRA = [
  ["seca", "Seca"],
  ["umida", "Úmida"],
  ["encharcada", "Encharcada"],
] as const;
/** Cacto e suculenta: a terra de cima seca muito antes do fundo, então o dedo enganaria. */
const PALITO = [
  ["seca", "Seco e limpo"],
  ["umida", "Úmido"],
  ["encharcada", "Encharcado"],
] as const;
const FOLHAS = [
  ["normais", "Normais"],
  ["murchas", "Murchas"],
  ["amarelas", "Amarelas"],
] as const;
const CORPO = [
  ["normais", "Firme"],
  ["murchas", "Murcha ou enrugada"],
  ["amarelas", "Amarelada"],
] as const;

export default function Checagem() {
  const navegar = useNavigate();
  const jardim = useOutletContext<Mudancas | undefined>();
  const id = Number(useParams().id);
  const [planta, setPlanta] = useState<Planta | null>(null);
  const [terra, setTerra] = useState<Terra | null>(null);
  const [folhas, setFolhas] = useState<Folhas | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [falta, setFalta] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const naTela = useRef(false);

  useEffect(() => {
    naTela.current = true;
    listarPlantas()
      .then((plantas) => {
        if (!naTela.current) return;
        const p = plantas.find((x) => x.id === id);
        if (p) setPlanta(p);
        else navegar("/", { replace: true });
      })
      .catch((e) => naTela.current && setErro(mensagemDeErro(e)));
    return () => {
      naTela.current = false;
    };
  }, [id, navegar]);

  // Perguntas e resultado se revezam na mesma tela: quem usa teclado ou leitor de tela vai junto.
  const jaRespondeu = useRef(false);
  useEffect(() => {
    if (resultado) jaRespondeu.current = true;
    if (jaRespondeu.current) titulo.current?.focus();
  }, [resultado]);

  async function executar(acao: () => Promise<void>) {
    setEnviando(true);
    setErro(null);
    try {
      await acao();
    } catch (e) {
      if (!naTela.current) return;
      if (e instanceof ApiError && e.status === 404) navegar("/", { replace: true });
      else setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  function perguntar(ev: FormEvent) {
    ev.preventDefault();
    if (!terra || !folhas) return setFalta(true);
    void executar(async () => {
      const r = await checar(id, { terra, folhas });
      jardim?.salvou(r.planta);
      setResultado(r);
    });
  }

  const anotarRega = () =>
    executar(async () => {
      const regada = await regar(id);
      jardim?.salvou(regada);
      if (naTela.current) navegar("/", { replace: true, state: { planta: id } });
    });

  const palito = planta?.forma === "cacto" || planta?.forma === "suculenta";

  return (
    <div className="pagina">
      <Link className="pagina__voltar" to="/" state={{ planta: id }}>
        Voltar ao jardim
      </Link>
      <Caixa>
        {!planta && !erro && <p>Buscando a planta…</p>}
        {planta && !resultado && (
          <>
            <h1 ref={titulo} tabIndex={-1}>
              Checar {planta.apelido}
            </h1>
            <form className="formulario" onSubmit={perguntar}>
              <Escolha
                {...(palito
                  ? {
                      pergunta: "Espete um palito de madeira até o fundo do vaso. Como ele sai?",
                      dica: "Terra úmida gruda no palito ou o escurece.",
                      opcoes: PALITO,
                    }
                  : { pergunta: "Enfie o dedo de 3 a 5 cm na terra. Como ela está?", opcoes: TERRA })}
                desligada={enviando}
                valor={terra}
                mudar={setTerra}
                erro={falta && !terra ? "Diga como está a terra." : undefined}
              />
              <Escolha
                pergunta={palito ? "E a planta, como está?" : "E as folhas?"}
                opcoes={palito ? CORPO : FOLHAS}
                desligada={enviando}
                valor={folhas}
                mudar={setFolhas}
                erro={falta && !folhas ? "Diga como estão as folhas." : undefined}
              />
              <Botao type="submit" disabled={enviando}>
                {enviando ? "Pensando…" : "Ver o que fazer"}
              </Botao>
            </form>
          </>
        )}
        {resultado && (
          <div className="veredito">
            <h1 ref={titulo} tabIndex={-1}>
              {resultado.titulo}
            </h1>
            <div className="retrato">
              <Miniatura forma={resultado.planta.forma} estado={resultado.planta.estado} />
            </div>
            <p>{resultado.porque}</p>
            {resultado.veredito === "esperar" && (
              <p>
                <strong>
                  {/* Nos dias fixos, terra úmida e planta firme só pulam para o próximo dia marcado. */}
                  {resultado.planta.modo === "simples" && resultado.planta.estado === "bem"
                    ? "Próxima rega"
                    : "Volto a perguntar"}
                  : {porExtenso(resultado.planta.proxima_em)}.
                </strong>
              </p>
            )}
            <div className="acoes">
              {resultado.veredito === "regar" ? (
                <Botao disabled={enviando} onClick={() => void anotarRega()}>
                  Reguei
                </Botao>
              ) : (
                <Link className="botao" to="/" state={{ planta: id }}>
                  Entendi
                </Link>
              )}
              <Botao secundario disabled={enviando} onClick={() => setResultado(null)}>
                Mudar as respostas
              </Botao>
            </div>
          </div>
        )}
        {erro && <Erro>{erro}</Erro>}
      </Caixa>
    </div>
  );
}
