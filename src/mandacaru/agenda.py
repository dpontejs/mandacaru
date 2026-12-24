"""Quando regar: contas puras, sem banco. Dias da semana de 0 (segunda) a 6 (domingo)."""

from datetime import date, timedelta
from typing import Literal, NamedTuple

Modo = Literal["simples", "guiado"]
Estado = Literal["bem", "sede", "checar", "encharcada"]
Terra = Literal["seca", "umida", "encharcada"]
Folhas = Literal["normais", "murchas", "amarelas"]

INTERVALO_MAX = 30
# Nenhuma fonte dá um prazo para olhar de novo; três dias é escolha nossa.
ESPERA = 3


def proxima_marcada(dias: list[int], apos: date) -> date:
    """O primeiro dia marcado estritamente depois de `apos`. `dias` não pode ser vazio."""
    return min(apos + timedelta(days=(d - apos.weekday() - 1) % 7 + 1) for d in dias)


def primeira_data(dias: list[int], hoje: date, regou_hoje: bool) -> date:
    """Hoje conta se for dia marcado e a planta ainda não foi regada."""
    return proxima_marcada(dias, hoje if regou_hoje else hoje - timedelta(days=1))


def intervalo_inicial(forma: str) -> int:
    """Ponto de partida sem fonte: as checagens corrigem."""
    return {"cacto": 14, "suculenta": 14, "tempero": 2}.get(forma, 7)


class Avaliacao(NamedTuple):
    regar: bool
    excesso: bool


def avaliar(terra: Terra, folhas: Folhas) -> Avaliacao:
    """Quem decide a rega é a terra: folha murcha com terra úmida pode ser água demais."""
    excesso = terra == "encharcada" or (terra == "umida" and folhas != "normais")
    return Avaliacao(regar=terra == "seca", excesso=excesso)


class Agenda(NamedTuple):
    proxima: date
    intervalo: int | None


def dias_de_espera(modo: Modo, intervalo: int | None) -> int:
    return min(ESPERA, intervalo) if modo == "guiado" and intervalo is not None else ESPERA


def depois_da_checagem(
    agenda: Agenda,
    terra: Terra,
    folhas: Folhas,
    hoje: date,
    modo: Modo,
    dias: list[int],
    ultima_rega: date | None,
    ja_achou_seca: bool,
) -> Agenda:
    """`ja_achou_seca`: outra checagem, desde a última rega, já encontrou a terra seca."""
    proxima, intervalo = agenda
    avaliacao = avaliar(terra, folhas)
    guiado = modo == "guiado" and intervalo is not None
    espera = dias_de_espera(modo, intervalo)
    aprende = guiado and ultima_rega is not None
    desde = (hoje - ultima_rega).days if aprende else 0

    if avaliacao.regar:
        # Cada rega ensina uma vez só. Achar a terra seca muito depois do dia mostra que a pessoa esqueceu, e
        # não que o intervalo é longo; no próprio dia da rega, que a água não entrou na terra.
        if aprende and not ja_achou_seca and 0 < desde <= intervalo + ESPERA:
            # Secou antes da hora: o intervalo vai até ali. Se já murchou, um dia a menos.
            intervalo = max(1, min(intervalo, desde) - (folhas != "normais"))
        return Agenda(min(proxima, hoje), intervalo)

    if aprende:
        intervalo = min(INTERVALO_MAX, max(intervalo, desde + espera))
    volta = hoje + timedelta(days=espera)
    if avaliacao.excesso:
        return Agenda(volta, intervalo)
    # Terra úmida e planta firme: nunca antecipa o que já estava marcado.
    return Agenda(max(proxima, volta if guiado else primeira_data(dias, volta, False)), intervalo)


def estado(proxima: date, hoje: date, modo: Modo, ultima: Avaliacao | None) -> Estado:
    """`ultima` é a checagem feita depois da última rega, se houver."""
    venceu = proxima <= hoje
    if ultima and ultima.excesso:
        # Nem o modo simples manda regar quem estava encharcada sem olhar a terra de novo.
        return "checar" if venceu else "encharcada"
    if not venceu:
        return "bem"
    if ultima and ultima.regar:
        return "sede"
    return "checar" if modo == "guiado" else "sede"
