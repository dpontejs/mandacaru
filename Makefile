.PHONY: install test test-api test-web lint fmt dev api-types

# Tipos do front a partir do OpenAPI. Via npx porque o gerador exige TypeScript 5 e o front usa o 7.
GERA_TIPOS = uv run python scripts/openapi.py | \
	npx --yes -p openapi-typescript@7.13.0 -p typescript@5.9.3 openapi-typescript --default-non-nullable=false

install:
	uv sync
	npm --prefix web ci

test:
	@$(MAKE) --no-print-directory -j2 test-api test-web

test-api:
	uv run pytest

test-web:
	npm --prefix web test -- --run

lint:
	uv run ruff check
	uv run ruff format --check
	uv run mypy
	npm --prefix web run typecheck
	@$(GERA_TIPOS) | diff -u web/src/api.gen.ts - \
	  || { echo "Tipos do front diferentes da API: rode make api-types (se o gerador falhou, o erro está acima)."; exit 1; }

api-types:
	$(GERA_TIPOS) > web/src/api.gen.ts

fmt:
	uv run ruff format
	uv run ruff check --fix

dev:
	@echo "API em :8000, front em :5173"
	(trap 'kill 0' INT; uv run uvicorn mandacaru.app:from_env --factory --env-file .env --reload --port 8000 & \
	  npm --prefix web run dev & wait)
