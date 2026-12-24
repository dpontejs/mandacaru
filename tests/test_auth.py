from fastapi.testclient import TestClient

from tests.conftest import CONVITE

SENHA = "senha-forte-1"


def signup(client, email="a@x.com", senha=SENHA, convite=CONVITE):
    return client.post("/api/auth/signup", json={"email": email, "senha": senha, "convite": convite})


def login(client, senha=SENHA, email="a@x.com"):
    return client.post("/api/auth/login", json={"email": email, "senha": senha})


def test_cadastro_abre_a_sessao(client):
    assert signup(client).status_code == 201
    assert client.get("/api/me").json() == {"email": "a@x.com", "hora_aviso": 8}


def test_cadastro_exige_convite(client):
    assert signup(client, convite="errado").status_code == 403
    assert client.get("/api/me").status_code == 401


def test_email_repetido_mesmo_com_outra_caixa(client):
    signup(client)
    assert signup(TestClient(client.app), email=" A@X.com ").status_code == 409


def test_senha_curta_e_recusada(client):
    assert signup(client, senha="1234567").status_code == 422


def test_login_errado_da_401(client):
    signup(client)
    novo = TestClient(client.app)
    assert login(novo, senha="errada-123").status_code == 401
    assert login(novo, email="ninguem@x.com").status_code == 401
    assert login(novo).status_code == 200
    assert novo.get("/api/me").status_code == 200


def test_sem_sessao_da_401(client):
    assert client.get("/api/me").status_code == 401
    client.cookies.set("mandacaru_session", "lixo.assinatura.errada")
    assert client.get("/api/me").status_code == 401


def test_sair_encerra_a_sessao(client):
    signup(client)
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/me").status_code == 401


def test_cinco_falhas_bloqueiam(client):
    signup(client)
    novo = TestClient(client.app)
    for _ in range(5):
        assert login(novo, senha="errada-123").status_code == 401
    assert login(novo).status_code == 429


def test_build_do_react_e_servido_sem_vazar_arquivos(settings, tmp_path):
    from dataclasses import replace

    from mandacaru.app import create_app

    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<div id=root>")
    (tmp_path / "segredo.txt").write_text("segredo")
    c = TestClient(create_app(replace(settings, static_dir=str(dist))))
    assert "root" in c.get("/planta/nova").text
    assert c.get("/api/nada").status_code == 404
    assert c.get("/assets/velho.js").status_code == 404
    assert "segredo" not in c.get("/%2e%2e/segredo.txt").text
