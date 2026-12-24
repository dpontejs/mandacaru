"""Web Push: as inscrições dos aparelhos e o envio com VAPID (RFC 8292).

`enviar(inscricao, dados)` devolve "ok", "gone" (a inscrição expirou: quem chamou apaga) ou "erro".
"""

import base64
import logging
import sys
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated
from urllib.parse import urlsplit

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, Body, Depends, HTTPException, Request, Response
from pydantic import AfterValidator, BaseModel, Field

from mandacaru.auth import UserId
from mandacaru.db import Db

log = logging.getLogger("mandacaru.push")


@dataclass(frozen=True)
class Inscricao:
    endpoint: str
    p256dh: str
    auth: str


Enviar = Callable[[Inscricao, str], str]


def _b64url(dados: bytes) -> str:
    return base64.urlsafe_b64encode(dados).rstrip(b"=").decode()


def gerar_chaves() -> tuple[str, str]:
    """(chave privada em DER, chave pública), em base64url. Uso: python -m mandacaru.push chaves"""
    chave = ec.generate_private_key(ec.SECP256R1())
    privada = chave.private_bytes(
        serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
    publica = chave.public_key().public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return _b64url(privada), _b64url(publica)


def criar_envio(chave_privada: str, assunto: str) -> Enviar:
    from py_vapid import Vapid02  # "vapid t=…, k=…" (RFC 8292), o formato que o serviço da Apple espera
    from pywebpush import WebPushException, webpush

    vapid = Vapid02.from_string(private_key=chave_privada)

    def enviar(inscricao: Inscricao, dados: str) -> str:
        try:
            webpush(
                subscription_info={
                    "endpoint": inscricao.endpoint,
                    "keys": {"p256dh": inscricao.p256dh, "auth": inscricao.auth},
                },
                data=dados,
                vapid_private_key=vapid,
                vapid_claims={"sub": assunto},  # o pywebpush acrescenta aud/exp: um dict novo por envio
                ttl=12 * 3600,  # celular desligado na hora ainda recebe mais tarde
                headers={"Urgency": "high"},  # sem isso a Apple pode atrasar ou agrupar (modo de economia)
                timeout=10,
            )
        except WebPushException as e:
            codigo = e.response.status_code if e.response is not None else None
            log.warning("push para %s falhou: %s", inscricao.endpoint[:40], codigo or e)
            return "gone" if codigo in (404, 410) else "erro"
        except Exception:
            log.exception("push para %s falhou", inscricao.endpoint[:40])
            return "erro"
        return "ok"

    return enviar


def inscricoes(db, user_id: int) -> list[Inscricao]:
    linhas = db.execute(
        "SELECT endpoint, p256dh, auth FROM push_inscricoes WHERE user_id = ? ORDER BY id", (user_id,)
    ).fetchall()
    return [Inscricao(r["endpoint"], r["p256dh"], r["auth"]) for r in linhas]


def _ligado(request: Request) -> None:
    if not request.app.state.push_ligado:
        raise HTTPException(404, "aviso por push desligado neste servidor")


router = APIRouter(prefix="/api/push", dependencies=[Depends(_ligado)])


class Chaves(BaseModel):
    p256dh: str = Field(min_length=1, max_length=200)
    auth: str = Field(min_length=1, max_length=100)


# O servidor faz POST no endpoint da inscrição: só os serviços de push dos navegadores, nunca um endereço
# qualquer (seria um jeito de um usuário fazer o servidor bater na rede interna).
SERVICOS_PUSH = ("push.apple.com", "fcm.googleapis.com", "push.services.mozilla.com", "notify.windows.com")


def _endpoint_de_push(url: str) -> str:
    partes = urlsplit(url)
    host = partes.hostname or ""
    conhecido = any(host == s or host.endswith("." + s) for s in SERVICOS_PUSH)
    if partes.scheme != "https" or partes.username or partes.port not in (None, 443) or not conhecido:
        raise ValueError("endpoint fora dos serviços de push conhecidos")
    return url


class InscricaoIn(BaseModel):
    endpoint: Annotated[str, Field(max_length=1000), AfterValidator(_endpoint_de_push)]
    keys: Chaves


@router.get("/chave")
def rota_chave(request: Request, user_id: UserId) -> dict:
    return {"chave": request.app.state.settings.vapid_public_key}


@router.post("/inscricao", status_code=204)
def rota_inscrever(dados: InscricaoIn, user_id: UserId, db: Db) -> Response:
    db.execute(
        "INSERT INTO push_inscricoes (user_id, endpoint, p256dh, auth, criado_em) VALUES (?, ?, ?, ?, ?) "
        "ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, "
        "auth = excluded.auth",
        (user_id, dados.endpoint, dados.keys.p256dh, dados.keys.auth, datetime.now(UTC).isoformat()),
    )
    return Response(status_code=204)


@router.delete("/inscricao", status_code=204)
def rota_desinscrever(
    endpoint: Annotated[str, Body(embed=True, max_length=1000)], user_id: UserId, db: Db
) -> Response:
    db.execute("DELETE FROM push_inscricoes WHERE user_id = ? AND endpoint = ?", (user_id, endpoint))
    return Response(status_code=204)


if __name__ == "__main__":
    if sys.argv[1:] == ["chaves"]:
        privada, publica = gerar_chaves()
        print(f"VAPID_PRIVATE_KEY={privada}\nVAPID_PUBLIC_KEY={publica}")
    else:
        print("uso: python -m mandacaru.push chaves")
