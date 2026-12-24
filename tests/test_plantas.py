from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime

import pytest

from mandacaru import plantas
from mandacaru.db import connect

QUINTA = date(2026, 12, 24)
NOVA = {
    "apelido": "Jiboia da sala",
    "forma": "pendente",
    "especie": "Jiboia",
    "lugar": "sala",
    "dias_semana": [0, 3],
}


@pytest.fixture
def hoje(app):
    """Congela o "hoje" da API; `hoje(d)` muda a data."""

    def _ir(d: date) -> None:
        app.dependency_overrides[plantas.hoje_local] = lambda: d

    _ir(QUINTA)
    return _ir


@pytest.fixture
def ana(hoje, make_user):
    return make_user()


def criar(c, **mudancas) -> dict:
    r = c.post("/api/plantas", json=NOVA | mudancas)
    assert r.status_code == 201, r.text
    return r.json()


def eventos(settings) -> int:
    return connect(settings.db_path).execute("SELECT COUNT(*) FROM eventos").fetchone()[0]


def test_criar_e_listar(ana):
    p = criar(ana)
    assert p == NOVA | {
        "id": p["id"],
        "modo": "simples",
        "intervalo_dias": None,
        "proxima_em": "2026-12-24",
        "estado": "sede",
        "pode_desfazer": False,
    }
    assert ana.get("/api/plantas").json() == [p]


def test_regar_marca_o_proximo_dia(ana):
    p = criar(ana)
    r = ana.post(f"/api/plantas/{p['id']}/regas").json()
    assert (r["proxima_em"], r["estado"], r["pode_desfazer"]) == ("2026-12-28", "bem", True)


def test_regar_duas_vezes_no_dia_conta_uma(ana, settings):
    p = criar(ana)
    primeira = ana.post(f"/api/plantas/{p['id']}/regas").json()
    assert ana.post(f"/api/plantas/{p['id']}/regas").json() == primeira
    assert eventos(settings) == 1


def test_regas_simultaneas_gravam_um_evento(ana, settings):
    p = criar(ana)
    with ThreadPoolExecutor(8) as ex:
        codigos = list(ex.map(lambda _: ana.post(f"/api/plantas/{p['id']}/regas").status_code, range(8)))
    assert codigos == [200] * 8
    assert eventos(settings) == 1


def test_desfazer_devolve_a_data_anterior(ana, hoje):
    p = criar(ana)
    hoje(date(2026, 12, 26))
    ana.post(f"/api/plantas/{p['id']}/regas")
    r = ana.delete(f"/api/plantas/{p['id']}/regas/ultima").json()
    assert (r["proxima_em"], r["estado"], r["pode_desfazer"]) == ("2026-12-24", "sede", False)


def test_desfazer_sem_rega_de_hoje_da_409(ana, hoje):
    p = criar(ana)
    assert ana.delete(f"/api/plantas/{p['id']}/regas/ultima").status_code == 409
    ana.post(f"/api/plantas/{p['id']}/regas")
    hoje(date(2026, 12, 25))
    assert ana.delete(f"/api/plantas/{p['id']}/regas/ultima").status_code == 409


def test_regada_hoje_no_cadastro_comeca_bem_e_pode_desfazer(ana):
    p = criar(ana, ultima_rega="2026-12-24")
    assert (p["proxima_em"], p["estado"], p["pode_desfazer"]) == ("2026-12-28", "bem", True)
    r = ana.delete(f"/api/plantas/{p['id']}/regas/ultima").json()
    assert (r["proxima_em"], r["estado"]) == ("2026-12-24", "sede")


def test_ultima_rega_antiga_nao_muda_o_dia_marcado(ana):
    assert criar(ana, ultima_rega="2026-12-20")["proxima_em"] == "2026-12-24"


def test_ultima_rega_futura_da_422(ana):
    r = ana.post("/api/plantas", json=NOVA | {"ultima_rega": "2026-12-25"})
    assert r.status_code == 422
    assert r.json()["detail"][0]["loc"][-1] == "ultima_rega"


