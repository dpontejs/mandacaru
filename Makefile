.PHONY: install test test-api test-web lint fmt dev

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

fmt:
	uv run ruff format
	uv run ruff check --fix

dev:
	@echo "API em :8000, front em :5173"
	(trap 'kill 0' INT; uv run uvicorn mandacaru.app:from_env --factory --env-file .env --reload --port 8000 & \
	  npm --prefix web run dev & wait)
