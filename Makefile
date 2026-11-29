# Blogspot v2 — common commands. Run `make help` for the list.
SHELL := /bin/bash
.DEFAULT_GOAL := help

KIND_CLUSTER := blogspot
K8S_NS       := blogspot
OVERLAY      := deploy/k8s/overlays/local
IMAGES       := db-migrations blog-api web

##@ Secrets
secrets: ## Create git-ignored .env and kind secrets.env with random values (keeps existing ones)
	@./scripts/gen-secrets.sh .env.example .env
	@./scripts/gen-secrets.sh $(OVERLAY)/secrets.env.example $(OVERLAY)/secrets.env

##@ Docker Compose
up: secrets ## Build and start the whole stack (http://localhost:8080)
	docker compose up -d --build
	@echo "→ http://localhost:8080   (API docs: http://localhost:8080/api/docs)"
	@echo "→ http://localhost:8025   (Mailpit: verification emails land here)"

down: ## Stop the stack (keeps the database volume)
	docker compose down

reset: ## Stop the stack AND delete the database volume
	docker compose down -v

logs: ## Follow logs of all services
	docker compose logs -f

migrate: ## Re-run the schema service (applies pending migrations)
	docker compose run --rm db-migrations

smoke: ## End-to-end check against the compose stack
	MAILPIT_URL=http://localhost:8025 ./scripts/smoke-test.sh http://localhost:8080

##@ Tests (no Docker needed; API tests use SQLite)
test: test-api test-web ## Run all unit tests

test-api: ## FastAPI tests + lint
	cd services/blog-api && pip install -q -r requirements-dev.txt && ruff check . && ruff format --check . && pytest

test-web: ## Type check + React tests + production build
	cd services/web && npm ci --no-audit --no-fund && npm run check

dev-web: ## Frontend dev server with hot reload (expects blog-api on :8000)
	cd services/web && npm install --no-audit --no-fund && npm run dev

##@ Kubernetes (kind)
# k8s-up deletes the previous db-migrations Job first: Job specs are immutable,
# and re-running migrations is safe (Alembic skips what is already applied).
k8s-up: secrets ## Create kind cluster, build+load images, deploy (http://localhost:30080)
	@kind get clusters | grep -qx $(KIND_CLUSTER) || kind create cluster --config deploy/k8s/kind-config.yaml
	@for img in $(IMAGES); do \
	  docker build -t blogspot/$$img:dev services/$$img && kind load docker-image blogspot/$$img:dev --name $(KIND_CLUSTER); \
	done
	-kubectl -n $(K8S_NS) delete job db-migrations --ignore-not-found
	kubectl apply -k $(OVERLAY)
	kubectl -n $(K8S_NS) rollout status statefulset/mysql --timeout=300s
	kubectl -n $(K8S_NS) wait --for=condition=complete job/db-migrations --timeout=300s
	kubectl -n $(K8S_NS) rollout restart deployment/blog-api deployment/web
	kubectl -n $(K8S_NS) rollout status deployment/blog-api --timeout=180s
	kubectl -n $(K8S_NS) rollout status deployment/web --timeout=180s
	kubectl -n $(K8S_NS) rollout status deployment/mailpit --timeout=180s
	@echo "→ http://localhost:30080   (emails: make k8s-mail)"

k8s-mail: ## Open the Mailpit inbox of the kind cluster (http://localhost:8025)
	@echo "→ http://localhost:8025   (Ctrl-C to stop)"
	kubectl -n $(K8S_NS) port-forward svc/mailpit 8025:http

k8s-status: ## Show pods, jobs and services
	kubectl -n $(K8S_NS) get pods,jobs,svc,pvc

SMTP_ENV := $(OVERLAY)/smtp.env

k8s-smtp: ## Send real email (e.g. Gmail) using deploy/k8s/overlays/local/smtp.env
	@test -f $(SMTP_ENV) || { echo "Missing $(SMTP_ENV): cp $(SMTP_ENV).example $(SMTP_ENV) and fill it in"; exit 1; }
	@kubectl -n $(K8S_NS) create secret generic blogspot-smtp --from-env-file=$(SMTP_ENV) \
	  --dry-run=client -o yaml | kubectl apply -f - >/dev/null
	kubectl -n $(K8S_NS) rollout restart deployment/blog-api
	kubectl -n $(K8S_NS) rollout status deployment/blog-api --timeout=180s
	@echo "→ real email on. Revert with: make k8s-smtp-off"

k8s-smtp-off: ## Stop sending real email; go back to Mailpit
	kubectl -n $(K8S_NS) delete secret blogspot-smtp --ignore-not-found
	kubectl -n $(K8S_NS) rollout restart deployment/blog-api
	kubectl -n $(K8S_NS) rollout status deployment/blog-api --timeout=180s

# Port-forwards Mailpit on a spare port for the duration of the test, so the
# smoke test can read the verification email like a user would.
# Refuses while real email is on: it would mail made-up @gmail.com addresses.
k8s-smoke: ## End-to-end check against the kind cluster
	@if kubectl -n $(K8S_NS) get secret blogspot-smtp >/dev/null 2>&1; then \
	  echo "Real email is on (secret blogspot-smtp). Run 'make k8s-smtp-off' before smoke testing."; exit 1; fi
	@kubectl -n $(K8S_NS) port-forward svc/mailpit 18025:http >/dev/null 2>&1 & pf=$$!; \
	  trap "kill $$pf" EXIT; sleep 2; \
	  MAILPIT_URL=http://localhost:18025 ./scripts/smoke-test.sh http://localhost:30080

k8s-down: ## Delete the kind cluster
	kind delete cluster --name $(KIND_CLUSTER)

##@ Help
help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"} /^[a-zA-Z0-9_-]+:.*##/ {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2} /^##@/ {printf "\n\033[1m%s\033[0m\n", substr($$0, 5)}' $(MAKEFILE_LIST)

.PHONY: secrets up down reset logs migrate smoke test test-api test-web dev-web k8s-up k8s-mail k8s-smtp k8s-smtp-off k8s-status k8s-smoke k8s-down help
