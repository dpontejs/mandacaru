"""Quando regar: contas de data puras, sem banco. Dias da semana de 0 (segunda) a 6 (domingo)."""

from datetime import date, timedelta
from typing import Literal

Estado = Literal["bem", "sede"]


def proxima_marcada(dias: list[int], apos: date) -> date:
    """O primeiro dia marcado estritamente depois de `apos`. `dias` não pode ser vazio."""
    return min(apos + timedelta(days=(d - apos.weekday() - 1) % 7 + 1) for d in dias)


def primeira_data(dias: list[int], hoje: date, regou_hoje: bool) -> date:
    """Hoje conta se for dia marcado e a planta ainda não foi regada."""
    return proxima_marcada(dias, hoje if regou_hoje else hoje - timedelta(days=1))


def estado(proxima: date, hoje: date) -> Estado:
    return "sede" if proxima <= hoje else "bem"