@pytest.mark.parametrize(
    "ruim",
    [
        {"apelido": "   "},
        {"apelido": "x" * 41},
        {"forma": "arvore"},
        {"lugar": "garagem"},
        {"dias_semana": []},
        {"dias_semana": [7]},
        {"dias_semana": [1, 1]},
    ],
)
def test_dados_invalidos_dao_422(ana, ruim):
    assert ana.post("/api/plantas", json=NOVA | ruim).status_code == 422


def test_editar_dias_nao_mexe_em_pendente(ana):
    p = criar(ana)
    r = ana.patch(f"/api/plantas/{p['id']}", json={"dias_semana": [5]}).json()
    assert (r["dias_semana"], r["proxima_em"], r["estado"]) == ([5], "2026-12-24", "sede")


def test_editar_dias_recalcula_quem_esta_bem(ana):
    p = criar(ana)
    ana.post(f"/api/plantas/{p['id']}/regas")
    # Quinta também está marcada, mas ela já foi regada hoje.
    r = ana.patch(f"/api/plantas/{p['id']}", json={"dias_semana": [3, 5]}).json()
    assert r["proxima_em"] == "2026-12-26"


def test_editar_nome_nao_mexe_na_data(ana):
    p = criar(ana)
    ana.post(f"/api/plantas/{p['id']}/regas")
    r = ana.patch(f"/api/plantas/{p['id']}", json={"apelido": "Bia", "especie": None}).json()
    assert (r["apelido"], r["especie"], r["proxima_em"]) == ("Bia", None, "2026-12-28")
    assert r["lugar"] == "sala"  # tela antiga, que não conhece lugares, não tira a planta de onde está
    assert ana.patch(f"/api/plantas/{p['id']}", json={"apelido": None}).status_code == 422


def test_apagar_leva_os_eventos_junto(ana, settings):
    p = criar(ana)
    ana.post(f"/api/plantas/{p['id']}/regas")
    assert ana.delete(f"/api/plantas/{p['id']}").status_code == 204
    assert ana.get("/api/plantas").json() == []
    assert eventos(settings) == 0


def test_outra_pessoa_nao_ve_nem_altera_planta(ana, make_user):
    url = f"/api/plantas/{criar(ana)['id']}"
    bia = make_user("b@x.com")
    assert bia.get("/api/plantas").json() == []
    assert bia.patch(url, json={"apelido": "minha"}).status_code == 404
    assert bia.post(f"{url}/regas").status_code == 404
    assert bia.delete(f"{url}/regas/ultima").status_code == 404
    assert bia.delete(url).status_code == 404
    assert len(ana.get("/api/plantas").json()) == 1


def test_sem_sessao_da_401(client):
    assert client.get("/api/plantas").status_code == 401


def test_hoje_e_o_dia_de_fortaleza():
    assert plantas.dia_local(datetime(2026, 12, 25, 1, 0, tzinfo=UTC), "America/Fortaleza") == QUINTA
    assert plantas.dia_local(datetime(2026, 12, 25, 3, 0, tzinfo=UTC), "America/Fortaleza") == date(
        2026, 12, 25
    )


def test_api_usa_o_dia_de_fortaleza(app, make_user, monkeypatch):
    class Relogio(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 12, 25, 1, 0, tzinfo=UTC)  # 22h do dia 24 em Fortaleza

    monkeypatch.setattr(plantas, "datetime", Relogio)
    assert criar(make_user())["proxima_em"] == "2026-12-24"


def test_desfazer_depois_de_mudar_os_dias_segue_os_dias_novos(ana):
    p = criar(ana, dias_semana=[0])
    ana.post(f"/api/plantas/{p['id']}/regas")
    ana.patch(f"/api/plantas/{p['id']}", json={"dias_semana": [4]})
    assert ana.delete(f"/api/plantas/{p['id']}/regas/ultima").json()["proxima_em"] == "2026-12-25"


def test_sem_lugar_fica_na_varanda_e_da_para_mudar(ana):
    r = ana.post("/api/plantas", json={k: v for k, v in NOVA.items() if k != "lugar"}).json()
    assert r["lugar"] == "varanda"
    mudada = ana.patch(f"/api/plantas/{r['id']}", json={"lugar": "quintal"}).json()
    assert (mudada["lugar"], mudada["proxima_em"]) == ("quintal", r["proxima_em"])
