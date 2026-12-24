"""O aviso do dia: um push por pessoa, na hora que ela escolheu, com todas as plantas com sede.

Um laço dentro do próprio app acorda a cada minuto (o app roda num processo só). O dia é reservado no banco
antes do envio, então o aviso não se repete nem depois de reiniciar; se o servidor voltar depois da hora, ele
sai no mesmo dia. Se o app cair no meio de um envio, o aviso daquela pessoa se perde naquele dia.

shortcut: envia um aparelho por vez, com até 10 s cada; trocar por envio em paralelo se passar de umas dezenas
de pessoas.
"""

import json
import logging
import sqlite3
import threading
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from mandacaru.auth import UserId
from mandacaru.db import Db, connect
from mandacaru.push import Enviar, Inscricao, inscricoes

log = logging.getLogger("mandacaru.avisos")
router = APIRouter(prefix="/api/avisos")


# Aviso que falhou volta a ser tentado nos minutos múltiplos deste.
REPETIR_MIN = 15


class HoraIn(BaseModel):
    hora: int = Field(ge=0, le=23)


@router.put("/hora")
def mudar_hora(dados: HoraIn, request: Request, user_id: UserId, db: Db) -> dict:
    db.execute("UPDATE users SET hora_aviso = ? WHERE id = ?", (dados.hora, user_id))
    local = datetime.now(UTC).astimezone(ZoneInfo(request.app.state.settings.app_tz))
    if dados.hora > local.hour:
        # A hora nova ainda vem hoje: se nada chegou, o aviso de hoje volta a valer.
        db.execute(
            "DELETE FROM avisos_enviados WHERE user_id = ? AND data = ? AND resultado != 'enviado'",
            (user_id, local.date().isoformat()),
        )
    return {"hora": dados.hora}


def _texto(apelidos: list[str]) -> str:
    if len(apelidos) == 1:
        return f"{apelidos[0]} está com sede."
    if len(apelidos) <= 3:
        return f"{', '.join(apelidos[:-1])} e {apelidos[-1]} estão com sede."
    return f"{apelidos[0]}, {apelidos[1]} e mais {len(apelidos) - 2} estão com sede."


def _avisar_pessoa(db: sqlite3.Connection, user_id: int, dia: str, repetir: bool, enviar: Enviar) -> bool:
    destinos = inscricoes(db, user_id)
    if not destinos:
        return False
    # Reserva mesmo sem planta com sede: quem cadastra uma à tarde já está com o app aberto, e um push um
    # minuto depois só atrapalharia.
    reservou = db.execute(
        "INSERT INTO avisos_enviados (user_id, data, resultado) VALUES (?, ?, 'tentando') "
        "ON CONFLICT DO UPDATE SET resultado = 'tentando' WHERE resultado = 'falhou' AND ? RETURNING 1",
        (user_id, dia, repetir),
    ).fetchone()
    if not reservou:
        return False
    resultado = _enviar_a_todos(db, user_id, dia, destinos, enviar)
    db.execute(
        "UPDATE avisos_enviados SET resultado = ? WHERE user_id = ? AND data = ?", (resultado, user_id, dia)
    )
    return resultado == "enviado"


def _enviar_a_todos(
    db: sqlite3.Connection, user_id: int, dia: str, destinos: list[Inscricao], enviar: Enviar
) -> str:
    apelidos = [
        r["apelido"]
        for r in db.execute(
            "SELECT apelido FROM plantas WHERE user_id = ? AND proxima_em <= ? ORDER BY proxima_em, id",
            (user_id, dia),
        )
    ]
    if not apelidos:
        return "nada"
    dados = json.dumps(
        {"title": "Hora de regar", "body": _texto(apelidos), "url": "/", "tag": "rega"}, ensure_ascii=False
    )
    respostas = []
    for destino in destinos:
        respostas.append(enviar(destino, dados))
        if respostas[-1] == "gone":
            db.execute("DELETE FROM push_inscricoes WHERE endpoint = ?", (destino.endpoint,))
    if "ok" in respostas:
        return "enviado"
    return "falhou" if "erro" in respostas else "recusado"


def avisar(db_path: str, fuso: str, agora: datetime, enviar: Enviar) -> int:
    """Uma volta do laço. Devolve quantas pessoas foram avisadas."""
    local = agora.astimezone(ZoneInfo(fuso))
    repetir = local.minute % REPETIR_MIN == 0
    db = connect(db_path)
    try:
        pessoas = db.execute(
            "SELECT id FROM users WHERE hora_aviso <= ? ORDER BY id", (local.hour,)
        ).fetchall()
        avisadas = 0
        for p in pessoas:
            try:
                avisadas += _avisar_pessoa(db, p["id"], local.date().isoformat(), repetir, enviar)
            except Exception:
                log.exception("aviso da pessoa %s falhou", p["id"])
        return avisadas
    finally:
        db.close()


class Laco:
    def __init__(self, db_path: str, fuso: str, enviar: Enviar):
        self.db_path, self.fuso, self.enviar = db_path, fuso, enviar
        self._parar = threading.Event()
        self._thread = threading.Thread(target=self._rodar, name="avisos", daemon=True)

    def iniciar(self) -> None:
        self._thread.start()

    def parar(self) -> None:
        self._parar.set()
        self._thread.join(timeout=5)

    def vivo(self) -> bool:
        return self._thread.is_alive()

    def _rodar(self) -> None:
        while not self._parar.is_set():
            try:
                avisar(self.db_path, self.fuso, datetime.now().astimezone(), self.enviar)
            except Exception:
                log.exception("volta do laço de avisos falhou")
            self._parar.wait(60 - datetime.now().second + 1)  # logo depois da virada do minuto
