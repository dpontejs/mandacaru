from mandacaru.db import connect, migrate


def test_migrar_duas_vezes_nao_repete(tmp_path):
    conn = connect(str(tmp_path / "t.db"))
    assert "001_inicial.sql" in migrate(conn)
    assert migrate(conn) == []


def test_chaves_estrangeiras_ligadas(tmp_path):
    conn = connect(str(tmp_path / "t.db"))
    assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1
