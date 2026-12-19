# Better Admin — NestJS API

The **NestJS backend API** for Better Admin: it provides the REST API for React / Vue / Svelte and is the **source of truth for the API contract and database migrations**.

- Live URL: <https://api.better-admin.cc> (Render; `/api/health` is polled by UptimeRobot every 5 minutes to keep the service awake)
- API docs (Swagger): <https://api.better-admin.cc/docs> (local: `/docs`)
- Contract source: [`openapi/openapi.yaml`](./openapi/openapi.yaml) (currently v1.14.10; **define the contract before implementing**, shared by all five frontends and the Java backend)
- Database: PostgreSQL (Supabase) + Drizzle ORM 0.45; **migrations are owned by [`drizzle/`](./drizzle)** — Next.js / Nuxt connect to the same database but neither generate nor run migrations
- Auth: dual JWT tokens (Bearer); RBAC permission model (user ↔ role ↔ permission bitmask + menu grants; `super_admin` aggregates all permission bits in real time with OR)

## Commands

```bash
pnpm start:dev      # development (watch)
pnpm build          # build
pnpm lint           # ESLint
pnpm db:generate    # generate a migration with drizzle-kit
pnpm db:migrate     # run migrations (scripts/migrate.ts)
pnpm db:seed        # seed data (menus / roles / demo data; fresh database bootstrap = migrate + seed)
pnpm db:demo-reset  # reset demo data (faker, idempotent)
pnpm storage:init   # initialize the Supabase Storage avatars bucket (idempotent)
```

> The Playground menu scripts (`scripts/migrate-menus-add-playground*.ts`, `migrate-menus-add-theme-switch-animation.ts`) and the exception-menu script (`migrate-menus-add-exception.ts`) are intentionally kept for existing databases: a fresh database gets the Playground and exception menus from `db:seed`, while an already-seeded database needs the one-time idempotent scripts following each script's header comment.

## Environment variables

See [`.env.example`](./.env.example): `DATABASE_URL` (local 5432 / Supabase pooler 6543), `JWT_SECRET` (required, **≥32 bytes**, startup fails if missing or too short); `JWT_REFRESH_SECRET` is optional (empty falls back to `JWT_SECRET`), `SEED_ADMIN_PASSWORD`, `LOG_*` (API logging and in-process `@Cron` log cleanup), `DEMO_MODE=true` (read-only demo guard + `POST /auth/demo-login` quick sign-in), `SUPABASE_URL` / `SUPABASE_SECRET_KEY` (server-side only; only `sb_secret_` keys are sent via the `apikey` header). **Never commit real secrets.**

## Deployment

Render (Root Directory = `apps/nest`): `pnpm build` + `node dist/main.js`; the built-in CORS allowlist includes the React / Vue / Svelte domains (override with `CORS_ORIGINS`). Log and refresh-token cleanup run through in-process `@Cron` (`LOG_CLEANUP_CRON`).
