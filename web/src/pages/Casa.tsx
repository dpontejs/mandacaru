import type { ReactNode } from "react";
import { Link } from "react-router";
import { LUGARES, type Lugar, type Planta } from "../api";
import { diaAtras, diaCurto, porExtenso } from "../datas";
import { NOME_DO_LUGAR } from "../especies";
import { Botao, Caixa } from "../ui";
import { Cenario, chama, Gota } from "./Cenario";
import type { Pagina } from "./Jardim";

interface Props {
  paginas: Pagina[];
  /** `null` enquanto o jardim não abriu. */
  plantas: Planta[] | null;
  escolhida: Planta | undefined;
  escolher: (p: Planta) => void;
  regar: (p: Planta) => void;
  enviando: boolean;
  conversa: ReactNode;
  menu: ReactNode;
  /** Com a gaveta aberta a casa continua à vista, mas não recebe cliques nem foco. */
  aoFundo: boolean;
}

/** Computador: a casa inteira aberta e, junto dela, o que fazer hoje, a planta escolhida e os próximos dias. */
export default function Casa(props: Props) {
  const { paginas, plantas, escolhida, escolher, regar, enviando, conversa, menu, aoFundo } = props;
  const hoje = (plantas ?? []).filter(chama);
  const dias = new Map<string, Planta[]>();
  for (const p of [...(plantas ?? [])].sort((a, b) => a.proxima_em.localeCompare(b.proxima_em)))
    if (!chama(p)) dias.set(p.proxima_em, [...(dias.get(p.proxima_em) ?? []), p]);

  return (
    <main className="casa" inert={aoFundo}>
      <header className="casa__topo">
        <h1>Mandacaru</h1>
        <p>{porExtenso(diaAtras(0))}</p>
        <div className="casa__menu">{menu}</div>
      </header>

      <div className="casa__comodos">
        {LUGARES.map((lugar) => (
          <Comodo
            key={lugar}
            lugar={lugar}
            paginas={paginas.filter((g) => g.lugar === lugar)}
            carregado={plantas !== null}
            escolhida={escolhida}
            escolher={escolher}
          />
        ))}
      </div>

      <div className="casa__quadros">
        <section aria-labelledby="para-hoje">
          <Caixa>
            <h2 id="para-hoje">Para hoje</h2>
            {plantas && hoje.length === 0 && <p>Ninguém precisa de você hoje.</p>}
            {hoje.length > 0 && (
              <ul className="fila">
                {hoje.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="nome" onClick={() => escolher(p)}>
                      {p.apelido}
                    </button>
                    <span className="fila__lugar">{NOME_DO_LUGAR[p.lugar] ?? NOME_DO_LUGAR.varanda}</span>
                    {p.estado === "sede" ? (
                      <Botao aria-label={`Reguei ${p.apelido}`} disabled={enviando} onClick={() => regar(p)}>
                        Reguei
                      </Botao>
                    ) : (
                      <Link className="botao" aria-label={`Checar ${p.apelido}`} to={`/planta/${p.id}/checar`}>
                        Checar
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Caixa>
        </section>
        <div className="conversa">{conversa}</div>
        <section aria-labelledby="proximas">
          <Caixa>
            <h2 id="proximas">Próximos dias</h2>
            {plantas && dias.size === 0 && <p>Nada marcado ainda.</p>}
            {/* Uma linha por dia: em colunas, um apelido comprido não caberia. */}
            <ul className="dias">
              {[...dias].map(([data, doDia]) => (
                <li key={data}>
                  <span className="dias__dia">{diaCurto(data)}</span>
                  <span className="dias__nomes">
                    {doDia.map((p) => (
                      <button key={p.id} type="button" className="nome" onClick={() => escolher(p)}>
                        {p.apelido}
                      </button>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </Caixa>
        </section>
      </div>
    </main>
  );
}

function Comodo(props: {
  lugar: Lugar;
  paginas: Pagina[];
  carregado: boolean;
  escolhida: Planta | undefined;
  escolher: (p: Planta) => void;
}) {
  const { lugar, paginas, carregado, escolhida, escolher } = props;
  const comEscolhida = paginas.findIndex((g) => g.plantas.includes(escolhida!));
  // Sem a escolhida aqui, abre onde há sede, para ela não ficar escondida na outra página.
  const atual = comEscolhida >= 0 ? comEscolhida : Math.max(0, paginas.findIndex((g) => g.plantas.some(chama)));
  const seguinte = paginas[(atual + 1) % paginas.length];
  const nome = NOME_DO_LUGAR[lugar];
  const sedeEmOutra = paginas.some((g, i) => i !== atual && g.plantas.some(chama));
  return (
    <section className="comodo" aria-label={nome}>
      <Cenario
        lugar={lugar}
        plantas={paginas[atual]?.plantas ?? []}
        escolhida={escolhida}
        escolher={escolher}
      />
      <h2>{nome}</h2>
      {carregado && paginas.length === 0 && (
        <Link className="botao botao--barro comodo__adicionar" to="/planta/nova" state={{ lugar }}>
          Adicionar aqui
        </Link>
      )}
      {paginas.length > 1 && (
        <button
          type="button"
          className="comodo__mais"
          aria-label={`Mais plantas em ${nome}, ${atual + 1} de ${paginas.length}${sedeEmOutra ? ", precisa de você" : ""}`}
          onClick={() => escolher(seguinte.plantas.find(chama) ?? seguinte.plantas[0])}
        >
          {atual + 1} de {paginas.length}
          {sedeEmOutra && <Gota />}
          <svg viewBox="0 0 5 7" width="10" height="14" shapeRendering="crispEdges" aria-hidden="true">
            <path fill="currentColor" d="M0 0h2v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-2v-1h1v-1h1v-1h1v-1h-1v-1h-1v-1h-1z" />
          </svg>
        </button>
      )}
    </section>
  );
}
