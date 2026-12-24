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


def depois_da_checagem(
    agenda: Agenda,
    terra: Terra,
    folhas: Folhas,
    hoje: date,
    modo: Modo,
    dias: list[int],
    ultima_rega: date | None,
) -> Agenda:
    proxima, intervalo = agenda
    avaliacao = avaliar(terra, folhas)
    guiado = modo == "guiado" and intervalo is not None
    espera = min(ESPERA, intervalo) if guiado else ESPERA
    aprende = guiado and ultima_rega is not None
    desde = (hoje - ultima_rega).days if aprende else 0

    if avaliacao.regar:
        if aprende and folhas != "normais":
            intervalo = max(1, min(intervalo, desde) - 1)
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
