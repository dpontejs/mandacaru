"""Configuração lida do ambiente."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    db_path: str
    session_secret: str
    invite_code: str
    app_tz: str = "America/Fortaleza"
    cookie_secure: bool = True
    # Pasta com o build do React (web/dist); None = só a API.
    static_dir: str | None = None
    # Web Push (aviso diário): sem as três, o aviso fica desligado e o resto do app funciona.
    vapid_private_key: str | None = None
    vapid_public_key: str | None = None
    vapid_subject: str | None = None

    @classmethod
    def from_env(cls) -> "Settings":
        secret = os.environ.get("SESSION_SECRET", "")
        invite = os.environ.get("INVITE_CODE", "")
        if len(secret) < 32 or not invite:
            raise RuntimeError("Defina SESSION_SECRET (32+ caracteres) e INVITE_CODE.")
        return cls(
            db_path=os.environ.get("DB_PATH", "data/mandacaru.db"),
            session_secret=secret,
            invite_code=invite,
            app_tz=os.environ.get("APP_TZ", "America/Fortaleza"),
            cookie_secure=os.environ.get("COOKIE_SECURE", "true").lower() != "false",
            static_dir=os.environ.get("STATIC_DIR") or None,
            vapid_private_key=os.environ.get("VAPID_PRIVATE_KEY") or None,
            vapid_public_key=os.environ.get("VAPID_PUBLIC_KEY") or None,
            vapid_subject=os.environ.get("VAPID_SUBJECT") or None,
        )
