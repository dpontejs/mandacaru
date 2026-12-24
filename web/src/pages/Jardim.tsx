import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ApiError, desfazerRega, listarPlantas, LUGARES, regar, sair, type Lugar, type Planta } from "../api";
import { ALTURA, LARGURA, POR_CENA, POSICOES } from "../arte/cena";
import { alturaDoVaso } from "../arte/pixel";
import { Cena } from "../arte/Telas";
import { NOME_DO_LUGAR } from "../especies";
import { diaAtras, porExtenso } from "../datas";
import { desligarPush, estadoPush, soltarAparelho } from "../push";
import { Botao, Caixa, Erro } from "../ui";

const ESTADO = { bem: "está bem", sede: "está com sede" };

interface Pagina {
  lugar: Lugar;
  nome: string;
  plantas: Planta[];
}

/** Uma página por lugar com planta; passou de POR_CENA no mesmo lugar, ele ganha outra ("Sala 2"). */
function paginar(plantas: Planta[]): Pagina[] {
  return LUGARES.flatMap((lugar) => {
    // Lugar que esta versão da tela não conhece cai na varanda: planta nunca some do jardim.
    const aqui = plantas.filter((p) => (LUGARES.includes(p.lugar) ? p.lugar : "varanda") === lugar);
    return Array.from({ length: Math.ceil(aqui.length / POR_CENA) }, (_, i) => ({
      lugar,
      nome: NOME_DO_LUGAR[lugar] + (i ? ` ${i + 1}` : ""),
      plantas: aqui.slice(i * POR_CENA, (i + 1) * POR_CENA),
    }));
  });
}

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
  const paginas = paginar(lista);
  // Sem escolha, ou se a escolhida sumiu, fala a primeira com sede. A página sai da planta, então o jardim
  // nunca abre num lugar vazio.
  const planta = lista.find((p) => p.id === escolhida) ?? lista.find((p) => p.estado === "sede") ?? paginas[0]?.plantas[0];
  const pagina = paginas.find((g) => g.plantas.includes(planta!));
  const lugar = pagina?.lugar ?? "varanda";
  const visiveis = pagina?.plantas ?? [];
  const outraComSede = lista.find((p) => p.estado === "sede" && p !== planta);

  const abaAtual = useRef<HTMLButtonElement>(null);
  const nomeDaPagina = pagina?.nome;
  useEffect(() => {
    // `?.()`: o jsdom não tem scrollIntoView.
    abaAtual.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [nomeDaPagina]);

  function escolher(p: Planta) {
    setEscolhida(p.id);
    setErro(null);
    anotadaEm.current = 0;
  }

  function irPara(v: number) {
    const { plantas } = paginas[v] ?? { plantas: [] };
    if (plantas.length > 0) escolher(plantas.find((p) => p.estado === "sede") ?? plantas[0]);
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
        className={`cena cena--${lugar}`}
        onTouchStart={(e) => (toque.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - toque.current;
          if (Math.abs(dx) > 50) irPara(paginas.indexOf(pagina!) + (dx < 0 ? 1 : -1));
        }}
      >
        <div className="cena__quadro">
          <Cena lugar={lugar} plantas={visiveis} selecionada={planta ? visiveis.indexOf(planta) : null} />
          {visiveis.map((p, i) => {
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
          <h1>{pagina?.nome ?? "Mandacaru"}</h1>
          <p>{porExtenso(diaAtras(0))}</p>
        </header>
      </div>

      <div className="conversa">
        {paginas.length > 1 && (
          <nav className="lugares" aria-label="Lugares da casa">
            {paginas.map((g, i) => {
              const sede = g.plantas.some((p) => p.estado === "sede");
              return (
                <button
                  key={g.nome}
                  ref={g === pagina ? abaAtual : undefined}
                  type="button"
                  aria-label={sede ? `${g.nome}, tem planta com sede` : g.nome}
                  aria-current={g === pagina}
                  onClick={() => irPara(i)}
                >
                  {g.nome}
                  {sede && <Gota />}
                </button>
              );
            })}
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
          {lista.length > 0 && <Link to="/planta/nova" state={{ lugar }}>Adicionar planta</Link>}
          <Link to="/aviso">{avisoDesligado ? "Ligar aviso" : "Aviso"}</Link>
          <button type="button" onClick={() => void encerrar()}>
            Sair
          </button>
        </div>
      </div>
    </main>
  );
}

function Gota() {
  return (
    <svg viewBox="0 0 5 7" width="10" height="14" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#8fd0ee" d="M2 0h1v2h1v1h1v3h-1v1h-3v-1h-1v-3h1v-1h1z" />
    </svg>
  );
}
