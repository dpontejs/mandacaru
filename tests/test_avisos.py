"""Aviso diário por Web Push: inscrição por aparelho e um push por dia com as plantas pendentes."""

import json
from dataclasses import replace
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from mandacaru.app import create_app
from mandacaru.avisos import avisar
from mandacaru.push import gerar_chaves
from tests.conftest import CONVITE

FUSO = "America/Fortaleza"
TODOS = list(range(7))
IPHONE = "https://web.push.apple.com/iphone"
IPAD = "https://web.push.apple.com/ipad"


@pytest.fixture
def app(settings):
    privada, publica = gerar_chaves()
    return create_app(
        replace(settings, vapid_private_key=privada, vapid_public_key=publica, vapid_subject="mailto:t@x.com")
    )


class Correio:
    """No lugar do serviço de push: guarda o que foi enviado e responde o que o teste mandar."""

    def __init__(self):
        self.enviados = []
        self.resposta = {}

    def __call__(self, inscricao, dados):
        self.enviados.append((inscricao.endpoint, json.loads(dados)["body"]))
        return self.resposta.get(inscricao.endpoint, "ok")


@pytest.fixture
def correio():
    return Correio()


@pytest.fixture
def rodar(settings, correio):
    def _rodar(hora: int, minuto: int = 0, dia: int = 24) -> int:
        agora = datetime(2026, 12, dia, hora, minuto, tzinfo=ZoneInfo(FUSO))
        return avisar(settings.db_path, FUSO, agora, correio)

    return _rodar


@pytest.fixture
def em_24(app):
    from datetime import date

    from mandacaru import plantas

    app.dependency_overrides[plantas.hoje_local] = lambda: date(2026, 12, 24)


def inscrever(c, endpoint=IPHONE):
    r = c.post("/api/push/inscricao", json={"endpoint": endpoint, "keys": {"p256dh": "p", "auth": "a"}})
    assert r.status_code == 204, r.text


def plantar(c, *apelidos, dias=TODOS):
    for apelido in apelidos:
        r = c.post("/api/plantas", json={"apelido": apelido, "forma": "cacto", "dias_semana": dias})
        assert r.status_code == 201


@pytest.fixture
def ana(em_24, make_user):
    c = make_user()
    inscrever(c)
    return c


def test_um_aviso_por_dia_com_todas_as_pendentes(ana, rodar, correio):
    plantar(ana, "Jiboia", "Zami")
    plantar(ana, "Rosinha", dias=[0])
    rodar(8)
    rodar(8, 1)
    assert correio.enviados == [(IPHONE, "Jiboia e Zami estão com sede.")]
    rodar(8, dia=25)
    assert len(correio.enviados) == 2


@pytest.mark.parametrize(
    "apelidos, texto",
    [
        (["Jiboia"], "Jiboia está com sede."),
        (["A", "B", "C"], "A, B e C estão com sede."),
        (["A", "B", "C", "D", "E"], "A, B e mais 3 estão com sede."),
    ],
)
def test_texto_do_aviso(ana, rodar, correio, apelidos, texto):
    plantar(ana, *apelidos)
    rodar(8)
    assert correio.enviados == [(IPHONE, texto)]


def test_antes_da_hora_nao_avisa(ana, rodar, correio):
    plantar(ana, "Jiboia")
    rodar(7, 59)
    assert correio.enviados == []


def test_servidor_que_volta_tarde_ainda_avisa_no_dia(ana, rodar, correio):
    plantar(ana, "Jiboia")
    rodar(15, 20)
    assert len(correio.enviados) == 1


def test_hora_escolhida(ana, rodar, correio):
    plantar(ana, "Jiboia")
    assert ana.get("/api/me").json()["hora_aviso"] == 8
    assert ana.put("/api/avisos/hora", json={"hora": 19}).json() == {"hora": 19}
    assert ana.get("/api/me").json()["hora_aviso"] == 19
    rodar(8)
    assert correio.enviados == []
    rodar(19)
    assert len(correio.enviados) == 1
    assert ana.put("/api/avisos/hora", json={"hora": 24}).status_code == 422


