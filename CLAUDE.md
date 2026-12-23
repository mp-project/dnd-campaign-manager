# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

npm-workspaces monorepo (Node `>=26 <27`, ESM) for Questaria, a D&D campaign manager:

- `apps/backend` (`@dnd/backend`): Fastify 5 + Zod (`fastify-type-provider-zod`) + Drizzle ORM on PostgreSQL. Almost all real logic lives here.
- `apps/frontend` (`@dnd/frontend`): Vue 3 + Vite + Pinia + Tailwind 4, rebuilt from the clickdummy (see Frontend); theme, building blocks, sign-in, account, dashboard and campaign overview exist, content modules follow.
- `packages/i18n` (`@dnd/i18n`): languages, language choice, glossary terms, `localizedPath` (shared by frontend, backend, admin website; TS source, no build yet).
- `packages/contracts` (`@dnd/contracts`): what the OpenAPI document doesn't carry: URL short ids and realtime messages (`@dnd/contracts/realtime`); TS source, tests with `node --test`.
- `packages/test-utils`: shared test helpers. `tests/e2e`: Playwright smoke tests (root `playwright.config.ts`) against the built frontend, served by the rules of `nginx.conf` (`apps/frontend/scripts/serve-dist.ts`), no backend.

## Roadmap

`docs/plan/refactoring-und-modulplan.md` (local only, gitignored) is the module plan (backend + frontend per module, domain events, realtime, frontend from the clickdummy). Read it before starting a new module or cross-cutting structure work, and tick off finished steps there. The clickdummy (`clickdummy/`, gitignored, local) is the reference for features, flows and theme; its admin screens are out of scope (separate project).

The admin website is a private repo of its own, checked out as `admin/` (gitignored; a service of its own with its own settings, started there with `npm run dev`, needing only the database, Redis and storage of `npm run dev:services`). It runs its own backend on this database through `@dnd/backend/kernel` (`src/kernel.ts`); the interface (outbox events, shared-database rules) is `docs/admin-website.md`. Admin management logic goes there, not into this public repo; areas it took over are removed here.

## Commands

Run from the repo root unless noted.

```bash
npm run dev               # backend (tsx watch) + media worker + realtime gateway + frontend (vite) + demo (clickdummy on :5303, if present) via scripts/dev.mjs; Ctrl+C stops all, a second Ctrl+C kills
npm run dev:all           # starts the needed compose services (db, redis, rustfs, mailpit, adminer; only missing ones, waits until healthy), migrates, then npm run dev
npm run dev:services      # only those compose services
npm run lint              # eslint over the whole repo
npm run lint:unused       # unused files/exports/dependencies: knip (frontend, packages, all dependencies) + tsr (backend code)
npm run typecheck         # tsc / vue-tsc in every workspace
npm run build
npm run test:unit         # contracts (node --test) + backend jest "unit" + frontend vitest (one after the other: each already uses every core)
npm run test:integration  # backend jest "integration" (needs test DB, Redis, S3; parallel, one database per worker)
npm run test:integration:docker   # integration tests fully inside compose (profile "test")
npm run test:e2e          # frontend build (build:bundle, prerendered) + playwright against it (reuses a server already on the port outside CI)
npm run api:types         # regenerate frontend API types from the backend OpenAPI document
npm run load:seed -- --campaigns 715 --members 6   # local load tests (tests/load, needs LOAD_TEST_IDENTITY_SECRET): campaigns with members through the API → tests/load/.seed.json
npm run load:sockets -- --ramp 60 --duration 120 --writes 2   # sockets of the seeded accounts: connect, join, save → invalidate delivery times, missed messages
npm run load:rest -- -e VUS=200 -e DURATION=2m            # k6 REST load (pages of players and game masters); without k6: its Docker image, see tests/load/rest.k6.js
npm run i18n:check --workspace @dnd/frontend   # same keys/placeholders everywhere, used keys exist, glossary complete, every message compiles
npm run i18n:types --workspace @dnd/frontend   # regenerate message key types after changing German messages
npm run og:images --workspace @dnd/frontend    # photograph public/og preview pictures from /_vorschaubild/<start|seite> (dev server running)
npm run templates:pdf --workspace @dnd/frontend   # public template PDFs for the dev server (the build makes its own)
# backend workspace (--workspace @dnd/backend): media:worker, media:cleanup, realtime, realtime:dev, db:migrate:prod (also at root)
```

