"""Modo guiado e checagem: a terra decide se rega, e as respostas ajustam o intervalo."""

from datetime import date, timedelta

import pytest

from mandacaru import plantas

D0 = date(2026, 12, 24)  # quinta


@pytest.fixture
def dia(app):
    """`dia(n)` leva o "hoje" da API para n dias depois de D0."""

    def _ir(n: int) -> None:
        app.dependency_overrides[plantas.hoje_local] = lambda: D0 + timedelta(days=n)

    _ir(0)
    return _ir


@pytest.fixture
def ana(dia, make_user):
    return make_user()


def criar(c, **mudancas) -> dict:
    base = {"apelido": "Jiboia", "forma": "pendente", "modo": "guiado", "ultima_rega": D0.isoformat()}
    r = c.post("/api/plantas", json=base | mudancas)
    assert r.status_code == 201, r.text
    return r.json()


def simples(c, dias) -> dict:
    return criar(c, modo="simples", dias_semana=dias, ultima_rega=None)


def checar(c, terra, folhas="normais", id=1) -> dict:
    r = c.post(f"/api/plantas/{id}/checagens", json={"terra": terra, "folhas": folhas})
    assert r.status_code == 200, r.text
    return r.json()


def regar(c, id=1) -> dict:
    return c.post(f"/api/plantas/{id}/regas").json()


def ver(c) -> dict:
    return c.get("/api/plantas").json()[0]


def em(n: int) -> str:
    return (D0 + timedelta(days=n)).isoformat()


@pytest.mark.parametrize("forma, dias", [("pendente", 7), ("cacto", 14), ("suculenta", 14), ("tempero", 2)])
def test_intervalo_inicial_pela_forma(ana, forma, dias):
    p = criar(ana, forma=forma)
    assert (p["modo"], p["intervalo_dias"], p["proxima_em"], p["dias_semana"]) == (
        "guiado",
        dias,
        em(dias),
        [],
    )


def test_guiada_sem_lembrar_da_rega_pede_checagem_hoje(ana):
    p = criar(ana, ultima_rega=None)
    assert (p["proxima_em"], p["estado"]) == (em(0), "checar")


def test_guiada_regada_ha_muito_tempo_nao_nasce_atrasada(ana):
    assert criar(ana, ultima_rega=em(-20))["proxima_em"] == em(0)


def test_guiada_que_venceu_pede_checagem_e_nao_rega(ana, dia):
    criar(ana)
    dia(9)
    assert ver(ana)["estado"] == "checar"


def test_terra_seca_deixa_com_sede_ate_regar(ana, dia):
    criar(ana)
    dia(7)
    r = checar(ana, "seca")
    assert (r["veredito"], r["planta"]["estado"], r["planta"]["intervalo_dias"]) == ("regar", "sede", 7)
    dia(8)
    assert ver(ana)["estado"] == "sede"
    p = regar(ana)
    assert (p["estado"], p["proxima_em"]) == ("bem", em(15))


def test_terra_umida_alonga_o_intervalo(ana, dia):
    criar(ana)
    dia(7)
    r = checar(ana, "umida")
    p = r["planta"]
    assert (r["veredito"], p["estado"], p["proxima_em"], p["intervalo_dias"]) == (
        "esperar",
        "bem",
        em(10),
        10,
    )


def test_checar_cedo_nao_antecipa(ana, dia):
    criar(ana, forma="cacto")
    dia(2)
    p = checar(ana, "umida")["planta"]
    assert (p["proxima_em"], p["intervalo_dias"]) == (em(14), 14)


def test_checar_cedo_com_terra_seca_vence_hoje(ana, dia):
    criar(ana)
    dia(2)
    p = checar(ana, "seca", "murchas")["planta"]
    assert (p["estado"], p["proxima_em"], p["intervalo_dias"]) == ("sede", em(2), 1)


def test_murcha_com_terra_umida_nao_manda_regar(ana, dia):
    criar(ana)
    dia(2)
    r = checar(ana, "umida", "murchas")
    assert (r["veredito"], r["planta"]["estado"], r["planta"]["proxima_em"]) == (
        "esperar",
        "encharcada",
        em(5),
    )
    assert "água demais" in r["porque"]
    dia(5)
    assert ver(ana)["estado"] == "checar"


def test_esquecer_a_planta_nao_alonga_o_intervalo(ana, dia):
    criar(ana)
    dia(20)
    assert checar(ana, "seca")["planta"]["intervalo_dias"] == 7


def test_seca_com_folha_murcha_encurta(ana, dia):
    criar(ana)
    dia(7)
    assert checar(ana, "seca", "murchas")["planta"]["intervalo_dias"] == 6


