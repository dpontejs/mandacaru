"""Plantas da pessoa logada: cadastro, rega e desfazer."""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from mandacaru import agenda, cuidados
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
Dias = Annotated[list[Annotated[int, Field(ge=0, le=6)]], Field(max_length=7), AfterValidator(_dias)]


class PlantaIn(BaseModel):
    apelido: Apelido
    forma: Forma
    especie: Especie | None = None
    lugar: Lugar = "varanda"
    modo: agenda.Modo = "simples"
    dias_semana: Dias = []
    ultima_rega: date | None = None


class PlantaPatch(BaseModel):
    """Só os campos enviados mudam; `especie: null` apaga a espécie, os outros não aceitam null."""

    apelido: Apelido = ""
    forma: Forma = "pendente"
    especie: Especie | None = None
    lugar: Lugar = "varanda"
    modo: agenda.Modo = "simples"
    dias_semana: Dias = []


class PlantaOut(BaseModel):
    id: int
    apelido: str
    forma: Forma
    especie: str | None
    lugar: Lugar
    modo: agenda.Modo
    dias_semana: list[int]
    intervalo_dias: int | None
    proxima_em: date
    estado: agenda.Estado
    pode_desfazer: bool


class ChecagemIn(BaseModel):
    terra: agenda.Terra
    folhas: agenda.Folhas


class ChecagemOut(BaseModel):
    veredito: Literal["regar", "esperar"]
    titulo: str
    porque: str
    planta: PlantaOut


def _erro_no_campo(campo: str, msg: str) -> HTTPException:
    """422 no formato do pydantic, para o formulário marcar o campo."""
    return HTTPException(422, [{"loc": ["body", campo], "msg": msg, "type": "value_error"}])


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


def _ultimo_evento(db: sqlite3.Connection, planta_id: int) -> sqlite3.Row | None:
    return db.execute(
        "SELECT * FROM eventos WHERE planta_id = ? ORDER BY id DESC LIMIT 1", (planta_id,)
    ).fetchone()


def _de_hoje(evento: sqlite3.Row | None, tipo: str, hoje: date) -> bool:
    return evento is not None and evento["tipo"] == tipo and evento["data"] == hoje.isoformat()


def _ultima_rega(db: sqlite3.Connection, planta_id: int) -> date | None:
    data = db.execute(
        "SELECT MAX(data) FROM eventos WHERE planta_id = ? AND tipo = 'rega'", (planta_id,)
    ).fetchone()[0]
    return date.fromisoformat(data) if data else None


def _ja_achou_seca(db: sqlite3.Connection, planta_id: int) -> bool:
    """Alguma checagem depois da última rega encontrou a terra seca?"""
    return (
        db.execute(
            "SELECT 1 FROM eventos WHERE planta_id = ? AND terra = 'seca' AND id > "
            "COALESCE((SELECT MAX(id) FROM eventos WHERE planta_id = ? AND tipo = 'rega'), 0)",
            (planta_id, planta_id),
        ).fetchone()
        is not None
    )


def _pediu_espera(evento: sqlite3.Row | None) -> bool:
    """A checagem sugeriu excesso: a data dela não muda com a agenda."""
    return _e_checagem(evento) and agenda.avaliar(evento["terra"], evento["folhas"]).excesso


def _estado(p: sqlite3.Row | dict, ultimo: sqlite3.Row | None, hoje: date) -> agenda.Estado:
    checagem = agenda.avaliar(ultimo["terra"], ultimo["folhas"]) if _e_checagem(ultimo) else None
    return agenda.estado(date.fromisoformat(p["proxima_em"]), hoje, p["modo"], checagem)


def _e_checagem(evento: sqlite3.Row | None) -> bool:
    return evento is not None and evento["tipo"] == "checagem"


def pendentes(db: sqlite3.Connection, user_id: int, hoje: date) -> list[tuple[str, agenda.Estado]]:
    """Apelido e estado de quem precisa de alguém hoje, da mais atrasada para a mais nova."""
    linhas = db.execute(
        "SELECT * FROM plantas WHERE user_id = ? AND proxima_em <= ? ORDER BY proxima_em, id",
        (user_id, hoje.isoformat()),
    ).fetchall()
    return [(p["apelido"], _estado(p, _ultimo_evento(db, p["id"]), hoje)) for p in linhas]


def _saida(db: sqlite3.Connection, p: sqlite3.Row, hoje: date) -> PlantaOut:
    ultimo = _ultimo_evento(db, p["id"])
    return PlantaOut(
        id=p["id"],
        apelido=p["apelido"],
        forma=p["forma"],
        especie=p["especie"],
        lugar=p["lugar"],
        modo=p["modo"],
        dias_semana=json.loads(p["dias_semana"]),
        intervalo_dias=p["intervalo_dias"],
        proxima_em=p["proxima_em"],
        estado=_estado(p, ultimo, hoje),
        pode_desfazer=_de_hoje(ultimo, "rega", hoje),
    )


