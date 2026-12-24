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
    assert (r["modo"], r["proxima_em"], r["intervalo_dias"]) == ("guiado", em(7), p["intervalo_dias"])
    assert r["dias_semana"] == [0]  # os dias ficam guardados para quando voltar aos dias fixos


def test_editar_a_agenda_nao_mexe_na_espera_da_checagem(ana):
    simples(ana, [3])
    checar(ana, "encharcada")
    assert ana.patch("/api/plantas/1", json={"dias_semana": [4]}).json()["proxima_em"] == em(3)


def test_salvar_sem_mudar_a_agenda_nao_mexe_na_data(ana, dia):
    criar(ana)
    dia(1)
    regar(ana)  # a próxima, em 8, já não é a que sairia de um cadastro novo hoje
    dia(3)
    r = ana.patch("/api/plantas/1", json={"apelido": "Bia", "modo": "guiado"}).json()
    assert (r["apelido"], r["proxima_em"]) == ("Bia", em(8))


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


def test_checar_trocar_para_guiado_e_checar_de_novo_no_mesmo_dia(ana):
    simples(ana, [3])
    checar(ana, "umida")
    ana.patch("/api/plantas/1", json={"modo": "guiado"})
    p = checar(ana, "seca")["planta"]
    assert (p["intervalo_dias"], p["estado"]) == (7, "sede")
    assert regar(ana)["proxima_em"] == em(7)


def test_checar_trocar_para_simples_e_checar_de_novo_no_mesmo_dia(ana):
    criar(ana, ultima_rega=None)
    checar(ana, "umida")
    ana.patch("/api/plantas/1", json={"modo": "simples", "dias_semana": [0]})
    assert checar(ana, "umida")["planta"]["proxima_em"] == em(4)


def test_mudar_os_dias_vale_mesmo_depois_de_checagem_sem_excesso(ana):
    simples(ana, [5])  # sábado, em 2 dias
    checar(ana, "umida")
    # Domingo é o primeiro dia marcado que respeita os 3 dias de espera pedidos hoje.
    r = ana.patch("/api/plantas/1", json={"dias_semana": [3, 4, 6]}).json()
    assert r["proxima_em"] == em(3)


def test_cacto_que_vira_dias_fixos_nao_fica_semanas_em_silencio(ana, dia):
    criar(ana, forma="cacto")
    dia(2)
    checar(ana, "umida")
    r = ana.patch("/api/plantas/1", json={"modo": "simples", "dias_semana": [0]}).json()
    assert r["proxima_em"] == em(11)  # segunda, depois da espera de 3 dias


def test_terra_que_secou_antes_da_hora_encurta_ate_ali(ana, dia):
    criar(ana)
    dia(4)
    assert checar(ana, "seca")["planta"]["intervalo_dias"] == 4


def test_uma_seca_so_encurta_uma_vez(ana, dia):
    criar(ana)
    for n in (6, 7, 8):
        dia(n)
        intervalo = checar(ana, "seca", "murchas")["planta"]["intervalo_dias"]
    assert intervalo == 5


def test_esquecer_e_achar_murcha_nao_encurta(ana, dia):
    criar(ana)
    dia(20)
    assert checar(ana, "seca", "murchas")["planta"]["intervalo_dias"] == 7


def test_checar_logo_depois_de_regar_nao_derruba_o_intervalo(ana, dia):
    criar(ana, forma="cacto")
    dia(14)
    checar(ana, "seca", "murchas")
    regar(ana)
    assert checar(ana, "seca", "murchas")["planta"]["intervalo_dias"] == 13


def test_corrigir_a_forma_antes_de_checar_corrige_o_intervalo(ana, dia):
    criar(ana, forma="cacto")
    r = ana.patch("/api/plantas/1", json={"forma": "tempero"}).json()
    assert (r["intervalo_dias"], r["proxima_em"]) == (2, em(2))
    dia(2)
    checar(ana, "umida")
    aprendido = ver(ana)["intervalo_dias"]
    assert ana.patch("/api/plantas/1", json={"forma": "flor"}).json()["intervalo_dias"] == aprendido


@pytest.mark.parametrize("forma", ["cacto", "suculenta"])
def test_cacto_e_suculenta_so_com_o_vaso_todo_seco(ana, forma):
    criar(ana, forma=forma)
    assert "até o fundo" in checar(ana, "seca")["porque"]


def test_nunca_manda_regar_quem_estava_encharcada(ana, dia, make_user):
    """Sequências ao acaso: depois de um excesso, só outra checagem ou uma rega tira a planta da espera."""
    import random

    for semente in range(12):
        sorte = random.Random(semente)
        c = make_user(f"{semente}@x.com")
        dia(0)
        modo = sorte.choice(["simples", "guiado"])
        r = c.post(
            "/api/plantas", json={"apelido": "X", "forma": "haste", "modo": modo, "dias_semana": [1, 4]}
        )
        url, hoje, excesso = f"/api/plantas/{r.json()['id']}", 0, False
        for _ in range(25):
            acao = sorte.choice(["dia", "dia", "checar", "regar", "desfazer", "modo", "dias"])
            if acao == "dia":
                hoje += sorte.randint(1, 5)
                dia(hoje)
            elif acao == "checar":
                terra = sorte.choice(["seca", "umida", "encharcada"])
                folhas = sorte.choice(["normais", "murchas", "amarelas"])
                assert c.post(f"{url}/checagens", json={"terra": terra, "folhas": folhas}).status_code == 200
                excesso = terra == "encharcada" or (terra == "umida" and folhas != "normais")
            elif acao == "regar":
                assert c.post(f"{url}/regas").status_code == 200
                excesso = False
            elif acao == "desfazer":
                assert c.delete(f"{url}/regas/ultima").status_code in (200, 409)
            elif acao == "modo":
                assert c.patch(url, json={"modo": sorte.choice(["simples", "guiado"])}).status_code == 200
            else:
                assert c.patch(url, json={"dias_semana": [sorte.randint(0, 6)]}).status_code == 200
            if excesso:
                assert c.get("/api/plantas").json()[0]["estado"] in ("encharcada", "checar")