Single test (from root):

```bash
npm run test:unit --workspace @dnd/backend -- tests/unit/campaigns.service.test.ts
npm run test:unit --workspace @dnd/backend -- -t "registers module dependencies"
npm run test:integration --workspace @dnd/backend -- tests/integration/campaigns.http.test.ts
```

CI (`.github/workflows/ci.yml`): pull requests run only the side they touch (`changes` job, path filter). Backend (`apps/backend/**`, `packages/contracts/src/realtime.ts` and `shortId.ts`, `deploy/files/clamav/**`) runs two jobs side by side: `backend-static` (lint → typecheck → unused code (tsr) and dependencies (knip) → unit → build, no services) and `backend-integration` (two shards, `jest --shard`, each with its own services and parallel workers; Postgres without fsync; the test setup migrates). Frontend (`apps/frontend/**`, `packages/**`, root `scripts/`, `tests/`, `infra/**`, `playwright.config.ts`, the backend's error code files) also runs two jobs side by side: `frontend-static` (lint → typecheck incl. packages → `i18n:check` → knip (frontend, packages, root) → contracts + frontend unit) and `frontend-e2e` (`build:bundle`, the build without `vue-tsc`, with prerender → Playwright smoke tests against that build; apt installs Chromium's system libraries only when Chromium doesn't start without them, since its mirror sometimes hangs). Every job sets up through `.github/actions/setup-workspace` (node_modules cached by lockfile, `npm ci` only on a miss); the Playwright browser and the backend's incremental tsc state (`node_modules/.cache/tsc`) are cached too; jobs time out after 30 min. `api-types` (either side) fails if generated types changed. Root config (`package.json`, lockfile, `tsconfig.json`, `eslint.config.js`, `knip.json`, the workflow, `.github/actions/`), pushes to `main`/`develop` and manual runs run everything. The `ci` job is the single branch-protection check (skipped jobs pass); add new paths to the filter when the layout changes, and every file a side's checks read outside its workspace to that side's filter (`apps/backend/tests/unit/ciFilters.test.ts` lists them).

Database (details in `apps/backend/CLAUDE.md`):

```bash
npm run db:generate       # drizzle-kit generate a migration from schema changes
npm run db:migrate        # apply migrations
npm run db:seed           # bootstrap + default rulesets (apps/backend/scripts/seed.ts)
npm run compose -- --profile development up -d db adminer   # local DB + Adminer (always through `npm run compose`)
npm run compose -- --profile test up -d db-test rustfs-test redis-test   # test DB 127.0.0.1:5321 (no fsync), S3 127.0.0.1:5342, Redis 127.0.0.1:5331 (tmpfs)
npm run storage:check --workspace @dnd/backend      # write/read/delete an object with current storage settings
npm run redis:check --workspace @dnd/backend        # write/read/delete and pub/sub with current REDIS_URL
npm run mail:check --workspace @dnd/backend -- <to> # send a test mail
npm run content:reindex --workspace @dnd/backend    # rebuild asset_references by hand (repair, `--force` of the reindex job)
npm run content:import --workspace @dnd/backend -- --user <address> --workbench DND_5E_2014 [--check] [--overwrite] <file…>   # import files in the export format and update them on later runs; also --official-library, --library, --campaign <id>
```

## Environment

- Two env files from their `.env.example`: `apps/backend/.env`, `apps/frontend/.env`. No root `.env`. `compose.yaml` includes `compose.stack.yaml` with both as `env_file`; the profile is not read that way, so pass `--profile` or use `npm run compose -- …` (`docker compose --env-file apps/backend/.env --env-file apps/frontend/.env`). The backend file's "Docker Compose" section: `APP_ENV`, `COMPOSE_PROFILES`, `APP_RELEASE`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, optional port/host overrides (defaults in `compose.stack.yaml`); the frontend build takes `VITE_*` from the frontend file. Compose only sets what differs inside the stack (hosts, internal URLs, Mailpit, RustFS). `.dockerignore` keeps every `.env` out of the build context.
- `APP_ENV` (development | stage | production) sets containers' `NODE_ENV`, the frontend's `VITE_APP_ENV` and Caddy's robots rules (default `production`); `COMPOSE_PROFILES` is set to the same value.
- Compose DB runs in every profile, port on `127.0.0.1` only, password `POSTGRES_PASSWORD` (required; `DATABASE_URL` in the same file must carry the same password).
- Redis (`redis`, every profile, `127.0.0.1:${REDIS_PORT}`, `REDIS_PASSWORD` required and equal to the one in `REDIS_URL`; AOF on) holds no truth: rate limits, caches, realtime, the durable-handler job queue (truth: outbox in PostgreSQL). Behaviour without it: `apps/backend/CLAUDE.md`.
- `npm run compose -- --profile development up --build` adds RustFS (S3), Mailpit, Adminer; Caddy is TLS ingress (`https://api.localhost:5310`, `https://app.localhost:5310`). Only production may be indexed: Caddy sends `X-Robots-Tag: noindex, nofollow` and a deny-all `robots.txt` for API, storage and (outside production) the frontend (`robots-<APP_ENV>` snippets in `Caddyfile`).
- Local dev URLs: API `http://api.localhost:5301/api/v1`, frontend `http://app.localhost:5300/`. The frontend calls the API through the Vite proxy on its own origin (`VITE_API_BASE_URL=/api/v1` → `API_PROXY_TARGET`), no CORS in dev. Requests carry the Clerk token as `Authorization: Bearer`; the API sets no cookies.
- **Local ports** (host side; inside the compose network services keep their standard ports) lie in one block, 5300–5399, so other projects' servers never collide; tens group the kind: `530x` dev servers (frontend 5300, API 5301, realtime 5302, demo 5303, `npm start` preview 5304), `531x` compose ingress (Caddy HTTPS 5310, HTTP 5311), `532x` PostgreSQL (dev 5320, test 5321, Adminer 5322), `533x` Redis (dev 5330, test 5331), `534x` S3 (RustFS API 5340, console 5341, test 5342), `535x` mail (Mailpit SMTP 5350, web 5351), `536x` scanner (ClamAV 5360), `537x`–`539x` E2E (Playwright takes the first free port from 5370). **A new local service gets its port in the matching group** (`.env.example` files, `compose.stack.yaml` defaults, test defaults).
- **Load tests** (`tests/load`, only against the local stack; the scripts refuse other addresses): `LOAD_TEST_IDENTITY_SECRET` (backend `.env`, ≥32 characters, **refused at start unless `NODE_ENV=development`**; the test setup clears it) puts `LoadTestIdentityPort` in front of Clerk: tokens `load-test:<secret>:<n>` sign in as synthetic account n (`load-test-<n>@example.com`, created on its first request like any identity), every other token goes to Clerk. Both the API and the gateway warn at start while it is set. First measurement (06.12.2026) in the module plan, 2.14.
- Clerk: `CLERK_SECRET_KEY`, `CLERK_AUTHORIZED_PARTIES` (falls back to `FRONTEND_ORIGIN`), `CLERK_WEBHOOK_SIGNING_SECRET`, optional `CLERK_JWT_KEY`, `BOOTSTRAP_MAINTAINER_EMAIL` (backend); `VITE_CLERK_PUBLISHABLE_KEY` (frontend, also compose build). The Clerk development instance works with `app.localhost`; **its webhooks don't reach a local machine** (account creation on first request covers that). Waitlist mode, Google/Discord, legal consent, email branding, disabling self-deletion are Clerk dashboard settings.
- Missing settings of one integration never stop the app (warning per part); details, Redis behaviour and web push in `apps/backend/CLAUDE.md`. The production frontend image (nginx app areas, CSP) and the frontend's push device are in `apps/frontend/CLAUDE.md`.

### Deployment

- Shared Kubernetes cluster, namespace `mp-dnd`, Argo CD from the Helm chart in `deploy/`. `.github/workflows/deploy.yml` runs after green CI on `main` (or manually): builds `ghcr.io/mp-project/dnd-campaign-manager-{backend,frontend}:<sha>`, seals backend secrets (GitHub secrets, listed in the workflow) with `deploy/sealed-secrets.crt` into `deploy/templates/sealed-secret.yaml` (secret `app-secrets`), commits the tag into `deploy/values.yaml`. Deploys only releases newer than the deployed tag (no rollback by rerunning old CI). Checks secrets the app would refuse (only `REDIS_PASSWORD` required, letters and digits only; minimum lengths; missing optional ones warn) and writes `secretsChecksum` (keyed hash; restarts API, worker, Redis on secret change). Public frontend build values are repository variables. Host names once in `deploy/values.yaml` (`hosts`); origins, CORS, Clerk party, frontend API/site address derive from them.
- Cluster constraints: no root containers, no privilege escalation, only ClusterIP Services, only Deployment, StatefulSet, Job, CronJob, Service, ConfigMap, PVC, HTTPRoute, CloudNativePG `Cluster`, SealedSecret; every pod needs `priorityClassName: low-priority` and resources (helpers `deploy/templates/_helpers.tpl`). Numeric users (backend 65532, nginx 101, Redis 999); read-only root FS with `/tmp` as `emptyDir`. Namespace budget (1 GiB requests, 2 GiB limits, 0.5 CPU, 12 pods) leaves no room for two copies → deployments use `Recreate`.
- The deploy workflow also publishes the domain kernel as the npm package `@mp-project/questaria-kernel` (job `kernel`, GitHub Packages) for the admin website, which deploys itself from its own repo into the same namespace (`docs/admin-website.md`).
- Contents: PostgreSQL by CloudNativePG (secret `db-app`, its `uri` is `DATABASE_URL`), Redis without disk (`deploy/templates/redis.yaml`), API with two init containers, migrations (`dist/jobs/migrate.js`, `npm run db:migrate:prod`) then the reference index (`dist/jobs/reindexContent.js`, builds the app's wiring; values `CONTENT_REINDEX_ON_START: "false"`), media worker, realtime gateway (`dist/realtime/server.js`, one replica, under the API host at `/realtime` via a second HTTPRoute rule; a second replica needs sticky sessions for long polling first), frontend, CronJob `media-cleanup` (`dist/jobs/cleanupMedia.js`). External: object storage, mail, Clerk, Grafana, Sentry. No Caddy: Traefik does TLS, nginx compresses.

## Interactive testing (Playwright MCP)

`.mcp.json` registers three Playwright MCP servers (`@playwright/mcp`, exact version): `playwright-user1` and `playwright-user2`, each its own isolated browser context (`--isolated`, nothing written back), so two accounts work side by side with their own Clerk session, and `playwright-admin`, signed in to the admin website (`http://admin.localhost:5305/`, `admin/` running) with an administrator account of the development instance, for checking administration (marketplace review, accounts). Use them to check user flows end to end in the running app: invitations (create, mail link, accept/decline), letters, realtime updates, concurrent edits and conflicts, creating and changing content, rights differences between GM, editor and player. Screenshots/snapshots go to `.playwright-mcp/<user>/` (gitignored).

- **Only against the local stack** (`npm run dev:all`; frontend `http://app.localhost:5300/`, mails in Mailpit `http://localhost:5351/`). Never against stage or production.
- **Sign-in comes from a saved state, never typed by Claude:** each server loads `.auth/<user>.json` (`--storage-state`). The user creates it once per account with `npm run auth:save -- user1` / `user2` / `admin` (`scripts/auth-save.mjs`: Playwright `codegen` opens the sign-in page, the user signs in by hand and closes the window) and repeats it when the Clerk session has ended (the page shows the sign-in again). Claude never enters the passwords of `auth.local.json` (the Clerk sign-in posts them to the Clerk instance, not to a local host); if a state is missing or expired, ask the user to run `auth:save`. The servers read the state at their start: after `auth:save` a new Claude session (or a reconnect of the MCP server) is needed.
- **Account data stays local:** the accounts exist only in the Clerk development instance and user management is not local. `auth.local.json`, `.auth/` and `.playwright-mcp/` are gitignored; **never write account addresses, passwords, tokens, saved states or screenshots into committed files, commit messages, issues, PRs or chat output**. Refer to accounts by role ("user 1", "the invited player"). The local account is created on the first request.
- Data created while testing stays in the local database; name it recognizably (e.g. prefix `Test`).
- Prefer `browser_snapshot` (accessibility tree) over screenshots for checks; take screenshots only when the look matters.
- Frontend E2E tests (Playwright specs under `tests/e2e`, automated sign-in via `@clerk/testing`) are a later step; the MCP is for interactive checks, not a replacement for them.

## Code comments

- **Code speaks for itself through names and structure.** The only comments are JSDoc/TSDoc on exported functions, types, components and non-obvious fields, kept short. A reason the code can't show (a workaround, an ordering that matters, a deliberate fallback) goes into that doc comment.
- **No inline `//` or `/* */` comments**, except markers the tooling needs: `// tsr-skip: <reason>`, `// i18n-dynamic: …`, `eslint-disable` with its reason.
- No comment retells code, narrates a change or explains what names already say. When changing code, remove comments that became wrong or redundant instead of adjusting them.

## Where instructions live

- This file holds only what applies to the whole repo: overview, commands, environment, deployment, interactive testing, comments, git, the module index.
- `apps/backend/CLAUDE.md`: backend architecture and rules (database, module system, request flow, auth, content kernel, history, events, realtime, errors, logging, tests, module patterns).
- `apps/frontend/CLAUDE.md`: frontend structure and rules (shells, navigation, content patterns, sign-in and public pages, API and server data, telemetry and consent, languages, building blocks, theme, conventions, production image).
- `apps/backend/src/modules/<name>/CLAUDE.md` and `apps/frontend/src/modules/<name>/CLAUDE.md`: everything about one module. Claude Code loads a nested file only once it reads a file inside that folder; see "Read before you start".
- **Keeping it small:** module details go into that module's `CLAUDE.md`; rules for the whole backend or frontend go into `apps/backend/CLAUDE.md` / `apps/frontend/CLAUDE.md`; this file gets at most an index line. Keep entries terse, say a shared pattern once in the app's file, and don't restate what the code shows.

## Read before you start

Nested files load only once a file in their folder is read, so planning, reviewing or answering questions from here sees none of them. **Before planning or changing anything below, read the files named** (and name them in every subagent's prompt):

- Any backend work (route, DTO, use case, table, migration, event, job, test): `apps/backend/CLAUDE.md`.
- Any frontend work (page, component, query, text, style, animation): `apps/frontend/CLAUDE.md`.
- Work on a module, or a plan or review touching it: its `CLAUDE.md` on both sides (index below), and those of the modules it reads from or writes to (e.g. a quest's reward touches `reputation`, `items`; a character touches the rule modules).
- A new module: both app files, `docs/plan/refactoring-und-modulplan.md`, and a similar module's files as reference (story content: `locations`/`npcs`; rule content: `items`/`spells`; no content type: `reputation`).
- Something across many modules (history, permissions, content access, realtime, imports/exports, the content kernel): both app files, `apps/backend/src/modules/assets/CLAUDE.md`, and for imports/exports `import-export` on both sides.
- Rights or visibility of content (who reads, writes, undoes): `apps/backend/CLAUDE.md` (Auth, Content kernel, History) and the module's backend file.
- Changes reaching the admin website or the shared database: `docs/admin-website.md`.

## Module index

A frontend module has the same name and boundaries as its backend module. B = `apps/backend/src/modules/<name>/CLAUDE.md` exists, F = `apps/frontend/src/modules/<name>/CLAUDE.md` exists.

Kernel and platform:

- `assets` (B): content kernel, the shared identity of linkable content; described in `apps/backend/CLAUDE.md`.
- `asset-links` (B): relations people set between assets; frontend `LinkedContent`.
- `history`: field-level change history (backend in `apps/backend/CLAUDE.md`; F: the editors' section "Verlauf").
- `auth` (B): Clerk sign-in and account mapping; sign-in pages in `apps/frontend/CLAUDE.md`.
- `users`, `tags`: profile and settings, tags; no file of their own.
- `account-deletion` (B): deleting accounts (request, hourly erasure, anonymizing after 90 days); every module's `erase/` step.
- `media` (B): uploads, delivery, variants, virus scan, covers, campaign picture.
- `search` (B): campaign and global search, asset lookup; palette in `apps/frontend/CLAUDE.md`.
- `notifications` (B): letters (in-app messages), push and mail per channel.
- `subscriptions` (B, F): the one plan source behind entitlements; plan page.
- `contact` (B): public contact form with proof of work.
- `seasonal-themes` (B): seasonal decoration of the whole site (admin switch, public `GET /seasonal-theme`), account setting `seasonalDecor`.
- `feedback` (B, F): reports to the team from the top bar (bug, feedback, help) with screenshot and log; worked on in the admin website.
- `landing`, `legal`, `guides`: public pages, frontend only (`apps/frontend/CLAUDE.md`); `guides` holds the free tools (`/werkzeuge`, `/en/tools`) and the PDF templates (`/vorlagen`, `/en/templates`).

Campaigns:

- `campaigns` (B, F): campaigns, plan limit, library containers, purge; dashboard and player overview.
- `campaign-memberships` (B), `campaign-invitations` (B, F): members, invitations by tag or email; the sharing pages of both are described in the invitations' frontend file.
- `campaign-settings` (B, F): one row of settings per campaign (player rights, table rules, units, reputation, party, progression).
- `campaign-state` (B, F): story flags.
- `content-frame` (B, F): what surrounds an open content (name, licence, origin, cover, where it appears), bundled; no content type, no tables.
- `content-shares` (B, F): reveals of `STORY` content to players; discoveries page.
- `official` (B, F): official content, workbenches, official library and campaigns (administrators).
- `import-export` (B, F): campaign exports, imports of content and whole campaigns, content updates.
- `marketplace` (B, F): packages, review, adoption, the account's library.

Story content (`STORY`):

- `locations` (B, F): `LOCATION`, hierarchy, ways, atlas and board.
- `npcs` (B, F): `NPC` ("Personen"), relationships, optional stat block.
- `factions` (B, F): `FACTION`, members and relationships as links.
- `monsters` (B, F): `MONSTER`, stat block, loot, knowledge levels.
- `quests` (B, F): `QUEST`, goals, rewards, states.
- `encounters` (B, F): `ENCOUNTER`, difficulty, battle map, states.
- `storylines` (B, F): `STORYLINE`, `STORYLINE_SECTION`, conditions, canvas; GM/editors only.
- `audio` (B, F): `PLAYLIST`, `SOUND`; GM/editors only.
- `sessions` (B, F): `SESSION`, invitations, answers, reminders, closing.
- `actors` (B, F): stat blocks (`actors` table) for monsters and persons; no routes.
- `reputation` (B, F): the group's reputation accounts and entries; no content type.
- `chronicle` (B, F): what happened in a campaign; no content type.
- `game-table` (B, F): the running session, playthrough of the storylines, whereabouts, the players' board; no content type.

Authored content (`AUTHORED`):

- `notes` (B, F): notes with visibility per author.
- `characters` (B, F): `PLAYER_CHARACTER`, computed sheet, live state, inventory, progress.

Rule content (`RULE`):

- `features` (B, F): `FEATURE`, the declarative rule graph other rule content grants.
- `classes` (B, F): `CLASS`; the frontend module also holds the subclasses UI.
- `subclasses` (B): `SUBCLASS`.
- `species` (B, F): `SPECIES`, `SPECIES_VARIANT`.
- `feats` (B, F): `FEAT`.
- `spells` (B, F): `SPELL`, `SPELL_LIST`.
- `items` (B, F): `ITEM`, item instances.
- `backgrounds` (B, F): `BACKGROUND`.
- `ruleset` (B, F): rulesets and default rulesets; frontend rules lookup.

## Git

- Feature branches from `develop`, pull requests into `develop` (CI, no deploy). A pull request `develop` → `main` brings a good state over; **every push to `main` deploys**. Never open pull requests into `main` from feature branches.
- Commit messages must **not** contain a `Co-Authored-By: Claude ...` trailer or any other Claude/AI attribution line.

## Notes

- `copilot-docs/` is gitignored, older reference material (calls the wiring file `setup.ts`; the real convention is `Setup.ts`); its `module-setup.md` is the module checklist.

## Optional local tooling: graphify

graphify is optional and local only. If the `graphify` CLI and `graphify-out/graph.json` exist, use it as below; otherwise ignore the next section. Nothing in the project (app, tests, CI, npm scripts) may depend on it.

- Build/update only with `graphify update .` (local extraction). No hosted platform, API keys or external backends.
- Its files are never committed: `graphify-out/`, `.claude/skills/`, `.claude/settings.json`, `.claude/CLAUDE.md`, excluded via `.git/info/exclude` (not `.gitignore`).
- Setup in a checkout: add those exclusions, then `graphify install --project`, `graphify claude install --project`, `graphify update .`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
