# Blogspot

A blogging app: register, log in, write posts, read everyone else's.

**v2** rebuilds the backend as separate containerised services, with a FastAPI API, a dedicated schema/migration service, CI that tests everything against real MySQL, and Kubernetes manifests, plus a redesigned TypeScript frontend with light and dark glass themes. The original v1 (a React app + a single Express file) is preserved on the [`main`](../../tree/main) branch. See [From v1 to v2](#from-v1-to-v2) for what changed and why.

<p>
  <img src="docs/screenshots/feed-light.webp" alt="Feed in the light theme: glass header, posts grouped by day, writers sidebar" width="49%">
  <img src="docs/screenshots/feed-dark.webp" alt="The same feed in the dark theme" width="49%">
</p>
<p>
  <img src="docs/screenshots/article-dark.webp" alt="Article page in the dark theme with a More from this writer panel" width="49%">
  <img src="docs/screenshots/landing.webp" alt="Landing page with the latest posts" width="49%">
</p>

## Architecture

```
                 ┌───────────────────────────────────────┐
  Browser ─────▶ │ web          nginx + React (Vite)     │  the "main face"
                 │   /        → static app (SPA)         │
                 │   /api/*   → blog-api                 │  same origin: no CORS,
                 └───────────────────┬───────────────────┘  no hardcoded URLs
                                     ▼
                 ┌───────────────────────────────────────┐
                 │ blog-api     FastAPI                  │  read/write service
                 │   auth (JWT) · users · blogs          │  stateless → scales
                 │   /healthz (live) · /readyz (ready)   │  horizontally
                 └───────────────────┬───────────────────┘
                                     ▼
  ┌──────────────────────┐   ┌───────────────────────────┐
  │ db-migrations        │──▶│ mysql 8.4                 │
  │ Alembic, runs once   │   │ own volume / PVC          │
  │ when MySQL is up,    │   └───────────────────────────┘
  │ then exits           │
  └──────────────────────┘
```

**Startup order is enforced, not hoped for:**
`mysql` healthy → `db-migrations` exits 0 → `blog-api` ready → `web`.
In Kubernetes the same guarantee comes from the migration **Job** plus the API's
`/readyz` probe, which only passes once the schema version exists in the database.

## Repository layout

```
services/
  web/             React + TypeScript (Vite), nginx config template, Dockerfile
    src/
      pages/         Landing, Login, Register, Feed, Article, Write, Profile
      components/    app shell, glass UI pieces, dialog, toasts
      lib/           typed API client, auth, theme, TanStack Query hooks, date helpers
      index.css      design tokens (light/dark) and glass utilities
  blog-api/        FastAPI service
    app/
      api/routes/    HTTP layer: auth, users, blogs, health
      services/      business rules (ownership checks, login) — no HTTP here
      repositories/  all SQL lives here
      core/          config (env vars), security (bcrypt, JWT)
      models.py      ORM mapping of the schema
      schemas.py     request/response models (never expose password hashes)
    tests/
  db-migrations/   the schema service: Alembic migrations + wait-for-db entrypoint
deploy/k8s/
  base/            Deployments, StatefulSet, Job, Services, NetworkPolicy, PDB
  overlays/local/  kind: namespace, secrets from git-ignored files, image tags, NodePort
  kind-config.yaml
scripts/smoke-test.sh   end-to-end check used locally and in CI
compose.yaml            local stack
Makefile                `make help` lists everything
```

## Run it

### Secrets

No password or key is committed. Each secrets file is git-ignored, and only its template (`*.example`, with `change-me` placeholders) is in the repo:

| File (git-ignored) | Template | Holds | Created by |
|---|---|---|---|
| `.env` | `.env.example` | MySQL passwords, JWT secret for Docker Compose | `make secrets` (run by `make up`) |
| `deploy/k8s/overlays/local/secrets.env` | `secrets.env.example` | MySQL passwords, JWT secret for kind | `make secrets` (run by `make k8s-up`) |
| `deploy/k8s/overlays/local/smtp.env` | `smtp.env.example` | Gmail / SMTP login (optional) | you, by hand (see [Real email](#real-email-gmail-on-kind)) |

`make secrets` copies each template and replaces every `change-me` with a random value. It never overwrites an existing file, so to choose your own values, copy the template and edit it before the first `make up` / `make k8s-up`. Changing passwords after MySQL has been initialised also needs an `ALTER USER` inside MySQL, since MySQL only reads them on first start.

### Docker Compose

```bash
make up                  # creates .env with random secrets if missing, then docker compose up -d --build
```

Open **http://localhost:8080**. Emails (sign-up links) land in Mailpit at **http://localhost:8025**. Interactive API docs (Swagger) are at **http://localhost:8080/api/docs**.

```bash
make smoke    # end-to-end check through nginx → API → MySQL
make logs
make down     # keep data      |  make reset  # also delete the DB volume
```

### Kubernetes (kind)

Requires [kind](https://kind.sigs.k8s.io/) and `kubectl`.

```bash
make k8s-up      # create cluster, build + load images, deploy, wait for rollout
make k8s-mail    # Mailpit inbox on http://localhost:8025 (keep it running while you sign up)
make k8s-smoke
make k8s-status
make k8s-down
```

Open **http://localhost:30080**.

What gets deployed (namespace `blogspot`):

| Object | Why |
|---|---|
| `StatefulSet/mysql` + PVC | stable identity and storage that survives pod restarts |
| `Job/db-migrations` | the schema service; waits for MySQL, migrates, completes |
| `Deployment/blog-api` | stateless API with liveness/readiness probes, read-only root FS, non-root |
| `Deployment/web` | nginx serving the SPA and proxying `/api` |
| `ConfigMap` + generated `Secret`s | config via env; hashed secret names roll pods when values change |
| `NetworkPolicy` | only `blog-api` and `db-migrations` may reach MySQL |
| `PodDisruptionBudget` | keeps an API pod up during node drains |
| `Deployment/mailpit` (local overlay only) | catches the emails the API sends, with a web inbox |

> kind runs inside Docker: if `kubectl` says *connection refused*, start Docker Desktop and give the pods a minute.

## Sign-up, email verification and profiles

1. **Email first.** The sign-up page asks only for an email. `POST /api/auth/check-email` checks the format, that the domain can actually receive mail (DNS), and that it isn't registered yet.
2. **Then the details.** Name, username and password. The account is created **unverified** and an email with a link is sent.
3. **Click the link.** `/verify-email?token=…` confirms the address and logs the user straight in. The link is a signed token bound to that user and email, expires after 24 h and works once.

Until the email is verified, login answers `403 email not verified` (only after the password is correct), and the login page offers to resend the link (throttled to one per minute). Accounts that existed before this feature were marked verified by the migration.

Locally every email goes to **Mailpit**, not a real inbox: http://localhost:8025 with compose, `make k8s-mail` with kind. To send real email, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_STARTTLS` and `MAIL_FROM` (see `.env.example`; in Kubernetes the user/password come from an optional `blogspot-smtp` Secret).

### Real email (Gmail) on kind

1. Turn on 2-Step Verification for your Google account, then create an App Password at https://myaccount.google.com/apppasswords.
2. `cp deploy/k8s/overlays/local/smtp.env.example deploy/k8s/overlays/local/smtp.env` and fill in your address and the App Password (no spaces). The file is git-ignored.
3. `make k8s-smtp`: stores it as the `blogspot-smtp` Secret and restarts the API. Emails now go to real inboxes (check spam the first time).
4. `make k8s-smtp-off` switches back to Mailpit. `make k8s-smoke` refuses to run while real email is on.

The link in the email points at `http://localhost:30080`, so open it on the machine running the cluster.

**Profiles** have an uploaded photo and an "about me" bio (500 characters) alongside the name; both show on the author card under each post. Photos (JPEG/PNG/WebP/GIF up to 5 MB) are center-cropped to 400×400 and re-encoded as JPEG, which strips EXIF data such as GPS location. They are stored in MySQL (`user_photos`), so the API stays stateless, and served with a versioned URL that browsers cache forever. The five stock avatars are still available.

### Without Docker (for development)

```bash
# API (expects MySQL; or set DATABASE_URL=sqlite:///./dev.db and run the migrations against it)
cd services/db-migrations && pip install -r requirements.txt && DB_USER=... DB_PASSWORD=... DB_NAME=blogspot ./entrypoint.sh
cd services/blog-api && pip install -r requirements-dev.txt && JWT_SECRET=$(python -c "import secrets;print(secrets.token_urlsafe(48))") uvicorn app.main:app --reload

# Frontend: the Vite dev server (http://localhost:5173) proxies /api to localhost:8000
make dev-web
```

## API

All routes are under `/api`. Endpoints marked 🔒 need `Authorization: Bearer <token>`.

| Method | Path | |
|---|---|---|
| POST | `/api/auth/check-email` | `{email}` → `{email, available, reason}` (sign-up step 1) |
| POST | `/api/auth/register` | create unverified account + send link → 201; 409 if taken, 422 if email can't receive mail |
| POST | `/api/auth/verify-email` | `{token}` from the email link → `{access_token, token_type, user}` |
| POST | `/api/auth/resend-verification` | `{identifier}` (username or email) → 202, same answer whether or not it exists |
| POST | `/api/auth/login` | `{username, password}`, username or email → `{access_token, token_type, user}`; 403 if not verified |
| GET | `/api/users/me` 🔒 | current user |
| PATCH | `/api/users/me` 🔒 | `{name?, bio?}` |
| PUT | `/api/users/me/photo` 🔒 | raw image as the body (`Content-Type: image/…`) |
| DELETE | `/api/users/me/photo` 🔒 | |
| GET | `/api/users/{id}/photo` | the processed JPEG (linked from `photo_url`) |
| PATCH | `/api/users/me/avatar` 🔒 | `{ "avatar": 1-5 }` |
| GET | `/api/blogs?limit=&offset=` | newest first, with author |
| GET | `/api/blogs/{id}` | |
| POST | `/api/blogs` 🔒 | `{title, body}`; author comes from the token |
| DELETE | `/api/blogs/{id}` 🔒 | author only → 204, otherwise 403 |
| GET | `/healthz`, `/readyz` | liveness / readiness (DB reachable + schema migrated) |

## Frontend

Design direction **D**: a modern product layout in Blogspot's own pink, with frosted-glass highlights.

- **Tokens**: every colour is a CSS variable in `src/index.css`, defined once for light and once for dark; components only use names like `text-muted` or `bg-surface`. The theme follows the device until the user picks one, and is applied before first paint so dark mode never flashes white.
- **Glass**: `glass` (frosted panels: header, cards, dialogs), `glass-accent` (pink-tinted highlights: active tab, chips, callouts) and `btn-gloss` (primary buttons). They fall back to solid surfaces without `backdrop-filter` support or when the user asks for reduced transparency.
- **Pages**: landing with real latest posts, feed grouped by Today / Yesterday / This week with search (⌘K), *Your posts* and per-writer filters, article with *More from this writer*, distraction-free editor with live word count (⌘/Ctrl+Enter publishes), profile with avatar picker, delete confirmation, toasts, skeleton loaders and empty states.
- **Data**: TanStack Query caches posts, so opening an article from the feed is instant.

## Schema changes

The schema is owned by `services/db-migrations`. To change it:

```bash
cd services/db-migrations
alembic revision -m "add tags to blogs"     # write upgrade()/downgrade() by hand
make migrate                                 # or just `make up`: it runs on every start
```

Then update `blog-api/app/models.py` to match. CI runs the API test-suite against a MySQL migrated by this service, so a mismatch fails the build.

## Testing & CI

| | |
|---|---|
| `make test-api` | ruff lint + 43 pytest tests (SQLite by default) |
| `make test-web` | TypeScript check + Vitest tests + production build |
| GitHub Actions | migrations up → down → up on MySQL 8.4; API tests against that migrated MySQL; frontend build; **full stack in docker compose**; **full stack on a kind cluster**; images pushed to GHCR on `main` |

## From v1 to v2

| | v1 (`main`) | v2 |
|---|---|---|
| Backend | one `server.js` | FastAPI service in layers: routes → services → repositories |
| Schema | created by hand from README screenshots | versioned Alembic migrations in their own service |
| Auth | the "token" was the string `'token'`; any client could delete any blog or change any avatar | bcrypt + JWT; the server derives the user from the token and checks ownership |
| Data exposure | `GET /login/:username` returned the password hash to anyone | password hashes never leave the API |
| DB access | single connection; `throw err` in callbacks crashed the process | connection pool with pre-ping; errors become HTTP responses |
| Config | credentials and `localhost:8000` hardcoded (9 places) | environment variables; frontend calls relative `/api` |
| Frontend | Create React App, 5 fonts, one hardcoded pink, no mobile layout; logged out on refresh | Vite + TypeScript; design tokens with light/dark glass themes; responsive; accessible (AA contrast, keyboard, screen-reader labels); session survives refresh |
| Assets | 3.7 MB of avatar images (two were 6378 px) | 30 KB of 256 px WebP avatars; self-hosted fonts; hashed assets cached for a year |
| Repo | ~38,600 `node_modules` files committed (inside `public/`) | dependencies installed at build time |
| Running it | manual MySQL setup + two terminals | `make up` or `make k8s-up` |
| Quality gates | none | lint, unit tests, migration round-trip, compose + Kubernetes end-to-end in CI |

## Roadmap

- **AWS**: images to ECR, run on EKS (or ECS), replace the MySQL StatefulSet with RDS, secrets from Secrets Manager, all provisioned with Terraform; add an `overlays/aws`.
- **More services**: split `auth`/`users` out of `blog-api`; add a read-optimised blog feed when traffic warrants it.
- **Traffic**: Gateway API (or the AWS Load Balancer Controller on EKS) in front of `web`.
- **Ops**: structured JSON logs, Prometheus metrics + Grafana, HorizontalPodAutoscaler.
- **Frontend**: Markdown posts with live preview, editing posts, Playwright end-to-end tests and a Lighthouse budget in CI.
