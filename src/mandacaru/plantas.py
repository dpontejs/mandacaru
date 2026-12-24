"""Plantas da pessoa logada: cadastro, rega e desfazer."""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from mandacaru import agenda
from mandacaru.auth import UserId
from mandacaru.db import Db

router = APIRouter(prefix="/api/plantas")

Forma = Literal[
    "pendente",
    "samambaia",
    "folha_em_pe",
    "folha_grande",
    "haste",
    "tempero",
    "cacto",
    "suculenta",
    "flor",
]

Lugar = Literal["varanda", "sala", "cozinha", "quintal"]


def dia_local(agora: datetime, fuso: str) -> date:
    return agora.astimezone(ZoneInfo(fuso)).date()


def hoje_local(request: Request) -> date:
    return dia_local(datetime.now(UTC), request.app.state.settings.app_tz)


Hoje = Annotated[date, Depends(hoje_local)]


def _dias(dias: list[int]) -> list[int]:
    if len(set(dias)) != len(dias):
        raise ValueError("dia repetido")
    return sorted(dias)


Apelido = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Especie = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
Dias = Annotated[
    list[Annotated[int, Field(ge=0, le=6)]], Field(min_length=1, max_length=7), AfterValidator(_dias)
]


class PlantaIn(BaseModel):
    apelido: Apelido
    forma: Forma
    especie: Especie | None = None
    lugar: Lugar = "varanda"
    dias_semana: Dias
    ultima_rega: date | None = None


class PlantaPatch(BaseModel):
    """Só os campos enviados mudam; `especie: null` apaga a espécie, os outros não aceitam null."""

    apelido: Apelido = ""
    forma: Forma = "pendente"
    especie: Especie | None = None
    lugar: Lugar = "varanda"
    dias_semana: Dias = []


class PlantaOut(BaseModel):
    id: int
    apelido: str
    forma: Forma
    especie: str | None
    lugar: Lugar
    dias_semana: list[int]
    proxima_em: date
    estado: agenda.Estado
    pode_desfazer: bool


@contextmanager
def _transacao(db: sqlite3.Connection) -> Iterator[None]:
    """Trava a escrita desde a leitura: dois toques ao mesmo tempo não gravam duas regas."""
    db.execute("BEGIN IMMEDIATE")
    try:
        yield
    except BaseException:
        db.execute("ROLLBACK")
        raise
    db.execute("COMMIT")


def _buscar(db: sqlite3.Connection, user_id: int, planta_id: int) -> sqlite3.Row:
    linha = db.execute("SELECT * FROM plantas WHERE id = ? AND user_id = ?", (planta_id, user_id)).fetchone()
    if linha is None:
        raise HTTPException(404, "planta_nao_encontrada")
    return linha


def _rega_de_hoje(db: sqlite3.Connection, planta_id: int, hoje: date) -> sqlite3.Row | None:
    """O último evento, se for a rega de hoje."""
    ultimo = db.execute(
        "SELECT * FROM eventos WHERE planta_id = ? ORDER BY id DESC LIMIT 1", (planta_id,)
    ).fetchone()
    e_rega_de_hoje = ultimo and ultimo["tipo"] == "rega" and ultimo["data"] == hoje.isoformat()
    return ultimo if e_rega_de_hoje else None


def _saida(db: sqlite3.Connection, p: sqlite3.Row, hoje: date) -> PlantaOut:
    proxima = date.fromisoformat(p["proxima_em"])
    return PlantaOut(
        id=p["id"],
        apelido=p["apelido"],
        forma=p["forma"],
        especie=p["especie"],
        lugar=p["lugar"],
        dias_semana=json.loads(p["dias_semana"]),
        proxima_em=proxima,
        estado=agenda.estado(proxima, hoje),
        pode_desfazer=_rega_de_hoje(db, p["id"], hoje) is not None,
    )


def _gravar_rega(db: sqlite3.Connection, planta_id: int, dia: date, proxima_antes: str) -> None:
    db.execute(
        "INSERT INTO eventos (planta_id, tipo, data, proxima_antes, criado_em) VALUES (?, 'rega', ?, ?, ?)",
        (planta_id, dia.isoformat(), proxima_antes, datetime.now(UTC).isoformat()),
    )


def _mudar_data(db: sqlite3.Connection, planta_id: int, proxima: str) -> None:
    db.execute("UPDATE plantas SET proxima_em = ? WHERE id = ?", (proxima, planta_id))


