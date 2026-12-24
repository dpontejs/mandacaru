import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useParams } from "react-router";
import { apagarPlanta, ApiError, criarPlanta, editarPlanta, FORMAS, listarPlantas, LUGARES, type Forma, type Lugar, type Modo } from "../api";
import { Miniatura } from "../arte/Telas";
import { diaAtras } from "../datas";
import { ESPECIES, formaDaEspecie, NOME_DO_LUGAR, ROTULOS } from "../especies";
import { Botao, Caixa, Campo, Erro, Escolha } from "../ui";
import { mensagemDeErro } from "./Entrar";
import type { Mudancas } from "./Jardim";

const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const MODOS = [
  ["guiado", "O app me ajuda a decidir"],
  ["simples", "Já sei os dias"],
] as const;
type Quando = "nao_lembro" | "hoje" | "ontem" | "outra";
const QUANDO: [Quando, string][] = [
  ["nao_lembro", "Não lembro"],
  ["hoje", "Hoje"],
  ["ontem", "Ontem"],
  ["outra", "Outra data"],
];

export default function PlantaForm() {
  const navegar = useNavigate();
  const jardim = useOutletContext<Mudancas | undefined>();
  const naTela = useRef(false);
  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);
  const { id: param } = useParams();
  const { state } = useLocation() as { state: { lugar?: Lugar } | null };
  const id = param === undefined ? null : Number(param);
  const [pronta, setPronta] = useState(id === null);
  const [especie, setEspecie] = useState("");
  const [forma, setForma] = useState<Forma | null>(null);
  const [apelido, setApelido] = useState("");
  const [lugar, setLugar] = useState<Lugar>(state?.lugar ?? "varanda");
  const [modo, setModo] = useState<Modo>("guiado");
  const [dias, setDias] = useState<number[]>([]);
  const [quando, setQuando] = useState<Quando>("nao_lembro");
  const [outraData, setOutraData] = useState("");
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    if (id === null) return;
    let vivo = true;
    listarPlantas()
      .then((plantas) => {
        if (!vivo) return;
        const p = plantas.find((x) => x.id === id);
        if (!p) return navegar("/", { replace: true });
        setEspecie(p.especie ?? "");
        setForma(p.forma);
        setLugar(p.lugar);
        setModo(p.modo);
        setApelido(p.apelido);
        setDias(p.dias_semana);
        setPronta(true);
      })
      .catch((e) => vivo && setErro(mensagemDeErro(e)));
    return () => {
      vivo = false;
    };
  }, [id, navegar]);

  function mudarEspecie(texto: string) {
    setEspecie(texto);
    const sugerida = formaDaEspecie(texto);
    if (sugerida) setForma(sugerida);
  }

  async function executar(acao: () => Promise<number | undefined>) {
    setEnviando(true);
    setErro(null);
    try {
      const planta = await acao();
      // Se a pessoa já saiu daqui, navegar fecharia a tela que ela abriu depois.
      if (naTela.current) navegar("/", { replace: true, state: { planta } });
    } catch (e) {
      if (e instanceof ApiError) setCampos(e.campos);
      setErro(mensagemDeErro(e));
      setEnviando(false);
    }
  }

  function salvar(ev: FormEvent) {
    ev.preventDefault();
    const faltas: Record<string, string> = {};
    if (!forma) faltas.forma = "Escolha a planta mais parecida.";
    if (modo === "simples" && dias.length === 0) faltas.dias_semana = "Marque pelo menos um dia.";
    if (id === null && quando === "outra" && !outraData) faltas.ultima_rega = "Escolha a data.";
    setCampos(faltas);
    if (!forma || Object.keys(faltas).length > 0) return;
    const dados = {
      // O nome da espécie pode passar do limite do apelido.
      apelido: apelido.trim() || especie.trim().slice(0, 40) || ROTULOS[forma].nome,
      especie: especie.trim() || null,
      forma,
      lugar,
      modo,
      // No modo guiado os dias não vão: o servidor guarda os antigos para quem voltar aos dias fixos.
      ...(modo === "simples" && { dias_semana: dias }),
    };
    const ultima_rega = { nao_lembro: null, hoje: diaAtras(0), ontem: diaAtras(1), outra: outraData }[quando];
    void executar(async () => {
      const planta = id === null ? await criarPlanta({ ...dados, ultima_rega }) : await editarPlanta(id, dados);
      jardim?.salvou(planta);
      return planta.id;
    });
  }

  return (
    <div className="pagina">
      <Link className="pagina__voltar" to="/">
        Voltar ao jardim
      </Link>
      <Caixa>
        <h1>{id === null ? "Nova planta" : "Editar planta"}</h1>
        {!pronta && !erro && <p>Buscando a planta…</p>}
        {!pronta && erro && <Erro>{erro}</Erro>}
        {pronta && (
          <form className="formulario" onSubmit={salvar} noValidate>
            <Campo
              rotulo="Nome da planta (opcional)"
              dica="Não sabe? Deixe em branco e escolha abaixo."
              erro={campos.especie}
            >
              <input
                list="especies"
                maxLength={60}
                autoComplete="off"
                value={especie}
                onChange={(e) => mudarEspecie(e.target.value)}
              />
            </Campo>
            <datalist id="especies">
              {Object.keys(ESPECIES).map((nome) => (
                <option key={nome} value={nome} />
              ))}
            </datalist>

            <fieldset>
              <legend>Qual se parece com a sua?</legend>
              <div className="formas">
                {FORMAS.map((f) => (
                  <label key={f} className="forma">
                    <input type="radio" name="forma" checked={forma === f} onChange={() => setForma(f)} />
                    <Miniatura forma={f} />
                    <span className="forma__nome">{ROTULOS[f].nome}</span>
                    <span className="forma__exemplos">{ROTULOS[f].exemplos}</span>
                  </label>
                ))}
              </div>
              {campos.forma && <Erro>{campos.forma}</Erro>}
            </fieldset>

            <Campo rotulo="Apelido (opcional)" dica="Como ela aparece no jardim" erro={campos.apelido}>
              <input maxLength={40} autoComplete="off" value={apelido} onChange={(e) => setApelido(e.target.value)} />
            </Campo>

            <fieldset>
              <legend>Onde ela fica?</legend>
              <div className="opcoes">
                {LUGARES.map((l) => (
                  <Botao key={l} secundario aria-pressed={lugar === l} onClick={() => setLugar(l)}>
                    {NOME_DO_LUGAR[l]}
                  </Botao>
                ))}
              </div>
            </fieldset>

            <div className="modo">
              <Escolha pergunta="Quando regar?" opcoes={MODOS} valor={modo} mudar={setModo} />
              <p className="campo__dica">
                {modo === "guiado"
                  ? "No dia, eu pergunto como estão a terra e as folhas, digo se é hora e ajusto a próxima data."
                  : "Eu aviso nos dias marcados. Olhe a terra antes: calor, frio e chuva mudam a sede."}
              </p>
            </div>

            {modo === "simples" && (
            <fieldset>
              <legend>Em que dias você rega?</legend>
              <div className="opcoes">
                {DIAS.map((nome, d) => (
                  <Botao
                    key={nome}
                    secundario
                    aria-label={nome}
                    aria-pressed={dias.includes(d)}
                    onClick={() => setDias((a) => (a.includes(d) ? a.filter((x) => x !== d) : [...a, d].sort()))}
                  >
                    {nome.slice(0, 3)}
                  </Botao>
                ))}
              </div>
              {campos.dias_semana && <Erro>{campos.dias_semana}</Erro>}
            </fieldset>
            )}

            {id === null && (
              <fieldset>
                <legend>Quando regou pela última vez?</legend>
                <div className="opcoes">
                  {QUANDO.map(([valor, nome]) => (
                    <Botao key={valor} secundario aria-pressed={quando === valor} onClick={() => setQuando(valor)}>
                      {nome}
                    </Botao>
                  ))}
                </div>
                {quando === "outra" && (
                  <div className="campo">
                    <input
                      type="date"
                      aria-label="Data da última rega"
                      max={diaAtras(0)}
                      value={outraData}
                      onChange={(e) => setOutraData(e.target.value)}
                    />
                  </div>
                )}
                {campos.ultima_rega && <Erro>{campos.ultima_rega}</Erro>}
              </fieldset>
            )}

            {erro && <Erro>{erro}</Erro>}
            <Botao type="submit" disabled={enviando}>
              {enviando ? "Salvando…" : id === null ? "Colocar na varanda" : "Salvar"}
            </Botao>
          </form>
        )}
        {pronta && id !== null && (
          <div className="apagar">
            {confirmando ? (
              <>
                <p>As regas anotadas somem junto, e não dá para voltar atrás.</p>
                <div className="acoes">
                  <Botao
                    className="botao botao--erro"
                    disabled={enviando}
                    onClick={() =>
                      void executar(async () => {
                        await apagarPlanta(id);
                        jardim?.apagou(id);
                        return undefined;
                      })
                    }
                  >
                    Apagar de vez
                  </Botao>
                  <Botao secundario onClick={() => setConfirmando(false)}>
                    Cancelar
                  </Botao>
                </div>
              </>
            ) : (
              <Botao secundario onClick={() => setConfirmando(true)}>
                Apagar planta
              </Botao>
            )}
          </div>
        )}
      </Caixa>
    </div>
  );
}
