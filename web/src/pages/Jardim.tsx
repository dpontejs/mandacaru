import { useCallback, useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { ApiError, desfazerRega, listarPlantas, LUGARES, regar, sair, type Lugar, type Planta } from "../api";
import { POR_CENA } from "../arte/cena";
import { NOME_DO_LUGAR } from "../especies";
import { porExtenso } from "../datas";
import { useLargo } from "../largo";
import { desligarPush, estadoPush, soltarAparelho } from "../push";
import { Botao, Caixa, Erro } from "../ui";
import Casa from "./Casa";
import { Cenario, chama, ESTADO, Gota } from "./Cenario";

export interface Mudancas {
  salvou: (planta: Planta) => void;
  apagou: (id: number) => void;
}

export interface Pagina {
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

/**
 * Depois de anotar, "Desfazer" aparece onde estava "Reguei", e na lista a planta de baixo sobe: os botões ficam
 * desligados por um instante, para um toque duplo não cair no errado.
 */
const PAUSA_MS = 600;

function nomeDaTela(pathname: string): string {
  if (pathname === "/aviso") return "Aviso do dia";
  if (pathname === "/planta/nova") return "Nova planta";
  return pathname.endsWith("/checar") ? "Checar a terra" : "Editar planta";
}

function fala(p: Planta): string {
  const dia = porExtenso(p.proxima_em);
  switch (p.estado) {
    case "sede":
      return "É dia de rega. Se a terra estiver seca, molhe até a água sair pelo furo do vaso.";
    case "checar":
      return "Antes de regar, sinta a terra. Eu digo se é hora e por quê.";
    case "encharcada":
      return `Não regue por enquanto, e deixe o pratinho seco. Volto a perguntar: ${dia}.`;
    case "bem": {
      const proxima = `${p.modo === "guiado" ? "Próxima checagem" : "Próxima rega"}: ${dia}.`;
      return p.pode_desfazer ? `Rega anotada. ${proxima}` : proxima;
    }
  }
}

/**
 * O jardim e as telas que abrem a partir dele (planta e aviso, no `Outlet`). No celular elas tomam a tela; no
 * computador abrem numa gaveta, com a casa à vista.
 */
export default function Jardim() {
  const largo = useLargo();
  const navegar = useNavigate();
  const { pathname, state } = useLocation() as {
    pathname: string;
    state: { planta?: number; lugar?: Lugar } | null;
  };
  const aberta = pathname !== "/";
  const [plantas, setPlantas] = useState<Planta[] | null>(null);
  const [escolhida, setEscolhida] = useState<number | undefined>(state?.planta);
  const [semConexao, setSemConexao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [avisoDesligado, setAvisoDesligado] = useState(false);
  const toque = useRef(0);
  const titulo = useRef<HTMLHeadingElement>(null);

  // Cada pedido da lista leva um número: uma resposta atrasada, pedida antes de uma rega ou de uma edição, não
  // pode passar por cima do que já está na tela.
  const pedido = useRef(0);
  const carregando = useRef(false);
  const carregar = useCallback(async () => {
    const n = ++pedido.current;
    carregando.current = true;
    try {
      const nova = await listarPlantas();
      if (n !== pedido.current) return;
      setPlantas(nova);
      setSemConexao(false);
    } catch (e) {
      // 401 já está levando para /entrar.
      if (n === pedido.current && !(e instanceof ApiError && e.status === 401)) setSemConexao(true);
    } finally {
      if (n === pedido.current) carregando.current = false;
    }
  }, []);
  /** Descarta a lista que estiver a caminho; devolve se havia uma, para pedir de novo depois. */
  const descartarPedido = useCallback(() => {
    const havia = carregando.current;
    pedido.current++;
    carregando.current = false;
    return havia;
  }, []);

  /** O que a tela da planta avisa ao jardim, para a mudança aparecer antes da lista nova. */
  const mudancas: Mudancas = useMemo(
    () => ({
      salvou(nova) {
        descartarPedido();
        setPlantas((antes) => {
          if (!antes) return antes;
          return antes.some((p) => p.id === nova.id)
            ? antes.map((p) => (p.id === nova.id ? nova : p))
            : [...antes, nova];
        });
      },
      apagou(id) {
        descartarPedido();
        setPlantas((antes) => antes && antes.filter((p) => p.id !== id));
      },
    }),
    [descartarPedido],
  );

  useEffect(() => {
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
  const jaAbriu = useRef(false);
  useEffect(() => {
    // Ao abrir e a cada volta de uma tela: a planta ou o aviso podem ter mudado nela.
    if (aberta && jaAbriu.current) return;
    jaAbriu.current = true;
    setErro(null);
    void carregar();
    if (pathname !== "/aviso") void olharAviso(); // a tela do aviso olha por conta própria
  }, [aberta, pathname, carregar, olharAviso]);
  useEffect(() => {
    if (state?.planta) setEscolhida(state.planta);
  }, [state]);

  const gaveta = useRef<HTMLElement>(null);
  /** Já preencheram algo na gaveta: Esc não pode jogar fora. */
  const mexeu = useRef(false);
  useEffect(() => {
    mexeu.current = false;
  }, [pathname]);
  useEffect(() => {
    if (!largo || !aberta) return;
    const tituloDoJardim = titulo;
    // Ao girar o tablet a pessoa pode estar digitando: o foco dela fica onde está.
    if (!gaveta.current?.contains(document.activeElement)) gaveta.current?.focus();
    const aoTeclar = (e: KeyboardEvent) => {
      // Sem formulário na gaveta (o resultado de uma checagem) não há o que perder.
      const formulario = gaveta.current?.querySelector("form");
      if (e.key === "Escape" && !(mexeu.current && formulario)) navegar("/");
    };
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      tituloDoJardim.current?.focus({ preventScroll: true });
    };
  }, [largo, aberta, pathname, navegar]);

  const lista = plantas ?? [];
  const paginas = paginar(lista);
  // Sem escolha, ou se a escolhida sumiu, fala a primeira que precisa de alguém. A página sai da planta, então o jardim
  // nunca abre num lugar vazio.
  const planta = lista.find((p) => p.id === escolhida) ?? lista.find(chama) ?? paginas[0]?.plantas[0];
  const pagina = paginas.find((g) => g.plantas.includes(planta!));
  const lugar = pagina?.lugar ?? "varanda";
  // No computador a lista "Para hoje" já mostra todas.
  const outra = largo ? undefined : lista.find((p) => chama(p) && p !== planta);

  const abaAtual = useRef<HTMLButtonElement>(null);
  const nomeDaPagina = pagina?.nome;
  useEffect(() => {
    // `?.()`: o jsdom não tem scrollIntoView.
    abaAtual.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [nomeDaPagina]);

  function escolher(p: Planta) {
    setEscolhida(p.id);
    setErro(null);
  }

  function irPara(v: number) {
    const { plantas } = paginas[v] ?? { plantas: [] };
    if (plantas.length > 0) escolher(plantas.find(chama) ?? plantas[0]);
  }

  async function anotar(acao: (id: number) => Promise<Planta>, id: number) {
    setEnviando(true);
    setErro(null);
    setEscolhida(id);
    let pedirDeNovo = descartarPedido();
    let pausa = 0;
    try {
      const nova = await acao(id);
      pedirDeNovo = descartarPedido() || pedirDeNovo;
      setPlantas((antes) => antes && antes.map((p) => (p.id === id ? nova : p)));
      pausa = PAUSA_MS;
      // O botão tocado some; sem isto, quem usa teclado ou leitor de tela voltaria ao começo da página.
      // Na casa, rolar até o título tiraria a pessoa do meio da lista.
      titulo.current?.focus({ preventScroll: largo });
    } catch (e) {
      // Apagada em outro aparelho, ou "Desfazer" que ficou na tela depois da meia-noite.
      const mudou = e instanceof ApiError && (e.status === 404 || e.status === 409);
      if (mudou) await carregar();
      setErro(mudou ? "O jardim mudou desde a última vez. Já atualizei." : "Não deu para anotar. Tente de novo.");
    } finally {
      if (pedirDeNovo) void carregar();
      setTimeout(() => setEnviando(false), pausa);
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

  const conversa = (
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
            {planta.estado === "checar" && (
              <Link className="botao" to={`/planta/${planta.id}/checar`}>
                Checar a terra
              </Link>
            )}
            {(planta.estado === "checar" || (planta.estado === "bem" && !planta.pode_desfazer)) && (
              <Botao secundario disabled={enviando} onClick={() => anotar(regar, planta.id)}>
                {planta.estado === "checar" ? "Já reguei" : "Reguei hoje"}
              </Botao>
            )}
            {planta.pode_desfazer && (
              <Botao secundario disabled={enviando} onClick={() => anotar(desfazerRega, planta.id)}>
                Desfazer
              </Botao>
            )}
            {planta.estado !== "checar" && (
              <Link className="botao botao--barro" to={`/planta/${planta.id}/checar`}>
                {planta.estado === "encharcada" ? "Checar de novo" : "Algo estranho?"}
              </Link>
            )}
            <Link className="botao botao--barro" to={`/planta/${planta.id}`}>
              Editar
            </Link>
          </div>
          {outra && (
            <button type="button" className="tambem" onClick={() => escolher(outra)}>
              {outra.apelido} {planta.estado === outra.estado && "também "}
              {ESTADO[outra.estado]}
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
  );
  const menu = (
    <>
      {lista.length > 0 && <Link to="/planta/nova" state={{ lugar }}>Adicionar planta</Link>}
      <Link to="/aviso">{avisoDesligado ? "Ligar aviso" : "Aviso"}</Link>
      <button type="button" onClick={() => void encerrar()}>
        Sair
      </button>
    </>
  );
  // A chave refaz a tela ao trocar de planta, ou de lugar da planta nova.
  const tela = aberta && <Outlet key={`${pathname} ${state?.lugar ?? ""}`} context={mudancas} />;
  const marcarMexida = (e: SyntheticEvent) => {
    if ((e.target as Element).closest("form")) mexeu.current = true;
  };

  // A tela aberta fica sempre na mesma posição da árvore: ao virar o tablet ou encolher a janela, o que foi
  // digitado continua lá.
  return (
    <>
      {largo ? (
        <Casa
          paginas={paginas}
          plantas={plantas}
          escolhida={planta}
          escolher={escolher}
          regar={(p) => void anotar(regar, p.id)}
          enviando={enviando}
          conversa={conversa}
          menu={menu}
          aoFundo={aberta}
        />
      ) : (
        !aberta && celular()
      )}
      {tela && (
        <section
          ref={gaveta}
          tabIndex={-1}
          onInput={marcarMexida}
          onClick={marcarMexida}
          {...(largo
            ? { className: "gaveta", role: "dialog", "aria-label": nomeDaTela(pathname) }
            : { role: "main" })}
        >
          {tela}
        </section>
      )}
    </>
  );

  function celular() {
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
            <Cenario lugar={lugar} plantas={pagina?.plantas ?? []} escolhida={planta} escolher={escolher} />
          </div>
          <header className="cena__titulo">
            <h1>{pagina?.nome ?? "Mandacaru"}</h1>
          </header>
        </div>

        <div className="conversa">
          {paginas.length > 1 && (
            <nav className="lugares" aria-label="Lugares da casa">
              {paginas.map((g, i) => {
                const sede = g.plantas.some(chama);
                return (
                  <button
                    key={g.nome}
                    ref={g === pagina ? abaAtual : undefined}
                    type="button"
                    aria-label={sede ? `${g.nome}, precisa de você` : g.nome}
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
          {conversa}
          <div className="rodape">
            {menu}
          </div>
        </div>
      </main>
    );
  }
}