def test_repetir_a_checagem_no_dia_corrige_em_vez_de_somar(ana, dia):
    criar(ana)
    dia(7)
    for _ in range(3):
        assert checar(ana, "seca", "murchas")["planta"]["intervalo_dias"] == 6
    p = checar(ana, "umida")["planta"]
    assert (p["intervalo_dias"], p["proxima_em"]) == (10, em(10))


def test_intervalo_fica_entre_1_e_30(ana, dia):
    criar(ana, forma="tempero")
    dia(1)
    assert checar(ana, "seca", "murchas")["planta"]["intervalo_dias"] == 1
    dia(60)
    assert checar(ana, "encharcada")["planta"]["intervalo_dias"] == 30


def test_sem_rega_conhecida_nao_aprende(ana):
    criar(ana, ultima_rega=None)
    p = checar(ana, "umida")["planta"]
    assert (p["intervalo_dias"], p["proxima_em"]) == (7, em(3))


def test_simples_apos_excesso_pede_checagem(ana, dia):
    simples(ana, [0, 1, 2, 3, 4, 5, 6])
    assert checar(ana, "encharcada")["planta"]["proxima_em"] == em(3)
    assert ver(ana)["estado"] == "encharcada"
    dia(3)
    assert ver(ana)["estado"] == "checar"


def test_simples_com_terra_umida_pula_para_o_dia_marcado(ana):
    simples(ana, [3, 4])  # quinta (hoje) e sexta
    p = checar(ana, "umida")["planta"]
    assert (p["proxima_em"], p["estado"], p["intervalo_dias"]) == (em(7), "bem", None)


def test_desfazer_a_rega_depois_da_checagem_volta_a_sede(ana, dia):
    criar(ana)
    dia(7)
    checar(ana, "seca")
    assert regar(ana)["estado"] == "bem"
    p = ana.delete("/api/plantas/1/regas/ultima").json()
    assert (p["estado"], p["proxima_em"], p["pode_desfazer"]) == ("sede", em(7), False)


def test_desfazer_volta_a_espera_pedida_pela_checagem(ana):
    simples(ana, [3])
    checar(ana, "encharcada")
    regar(ana)
    p = ana.delete("/api/plantas/1/regas/ultima").json()
    assert (p["estado"], p["proxima_em"]) == ("encharcada", em(3))


def test_trocar_de_modo(ana, dia):
    p = criar(ana)
    r = ana.patch("/api/plantas/1", json={"modo": "simples", "dias_semana": [0]}).json()
    assert (r["modo"], r["proxima_em"], r["intervalo_dias"]) == ("simples", em(4), 7)
    r = ana.patch("/api/plantas/1", json={"modo": "guiado"}).json()
    assert (r["modo"], r["proxima_em"], p["intervalo_dias"]) == ("guiado", em(7), 7)


def test_editar_a_agenda_nao_mexe_na_espera_da_checagem(ana):
    simples(ana, [3])
    checar(ana, "encharcada")
    assert ana.patch("/api/plantas/1", json={"dias_semana": [4]}).json()["proxima_em"] == em(3)


def test_salvar_sem_mudar_a_agenda_nao_mexe_na_data(ana, dia):
    criar(ana)
    dia(3)
    checar(ana, "umida")
    antes = ver(ana)["proxima_em"]
    r = ana.patch("/api/plantas/1", json={"apelido": "Bia", "modo": "guiado", "dias_semana": []}).json()
    assert (r["apelido"], r["proxima_em"]) == ("Bia", antes)


def test_simples_exige_dias(ana):
    for r in (
        ana.post("/api/plantas", json={"apelido": "X", "forma": "cacto", "modo": "simples"}),
        criar(ana) and ana.patch("/api/plantas/1", json={"modo": "simples"}),
    ):
        assert r.status_code == 422
        assert r.json()["detail"][0]["loc"] == ["body", "dias_semana"]


def test_respostas_invalidas_e_outra_pessoa(ana, make_user):
    criar(ana)
    assert (
        ana.post("/api/plantas/1/checagens", json={"terra": "lama", "folhas": "normais"}).status_code == 422
    )
    bia = make_user("b@x.com")
    r = bia.post("/api/plantas/1/checagens", json={"terra": "seca", "folhas": "normais"})
    assert r.status_code == 404


def test_toda_resposta_tem_titulo_e_porque(ana):
    criar(ana)
    vistos = set()
    for terra in ("seca", "umida", "encharcada"):
        for folhas in ("normais", "murchas", "amarelas"):
            r = checar(ana, terra, folhas)
            assert r["titulo"] and r["porque"]
            vistos.add(r["porque"])
            assert ("Molhe" in r["porque"]) == (terra == "seca")
    assert len(vistos) == 9
