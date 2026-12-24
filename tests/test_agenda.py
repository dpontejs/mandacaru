from datetime import date

import pytest

from mandacaru.agenda import avaliar, primeira_data, proxima_marcada

SEG, QUI = 0, 3
QUINTA = date(2026, 12, 24)
SEGUNDA = date(2026, 12, 28)


def test_simples_vai_para_o_proximo_dia_marcado():
    assert proxima_marcada([SEG, QUI], QUINTA) == SEGUNDA


def test_um_dia_por_semana_pula_para_a_semana_seguinte():
    assert proxima_marcada([QUI], QUINTA) == date(2026, 12, 31)


def test_primeira_data_inclui_hoje_se_ainda_nao_regou():
    assert primeira_data([SEG, QUI], QUINTA, regou_hoje=False) == QUINTA
    assert primeira_data([SEG, QUI], QUINTA, regou_hoje=True) == SEGUNDA
    assert primeira_data([SEG], QUINTA, regou_hoje=False) == SEGUNDA


@pytest.mark.parametrize(
    "terra, folhas, regar, excesso",
    [
        ("seca", "normais", True, False),
        ("seca", "murchas", True, False),
        ("seca", "amarelas", True, False),
        ("umida", "normais", False, False),
        ("umida", "murchas", False, True),
        ("umida", "amarelas", False, True),
        ("encharcada", "normais", False, True),
        ("encharcada", "murchas", False, True),
        ("encharcada", "amarelas", False, True),
    ],
)
def test_so_terra_seca_manda_regar(terra, folhas, regar, excesso):
    assert avaliar(terra, folhas) == (regar, excesso)
