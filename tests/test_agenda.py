from datetime import date

from mandacaru.agenda import estado, primeira_data, proxima_marcada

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


def test_atrasada_continua_com_sede():
    assert estado(date(2026, 12, 22), QUINTA) == "sede"
    assert estado(QUINTA, QUINTA) == "sede"
    assert estado(SEGUNDA, QUINTA) == "bem"