def _gravar_rega(db: sqlite3.Connection, planta_id: int, dia: date, proxima_antes: str) -> None:
    db.execute(
        "INSERT INTO eventos (planta_id, tipo, data, proxima_antes, criado_em) VALUES (?, 'rega', ?, ?, ?)",
        (planta_id, dia.isoformat(), proxima_antes, datetime.now(UTC).isoformat()),
    )


def _primeira_data(
    modo: agenda.Modo, dias: list[int], intervalo: int | None, hoje: date, ultima_rega: date | None
) -> date:
    if modo == "simples":
        return agenda.primeira_data(dias, hoje, ultima_rega == hoje)
    return max(hoje, ultima_rega + timedelta(days=intervalo)) if ultima_rega else hoje


def _respeitar_espera(proxima: date, p: dict, ultimo: sqlite3.Row | None) -> date:
    """Terra úmida na última checagem: a agenda nova não chama antes da espera pedida por ela."""
    if not _e_checagem(ultimo):
        return proxima
    volta = date.fromisoformat(ultimo["data"]) + timedelta(
        days=agenda.dias_de_espera(p["modo"], p["intervalo_dias"])
    )
    if proxima >= volta:
        return proxima
    return agenda.primeira_data(p["dias_semana"], volta, False) if p["modo"] == "simples" else volta


def _mudar_data(db: sqlite3.Connection, planta_id: int, proxima: str) -> None:
    db.execute("UPDATE plantas SET proxima_em = ? WHERE id = ?", (proxima, planta_id))


@router.get("")
def listar(user_id: UserId, db: Db, hoje: Hoje) -> list[PlantaOut]:
    linhas = db.execute("SELECT * FROM plantas WHERE user_id = ? ORDER BY id", (user_id,)).fetchall()
    return [_saida(db, p, hoje) for p in linhas]


@router.post("", status_code=201)
def criar(dados: PlantaIn, user_id: UserId, db: Db, hoje: Hoje) -> PlantaOut:
    if dados.ultima_rega and dados.ultima_rega > hoje:
        raise _erro_no_campo("ultima_rega", "não pode ser no futuro")
    if dados.modo == "simples" and not dados.dias_semana:
        raise _erro_no_campo("dias_semana", "marque pelo menos um dia")
    guiado = dados.modo == "guiado"
    intervalo = agenda.intervalo_inicial(dados.forma) if guiado else None
    proxima = _primeira_data(dados.modo, dados.dias_semana, intervalo, hoje, dados.ultima_rega)
    with _transacao(db):
        planta_id = db.execute(
            "INSERT INTO plantas "
            "(user_id, apelido, forma, especie, lugar, modo, intervalo_dias, dias_semana, proxima_em, "
            "criado_em) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                user_id,
                dados.apelido,
                dados.forma,
                dados.especie,
                dados.lugar,
                dados.modo,
                intervalo,
                json.dumps(dados.dias_semana),
                proxima.isoformat(),
                datetime.now(UTC).isoformat(),
            ),
        ).lastrowid
        if dados.ultima_rega:
            antes = _primeira_data(dados.modo, dados.dias_semana, intervalo, hoje, None)
            _gravar_rega(db, planta_id, dados.ultima_rega, antes.isoformat())
    return _saida(db, _buscar(db, user_id, planta_id), hoje)


