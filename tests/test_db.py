from mandacaru.db import connect, migrate


def test_migrar_duas_vezes_nao_repete(tmp_path):
    conn = connect(str(tmp_path / "t.db"))
    assert "001_inicial.sql" in migrate(conn)
    assert migrate(conn) == []


def test_chaves_estrangeiras_ligadas(tmp_path):
    conn = connect(str(tmp_path / "t.db"))
    assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1


def test_plantas_antigas_ficam_na_varanda(tmp_path, monkeypatch):
    """Produção já tem plantas de antes dos lugares."""
    from mandacaru import db

    novas = db.MIGRATIONS_DIR
    antigas = tmp_path / "antigas"
    antigas.mkdir()
    for nome in ("001_inicial.sql", "002_plantas.sql", "003_avisos.sql"):
        (antigas / nome).write_text((novas / nome).read_text())
    conn = connect(str(tmp_path / "t.db"))
    monkeypatch.setattr(db, "MIGRATIONS_DIR", antigas)
    migrate(conn)
    conn.execute("INSERT INTO users (email, senha_hash, criado_em) VALUES ('a', 'b', 'c')")
    conn.execute(
        "INSERT INTO plantas (user_id, apelido, forma, dias_semana, proxima_em, criado_em) "
        "VALUES (1, 'Jiboia', 'pendente', '[0]', '2026-12-28', 'c')"
    )
    monkeypatch.setattr(db, "MIGRATIONS_DIR", novas)
    assert "004_lugares.sql" in migrate(conn)
    assert conn.execute("SELECT apelido, lugar FROM plantas").fetchone()["lugar"] == "varanda"
