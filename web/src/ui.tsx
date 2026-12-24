import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";

type BotaoProps = ButtonHTMLAttributes<HTMLButtonElement> & { secundario?: boolean };

export function Botao({ secundario = false, type = "button", ...resto }: BotaoProps) {
  return <button type={type} className={secundario ? "botao botao--barro" : "botao"} {...resto} />;
}

/** Caixa de diálogo do jogo: o que o app tem a dizer. */
export function Caixa({ children }: { children: ReactNode }) {
  return <div className="caixa">{children}</div>;
}

export function Campo({
  rotulo,
  dica,
  erro,
  children,
}: {
  rotulo: string;
  dica?: string;
  erro?: string;
  children: ReactNode;
}) {
  return (
    <label className="campo">
      <span className="campo__rotulo">{rotulo}</span>
      {dica && <span className="campo__dica">{dica}</span>}
      {children}
      {erro && <Erro>{erro}</Erro>}
    </label>
  );
}

/** Uma pergunta com resposta única, em botões. */
export function Escolha<T extends string>(props: {
  pergunta: string;
  opcoes: readonly (readonly [T, string])[];
  valor: T | null;
  mudar: (valor: T) => void;
  dica?: string;
  erro?: string;
  desligada?: boolean;
}) {
  const nome = useId();
  return (
    <fieldset disabled={props.desligada}>
      <legend>{props.pergunta}</legend>
      {props.dica && <p className="campo__dica">{props.dica}</p>}
      <div className="opcoes">
        {props.opcoes.map(([valor, rotulo]) => (
          <label key={valor} className="opcao">
            <input type="radio" name={nome} checked={props.valor === valor} onChange={() => props.mudar(valor)} />
            {rotulo}
          </label>
        ))}
      </div>
      {props.erro && <Erro>{props.erro}</Erro>}
    </fieldset>
  );
}

export function Erro({ children }: { children: ReactNode }) {
  return (
    <span className="erro" role="alert">
      {children}
    </span>
  );
}
