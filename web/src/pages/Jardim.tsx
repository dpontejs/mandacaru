import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ApiError, desfazerRega, listarPlantas, regar, sair, type Planta } from "../api";
import { ALTURA, LARGURA, POR_CENA, POSICOES } from "../arte/cena";
import { alturaDoVaso } from "../arte/pixel";
import { Cena } from "../arte/Telas";
import { diaAtras, porExtenso } from "../datas";
import { desligarPush, estadoPush, soltarAparelho } from "../push";
import { Botao, Caixa, Erro } from "../ui";

const ESTADO = { bem: "está bem", sede: "está com sede" };

/** Depois de anotar, "Desfazer" aparece onde estava "Reguei": um toque duplo não pode cair nele. */
const PAUSA_MS = 600;

function fala(p: Planta): string {
  if (p.estado === "sede")
    return "É dia de rega. Se a terra estiver seca, molhe até a água sair pelo furo do vaso.";
  const proxima = `Próxima rega: ${porExtenso(p.proxima_em)}.`;
  return p.pode_desfazer ? `Rega anotada. ${proxima}` : proxima;
}

export default function Jardim() {
  const navegar = useNavigate();
  const { state } = useLocation() as { state: { planta?: number } | null };
  const [plantas, setPlantas] = useState<Planta[] | null>(null);
  const [escolhida, setEscolhida] = useState<number | undefined>(state?.planta);
  const [semConexao, setSemConexao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [avisoDesligado, setAvisoDesligado] = useState(false);
  const toque = useRef(0);
  const anotadaEm = useRef(0);
  const titulo = useRef<HTMLHeadingElement>(null);

  const carregar = useCallback(async () => {
    try {
      setPlantas(await listarPlantas());
      setSemConexao(false);
    } catch (e) {
      // 401 já está levando para /entrar.
      if (!(e instanceof ApiError && e.status === 401)) setSemConexao(true);
    }
  }, []);

  useEffect(() => {
    void carregar();
    // O app instalado fica aberto de um dia para o outro: ao voltar, a sede de hoje precisa aparecer.
    const aoVoltar = () => document.visibilityState === "visible" && void carregar();
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("online", aoVoltar);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("online", aoVoltar);
    };
  }, [carregar]);

  const olharAviso = useCallback(
    () =>
      estadoPush()
        .then(({ estado }) => setAvisoDesligado(estado === "inativo" || estado === "instalar"))
        .catch(() => {}),
    [],
  );
  useEffect(() => void olharAviso(), [olharAviso]);

  const lista = plantas ?? [];
  // Sem escolha, ou se a escolhida sumiu, fala a primeira com sede. A varanda sai da planta, então nunca
  // fica numa varanda vazia.
  const planta = lista.find((p) => p.id === escolhida) ?? lista.find((p) => p.estado === "sede") ?? lista[0];
  const indice = planta ? lista.indexOf(planta) : 0;
  const outraComSede = lista.find((p) => p.estado === "sede" && p !== planta);
  const varanda = Math.floor(indice / POR_CENA);
  const varandas = Math.ceil(lista.length / POR_CENA);
  const naVaranda = lista.slice(varanda * POR_CENA, (varanda + 1) * POR_CENA);

  function escolher(p: Planta) {
    setEscolhida(p.id);
    setErro(null);
    anotadaEm.current = 0;
  }

  function irPara(v: number) {
    if (v >= 0 && v < varandas) escolher(lista[v * POR_CENA]);
  }

  async function anotar(acao: (id: number) => Promise<Planta>, id: number) {
    if (Date.now() - anotadaEm.current < PAUSA_MS) return;
    setEnviando(true);
    setErro(null);
    setEscolhida(id);
    try {
      const nova = await acao(id);
      setPlantas((antes) => antes && antes.map((p) => (p.id === id ? nova : p)));
      anotadaEm.current = Date.now();
      // O botão tocado some; sem isto, quem usa teclado ou leitor de tela voltaria ao começo da página.
      titulo.current?.focus();
    } catch (e) {
      // Apagada em outro aparelho, ou "Desfazer" que ficou na tela depois da meia-noite.
      const mudou = e instanceof ApiError && (e.status === 404 || e.status === 409);
      if (mudou) await carregar();
      setErro(mudou ? "O jardim mudou desde a última vez. Já atualizei." : "Não deu para anotar. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  async function encerrar() {
    try {
      // Nesta ordem: soltar precisa da sessão, e se sair falhar o aviso ainda pode ser religado sozinho.
      await soltarAparelho();
      await sair();
      await desligarPush();
      navegar("/entrar", { replace: true });
    } catch {
      void olharAviso();
      setErro("Não deu para sair. Tente de novo.");
    }
  }

  return (
    <main className="jardim">
      <div
        className="cena"
        onTouchStart={(e) => (toque.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - toque.current;
          if (Math.abs(dx) > 50) irPara(varanda + (dx < 0 ? 1 : -1));
        }}
      >
        <div className="cena__quadro">
          <Cena plantas={naVaranda} selecionada={planta ? indice % POR_CENA : null} />
          {naVaranda.map((p, i) => {
            const { x, y, escala } = POSICOES[i];
            const topo = y - 74 * escala;
            return (
              <button
                key={p.id}
                type="button"
                className="cena__planta"
                aria-label={`${p.apelido}, ${ESTADO[p.estado]}`}
                aria-pressed={p === planta}
                onClick={() => escolher(p)}
                style={{
                  left: `${((x - 19) / LARGURA) * 100}%`,
                  width: `${(38 / LARGURA) * 100}%`,
                  top: `${(topo / ALTURA) * 100}%`,
                  height: `${((y + alturaDoVaso(escala) - topo) / ALTURA) * 100}%`,
                }}
              />
            );
          })}
        </div>
        <header className="cena__titulo">
          <h1>Mandacaru</h1>
          <p>{porExtenso(diaAtras(0))}</p>
        </header>
      </div>

      <div className="conversa">
        {varandas > 1 && (
          <nav className="varandas" aria-label="Varandas">
            <Seta para="esquerda" rotulo="Varanda anterior" desligada={varanda === 0} ir={() => irPara(varanda - 1)} />
            <span>
              Varanda {varanda + 1} de {varandas}
            </span>
            <Seta para="direita" rotulo="Próxima varanda" desligada={varanda === varandas - 1} ir={() => irPara(varanda + 1)} />
          </nav>
        )}
        <Caixa>
          {planta ? (
            <>
              <div aria-live="polite">
                <h2 ref={titulo} tabIndex={-1}>
                  {planta.apelido} {ESTADO[planta.estado]}
                </h2>
                <p>{fala(planta)}</p>
              </div>
              {erro && <Erro>{erro}</Erro>}
              {semConexao && (
                <>
                  <Erro>Sem conexão. O jardim pode estar desatualizado.</Erro>
                  <Botao secundario onClick={() => void carregar()}>
                    Tentar de novo
                  </Botao>
                </>
              )}
              <div className="acoes">
                {planta.estado === "sede" && (
                  <Botao disabled={enviando} onClick={() => anotar(regar, planta.id)}>
                    Reguei
                  </Botao>
                )}
                {planta.estado === "bem" && !planta.pode_desfazer && (
                  <Botao secundario disabled={enviando} onClick={() => anotar(regar, planta.id)}>
                    Reguei hoje
                  </Botao>
                )}
                {planta.pode_desfazer && (
                  <Botao secundario disabled={enviando} onClick={() => anotar(desfazerRega, planta.id)}>
                    Desfazer
                  </Botao>
                )}
                <Link className="botao botao--barro" to={`/planta/${planta.id}`}>
                  Editar
                </Link>
              </div>
              {outraComSede && (
                <button type="button" className="tambem" onClick={() => escolher(outraComSede)}>
                  {outraComSede.apelido} {planta.estado === "sede" && "também "}está com sede
                </button>
              )}
            </>
          ) : plantas ? (
            <>
              <h2>Sua varanda está vazia</h2>
              <p>Coloque a primeira planta. Não precisa saber o nome dela.</p>
              <div className="acoes">
                <Link className="botao" to="/planta/nova">
                  Adicionar planta
                </Link>
              </div>
            </>
          ) : semConexao ? (
            <>
              <h2>O jardim não abriu</h2>
              <p>Sem conexão com o servidor. Suas plantas continuam guardadas.</p>
              <div className="acoes">
                <Botao onClick={() => void carregar()}>Tentar de novo</Botao>
              </div>
            </>
          ) : (
            <p>Abrindo o jardim…</p>
          )}
        </Caixa>
        <div className="rodape">
          {lista.length > 0 && <Link to="/planta/nova">Adicionar planta</Link>}
          <Link to="/aviso">{avisoDesligado ? "Ligar aviso" : "Aviso"}</Link>
          <button type="button" onClick={() => void encerrar()}>
            Sair
          </button>
        </div>
      </div>
    </main>
  );
}

function Seta(props: { para: "esquerda" | "direita"; rotulo: string; desligada: boolean; ir: () => void }) {
  return (
    <button type="button" className="seta" aria-label={props.rotulo} disabled={props.desligada} onClick={props.ir}>
      <svg viewBox="0 0 5 7" width="15" height="21" shapeRendering="crispEdges" aria-hidden="true">
        <path
          fill="currentColor"
          transform={props.para === "esquerda" ? "matrix(-1 0 0 1 5 0)" : undefined}
          d="M0 0h2v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-2v-1h1v-1h1v-1h1v-1h-1v-1h-1v-1h-1z"
        />
      </svg>
    </button>
  );
}
