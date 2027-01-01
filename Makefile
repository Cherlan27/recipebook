.PHONY: backend frontend dev check check-backend check-frontend check-build check-specs check-ui check-proxy

backend:
	cd backend && RECIPEBOOK_API_DOCS=1 uv run uvicorn app.main:app --reload

frontend:
	cd frontend && npm run dev

dev:
	$(MAKE) -j2 backend frontend

# Everything a change must pass before review and merge (see CONTRIBUTING.md).
# The parts do not depend on each other: `make -j4 check` runs them in parallel.
check: check-backend check-frontend check-build check-specs

check-backend:
	cd backend && uv run pytest

check-frontend:
	cd frontend && npm test

check-build:
	cd frontend && npm run build

check-specs:
	openspec validate --all --strict --no-interactive

# Browser checks of the built app, for every change to the UI (frontend/ui-checks/).
# Needs `npx --prefix frontend playwright install chromium` once per machine.
check-ui: check-build
	cd frontend && npm run check-ui

# Checks of the real deployment containers through the proxy (scripts/check-proxy.sh,
# ADR-16). Needs Docker; CI runs it as its own job (see .github/workflows/check.yml).
check-proxy:
	bash scripts/check-proxy.sh