@router.get("")
def listar(user_id: UserId, db: Db, hoje: Hoje) -> list[PlantaOut]:
    linhas = db.execute("SELECT * FROM plantas WHERE user_id = ? ORDER BY id", (user_id,)).fetchall()
    return [_saida(db, p, hoje) for p in linhas]


@router.post("", status_code=201)
def criar(dados: PlantaIn, user_id: UserId, db: Db, hoje: Hoje) -> PlantaOut:
    if dados.ultima_rega and dados.ultima_rega > hoje:
        # Mesmo formato do 422 do pydantic, para o formulário marcar o campo.
        raise HTTPException(
            422,
            [{"loc": ["body", "ultima_rega"], "msg": "não pode ser no futuro", "type": "data_futura"}],
        )
    proxima = agenda.primeira_data(dados.dias_semana, hoje, dados.ultima_rega == hoje)
    with _transacao(db):
        planta_id = db.execute(
            "INSERT INTO plantas "
            "(user_id, apelido, forma, especie, lugar, dias_semana, proxima_em, criado_em) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                user_id,
                dados.apelido,
                dados.forma,
                dados.especie,
                dados.lugar,
                json.dumps(dados.dias_semana),
                proxima.isoformat(),
                datetime.now(UTC).isoformat(),
            ),
        ).lastrowid
        if dados.ultima_rega:
            antes = agenda.primeira_data(dados.dias_semana, hoje, regou_hoje=False)
            _gravar_rega(db, planta_id, dados.ultima_rega, antes.isoformat())
    return _saida(db, _buscar(db, user_id, planta_id), hoje)


@router.patch("/{planta_id}")
def editar(planta_id: int, dados: PlantaPatch, user_id: UserId, db: Db, hoje: Hoje) -> PlantaOut:
    mudancas = dados.model_dump(exclude_unset=True)
    with _transacao(db):
        p = dict(_buscar(db, user_id, planta_id)) | mudancas
        if "dias_semana" in mudancas:
            # Pendente continua pendente: mudar os dias não faz a sede sumir.
            if agenda.estado(date.fromisoformat(p["proxima_em"]), hoje) == "bem":
                regou = _rega_de_hoje(db, planta_id, hoje) is not None
                p["proxima_em"] = agenda.primeira_data(p["dias_semana"], hoje, regou).isoformat()
            p["dias_semana"] = json.dumps(p["dias_semana"])
        db.execute(
            "UPDATE plantas SET apelido = ?, forma = ?, especie = ?, lugar = ?, dias_semana = ?, "
            "proxima_em = ? WHERE id = ?",
            (
                p["apelido"],
                p["forma"],
                p["especie"],
                p["lugar"],
                p["dias_semana"],
                p["proxima_em"],
                planta_id,
            ),
        )
    return _saida(db, _buscar(db, user_id, planta_id), hoje)


@router.delete("/{planta_id}", status_code=204)
def apagar(planta_id: int, user_id: UserId, db: Db) -> None:
    _buscar(db, user_id, planta_id)
    db.execute("DELETE FROM plantas WHERE id = ?", (planta_id,))


@router.post("/{planta_id}/regas")
def regar(planta_id: int, user_id: UserId, db: Db, hoje: Hoje) -> PlantaOut:
    """Repetir no mesmo dia não grava outra rega."""
    with _transacao(db):
        p = _buscar(db, user_id, planta_id)
        if _rega_de_hoje(db, planta_id, hoje) is None:
            _gravar_rega(db, planta_id, hoje, p["proxima_em"])
            _mudar_data(db, planta_id, agenda.proxima_marcada(json.loads(p["dias_semana"]), hoje).isoformat())
    return _saida(db, _buscar(db, user_id, planta_id), hoje)


@router.delete("/{planta_id}/regas/ultima")
def desfazer(planta_id: int, user_id: UserId, db: Db, hoje: Hoje) -> PlantaOut:
    with _transacao(db):
        p = _buscar(db, user_id, planta_id)
        rega = _rega_de_hoje(db, planta_id, hoje)
        if rega is None:
            raise HTTPException(409, "nada_para_desfazer")
        db.execute("DELETE FROM eventos WHERE id = ?", (rega["id"],))
        antes = date.fromisoformat(rega["proxima_antes"])
        if antes > hoje:
            # Os dias podem ter mudado depois da rega: a data antiga talvez nem seja mais um dia marcado.
            antes = agenda.primeira_data(json.loads(p["dias_semana"]), hoje, regou_hoje=False)
        _mudar_data(db, planta_id, antes.isoformat())
    return _saida(db, _buscar(db, user_id, planta_id), hoje)
