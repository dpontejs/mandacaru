"""Fábrica da aplicação FastAPI."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

from mandacaru import auth, avisos, plantas, push
from mandacaru.config import Settings
from mandacaru.db import connect, migrate


def create_app(settings: Settings) -> FastAPI:
    s = settings
    ligado = s.vapid_private_key and s.vapid_public_key and s.vapid_subject
    if not ligado and (s.vapid_private_key or s.vapid_public_key or s.vapid_subject):
        push.log.warning("aviso desligado: faltam variáveis VAPID_*")
    enviar = push.criar_envio(s.vapid_private_key, s.vapid_subject) if ligado else None

    @asynccontextmanager
    async def ciclo(app: FastAPI) -> AsyncIterator[None]:
        if enviar is None:
            yield
            return
        app.state.laco = avisos.Laco(s.db_path, s.app_tz, enviar)
        app.state.laco.iniciar()
        yield
        app.state.laco.parar()

    app = FastAPI(title="Mandacaru", lifespan=ciclo)
    app.state.push_ligado = enviar is not None
    app.state.settings = settings
    conn = connect(settings.db_path)
    migrate(conn)
    conn.close()
    app.state.login_limiter = auth.LoginLimiter()
    app.state.signup_limiter = auth.LoginLimiter(max_global=20)
    app.include_router(auth.router)
    app.include_router(plantas.router)
    app.include_router(push.router)
    app.include_router(avisos.router)

    @app.get("/healthz")
    def healthz() -> dict:
        return {"ok": True}

    if settings.static_dir:
        _servir_spa(app, Path(settings.static_dir).resolve())
    return app


def _servir_spa(app: FastAPI, dist: Path) -> None:
    """Serve o build do React; rotas desconhecidas fora de /api devolvem o index.html (React Router)."""
    index = dist / "index.html"

    @app.get("/{caminho:path}", include_in_schema=False)
    def spa(caminho: str) -> FileResponse:
        if caminho == "api" or caminho.startswith("api/"):
            raise HTTPException(404, "Not Found")
        arquivo = (dist / caminho).resolve()
        if caminho and arquivo.is_file() and arquivo.is_relative_to(dist):
            # Os assets têm hash no nome: podem ficar em cache para sempre.
            imutavel = caminho.startswith("assets/")
            cache = "public, max-age=31536000, immutable" if imutavel else "no-cache"
            return FileResponse(arquivo, headers={"Cache-Control": cache})
        if caminho.startswith("assets/"):
            # Asset de um build antigo: 404, nunca o index.html (o navegador recusaria o módulo e o app
            # ficaria em branco).
            raise HTTPException(404, "Not Found")
        # O index sempre revalida, para um deploy novo chegar a quem está com o app aberto.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})


def from_env() -> FastAPI:
    """Entrada de produção."""
    return create_app(Settings.from_env())
