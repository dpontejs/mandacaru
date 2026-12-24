import type { ButtonHTMLAttributes, ReactNode } from "react";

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

export function Erro({ children }: { children: ReactNode }) {
  return (
    <span className="erro" role="alert">
      {children}
    </span>
  );
}
