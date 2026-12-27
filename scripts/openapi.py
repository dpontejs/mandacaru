"""Escreve o OpenAPI da API na saída, sem subir servidor. É de onde saem os tipos do front."""

import json

from mandacaru.app import create_app
from mandacaru.config import Settings

app = create_app(Settings(db_path=":memory:", session_secret="x" * 32, invite_code="x"))
print(json.dumps(app.openapi(), ensure_ascii=False, indent=2))
