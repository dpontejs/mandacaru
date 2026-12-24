/** O servidor conta os dias neste fuso; as telas usam o mesmo, onde quer que o aparelho esteja. */
const FUSO = "America/Fortaleza";

/** AAAA-MM-DD de hoje (0), ontem (1)… Fortaleza não tem horário de verão, então todo dia tem 24 h. */
export const diaAtras = (dias: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(Date.now() - dias * 86_400_000);

/** "2026-12-28" → "segunda-feira, 28 de dezembro". */
export const porExtenso = (iso: string) =>
  // Meio-dia UTC cai no mesmo dia do calendário quando formatado em UTC.
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

/** "2026-12-28" → "seg 28". */
export const diaCurto = (iso: string) => {
  const data = new Date(`${iso}T12:00:00Z`);
  const semana = data.toLocaleDateString("pt-BR", { weekday: "short", timeZone: "UTC" }).replace(".", "");
  return `${semana} ${data.getUTCDate()}`;
};