def test_sem_pendente_nao_avisa_nem_depois_ao_cadastrar(ana, rodar, correio):
    rodar(8)
    plantar(ana, "Jiboia")  # vence hoje, mas quem acabou de cadastrar já está com o app aberto
    rodar(9)
    assert correio.enviados == []
    rodar(8, dia=25)
    assert len(correio.enviados) == 1


def test_regada_antes_da_hora_nao_entra(ana, rodar, correio):
    plantar(ana, "Jiboia")
    ana.post("/api/plantas/1/regas")
    rodar(8)
    assert correio.enviados == []


def test_todos_os_aparelhos_recebem_e_o_expirado_sai(ana, rodar, correio):
    inscrever(ana, IPAD)
    plantar(ana, "Jiboia")
    correio.resposta[IPAD] = "gone"
    rodar(8)
    assert [e for e, _ in correio.enviados] == [IPHONE, IPAD]
    rodar(8, dia=25)
    assert [e for e, _ in correio.enviados] == [IPHONE, IPAD, IPHONE]


def test_falha_no_envio_tenta_de_novo_no_mesmo_dia(ana, rodar, correio):
    plantar(ana, "Jiboia")
    correio.resposta[IPHONE] = "erro"
    rodar(8)
    correio.resposta.clear()
    rodar(8, 1)
    rodar(8, 2)
    assert len(correio.enviados) == 2


def test_cada_pessoa_recebe_so_as_suas(ana, make_user, rodar, correio):
    bia = make_user("b@x.com")
    inscrever(bia, IPAD)
    plantar(ana, "Jiboia")
    plantar(bia, "Zami")
    rodar(8)
    assert sorted(correio.enviados) == [(IPAD, "Zami está com sede."), (IPHONE, "Jiboia está com sede.")]


def test_aparelho_passa_para_quem_entrou_nele(ana, make_user, rodar, correio):
    bia = make_user("b@x.com")
    inscrever(bia, IPHONE)
    plantar(ana, "Jiboia")
    rodar(8)
    assert correio.enviados == []


def test_desinscrever_so_o_proprio_aparelho(ana, make_user, rodar, correio):
    plantar(ana, "Jiboia")
    bia = make_user("b@x.com")
    assert bia.request("DELETE", "/api/push/inscricao", json={"endpoint": IPHONE}).status_code == 204
    rodar(8)
    assert len(correio.enviados) == 1
    ana.request("DELETE", "/api/push/inscricao", json={"endpoint": IPHONE})
    rodar(8, dia=25)
    assert len(correio.enviados) == 1


@pytest.mark.parametrize(
    "url",
    [
        "http://web.push.apple.com/x",
        "https://localhost/x",
        "https://push.apple.com.mal.com/x",
        "https://web.push.apple.com:8000/x",
    ],
)
def test_so_aceita_servico_de_push_conhecido(ana, url):
    r = ana.post("/api/push/inscricao", json={"endpoint": url, "keys": {"p256dh": "p", "auth": "a"}})
    assert r.status_code == 422


def test_chave_publica_e_login(app, ana):
    assert ana.get("/api/push/chave").json() == {"chave": app.state.settings.vapid_public_key}
    assert TestClient(app).get("/api/push/chave").status_code == 401
    assert TestClient(app).put("/api/avisos/hora", json={"hora": 9}).status_code == 401


def test_sem_chaves_o_push_fica_desligado(settings):
    c = TestClient(create_app(settings))
    c.post("/api/auth/signup", json={"email": "a@x.com", "senha": "senha-forte-1", "convite": CONVITE})
    assert c.get("/api/push/chave").status_code == 404


def test_laco_sobe_e_para_com_o_app(app):
    with TestClient(app) as c:
        assert c.get("/healthz").json() == {"ok": True}
        assert app.state.laco.vivo()
    assert not app.state.laco.vivo()