@router.patch("/{planta_id}")
def editar(planta_id: int, dados: PlantaPatch, user_id: UserId, db: Db, hoje: Hoje) -> PlantaOut:
    mudancas = dados.model_dump(exclude_unset=True)
    with _transacao(db):
        atual = dict(_buscar(db, user_id, planta_id))
        atual["dias_semana"] = json.loads(atual["dias_semana"])
        p = atual | mudancas
        if p["modo"] == "simples" and not p["dias_semana"]:
            raise _erro_no_campo("dias_semana", "marque pelo menos um dia")
        if p["modo"] == "guiado" and p["intervalo_dias"] is None:
            p["intervalo_dias"] = agenda.intervalo_inicial(p["forma"])
        ultimo = _ultimo_evento(db, planta_id)
        corrigiu_forma = (
            p["forma"] != atual["forma"]
            and p["modo"] == "guiado"
            and not db.execute(
                "SELECT 1 FROM eventos WHERE planta_id = ? AND tipo = 'checagem'", (planta_id,)
            ).fetchone()
        )
        if corrigiu_forma:
            # Nenhuma checagem ajustou o intervalo ainda: vale o ponto de partida da forma certa.
            p["intervalo_dias"] = agenda.intervalo_inicial(p["forma"])
        mudou = (
            corrigiu_forma
            or p["modo"] != atual["modo"]
            or (p["modo"] == "simples" and p["dias_semana"] != atual["dias_semana"])
        )
        if mudou:
            nova = _primeira_data(
                p["modo"], p["dias_semana"], p["intervalo_dias"], hoje, _ultima_rega(db, planta_id)
            )
            if _e_checagem(ultimo):
                # Refazer a checagem de hoje parte da agenda nova, não da que valia antes.
                db.execute(
                    "UPDATE eventos SET proxima_antes = ?, intervalo_antes = COALESCE(intervalo_antes, ?) "
                    "WHERE id = ?",
                    (nova.isoformat(), p["intervalo_dias"], ultimo["id"]),
                )
            # Pendente continua pendente, e a espera pedida por um excesso não muda com a agenda.
            if date.fromisoformat(p["proxima_em"]) > hoje and not _pediu_espera(ultimo):
                p["proxima_em"] = _respeitar_espera(nova, p, ultimo).isoformat()
        db.execute(
            "UPDATE plantas SET apelido = ?, forma = ?, especie = ?, lugar = ?, modo = ?, "
            "intervalo_dias = ?, dias_semana = ?, proxima_em = ? WHERE id = ?",
            (
                p["apelido"],
                p["forma"],
                p["especie"],
                p["lugar"],
                p["modo"],
                p["intervalo_dias"],
                json.dumps(p["dias_semana"]),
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
        if not _de_hoje(_ultimo_evento(db, planta_id), "rega", hoje):
            _gravar_rega(db, planta_id, hoje, p["proxima_em"])
            if p["modo"] == "guiado":
                proxima = hoje + timedelta(days=p["intervalo_dias"])
            else:
                proxima = agenda.proxima_marcada(json.loads(p["dias_semana"]), hoje)
            _mudar_data(db, planta_id, proxima.isoformat())
    return _saida(db, _buscar(db, user_id, planta_id), hoje)


@router.delete("/{planta_id}/regas/ultima")
def desfazer(planta_id: int, user_id: UserId, db: Db, hoje: Hoje) -> PlantaOut:
    with _transacao(db):
        p = _buscar(db, user_id, planta_id)
        rega = _ultimo_evento(db, planta_id)
        if not _de_hoje(rega, "rega", hoje):
            raise HTTPException(409, "nada_para_desfazer")
        db.execute("DELETE FROM eventos WHERE id = ?", (rega["id"],))
        antes = date.fromisoformat(rega["proxima_antes"])
        if p["modo"] == "simples" and antes > hoje and not _pediu_espera(_ultimo_evento(db, planta_id)):
            # Os dias podem ter mudado depois da rega: a data antiga talvez nem seja mais um dia marcado.
            planta = dict(p) | {"dias_semana": json.loads(p["dias_semana"])}
            antes = agenda.primeira_data(planta["dias_semana"], hoje, regou_hoje=False)
            antes = _respeitar_espera(antes, planta, _ultimo_evento(db, planta_id))
        _mudar_data(db, planta_id, antes.isoformat())
    return _saida(db, _buscar(db, user_id, planta_id), hoje)


@router.post("/{planta_id}/checagens")
def checar(planta_id: int, dados: ChecagemIn, user_id: UserId, db: Db, hoje: Hoje) -> ChecagemOut:
    """Repetir no mesmo dia corrige a resposta, em vez de somar outro ajuste de intervalo."""
    with _transacao(db):
        p = _buscar(db, user_id, planta_id)
        proxima, intervalo = p["proxima_em"], p["intervalo_dias"]
        ultimo = _ultimo_evento(db, planta_id)
        if _de_hoje(ultimo, "checagem", hoje):
            proxima, intervalo = ultimo["proxima_antes"], ultimo["intervalo_antes"]
            db.execute("DELETE FROM eventos WHERE id = ?", (ultimo["id"],))
        nova = agenda.depois_da_checagem(
            agenda.Agenda(date.fromisoformat(proxima), intervalo),
            dados.terra,
            dados.folhas,
            hoje,
            p["modo"],
            json.loads(p["dias_semana"]),
            _ultima_rega(db, planta_id),
            _ja_achou_seca(db, planta_id),
        )
        db.execute(
            "INSERT INTO eventos "
            "(planta_id, tipo, data, proxima_antes, intervalo_antes, terra, folhas, criado_em) "
            "VALUES (?, 'checagem', ?, ?, ?, ?, ?, ?)",
            (
                planta_id,
                hoje.isoformat(),
                proxima,
                intervalo,
                dados.terra,
                dados.folhas,
                datetime.now(UTC).isoformat(),
            ),
        )
        db.execute(
            "UPDATE plantas SET proxima_em = ?, intervalo_dias = ? WHERE id = ?",
            (nova.proxima.isoformat(), nova.intervalo, planta_id),
        )
    titulo, porque = cuidados.orientar(dados.terra, dados.folhas, p["forma"])
    return ChecagemOut(
        veredito="regar" if agenda.avaliar(dados.terra, dados.folhas).regar else "esperar",
        titulo=titulo,
        porque=porque,
        planta=_saida(db, _buscar(db, user_id, planta_id), hoje),
    )
