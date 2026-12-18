# Better Admin — Svelte

The **Svelte SPA implementation** of Better Admin: it replicates the React app's UI, interactions, and page structure (the Source of Truth) and uses **shadcn-svelte** exclusively for components (components are source-copied into `src/lib/components/ui/`). It is a pure frontend — SvelteKit in SPA mode — and accesses data through the NestJS API.

- Live demo: <https://svelte.better-admin.cc> (Tencent Cloud EdgeOne Makers, static SPA; live since 2026-12-18)
- Data source: all requests go through the **NestJS API** (start `apps/nest` locally; see `API_BASE_URL` in [`.env.example`](./.env.example)); no direct database access
- Components: **shadcn-svelte** (vendored source, imported via the `#lib` alias) + project-level custom components; icons `@lucide/svelte`, toasts `svelte-sonner`
- Core stack: Svelte 5 (runes) · SvelteKit 3 (SPA mode: `ssr = false` + `@sveltejs/adapter-static`, fallback `index.html`) · TanStack Query (`@tanstack/svelte-query`) · TanStack Table (`@tanstack/svelte-table`) · i18next · mode-watcher · Tailwind CSS 4 · TypeScript

## Features

Status is tracked in [`docs/feature-matrix.md`](../../docs/feature-matrix.md) (Svelte column, milestones M0–M4). All stage-3 milestones are implemented and the acceptance report issues are fixed (2026-12-16): M0 delivers the shell (sign-in, theme, i18n, error pages, exception menu, route guard); M1 adds authentication, demo mode, My account, and the six core modules (users / roles / permissions / menus / dictionaries / logs); M2 adds the organization center, notices / my notices / notifications, org chart, Excel export, and Dashboard; M3 adds the preference drawer, multi-tab keep-alive, DataTable column settings, command palette, and route transitions; M4 delivers Playground 10 routes (9 demo pages + 1 unsupported notice for `react-okr-tree`), keyboard sorting, docs, and launch preparation. All 30 applicable features are ✅ after the first launch on 2026-12-18; stage 3 (M0–M4) was merged to `main` (PR #40, `f6cebf21`) and deployed once at <https://svelte.better-admin.cc>; the execution record is archived at [`docs/archive/svelte-dev-plan.md`](../../docs/archive/svelte-dev-plan.md).

Rules: [`AGENTS.md`](../../AGENTS.md) §22 and [`docs/shadcn-svelte-guide.md`](../../docs/shadcn-svelte-guide.md).

## Commands

```bash
pnpm dev              # development (http://localhost:5175, strictPort)
pnpm build            # production build (static output in build/)
pnpm preview          # preview the production build (http://localhost:4175)
pnpm check            # svelte-check (also `pnpm typecheck`)
pnpm lint             # ESLint
pnpm test             # Vitest
pnpm sync-locales     # copy the 7 i18n namespaces from the React app
pnpm check-locales    # locale consistency check (enforced in CI)
pnpm gen:api-types    # regenerate src/lib/api-types.generated.ts from the OpenAPI contract
pnpm check:api-types  # regenerate and fail on drift (enforced in CI)
```

## Environment variables

Public build-time variables are declared in [`src/env.ts`](./src/env.ts) with `defineEnvVars` and imported from `$app/env/public` (wrapped by `#lib/env.js`). There is no `VITE_` prefix — this is the documented Svelte exception in `AGENTS.md` §9:

| Variable       | Default                       | Purpose                                |
| -------------- | ----------------------------- | -------------------------------------- |
| `API_BASE_URL` | `http://localhost:3000/api`   | Backend API base URL (includes `/api`) |
| `APP_NAME`     | `Better Admin`                | Site / brand name                      |
| `APP_DESC`     | 项目描述                      | Site description                       |
| `DOCS_URL`     | `https://www.better-admin.cc` | Docs site link in the sidebar          |
| `BLOG_URL`     | `https://www.baiwumm.com`     | Author blog link                       |

Values are inlined at build time. Missing values fall back to the defaults above and print a `[env] ... 未设置，使用默认值` notice during build / start.

## Deployment

Tencent Cloud EdgeOne Makers (static SPA): Root Directory = `apps/svelte`, build output `build/`; build settings (Node / pnpm / build command / output) live in [`edgeone.json`](./edgeone.json), which also carries the SPA fallback `rewrites: [{ "source": "/*", "destination": "/index.html" }]` — EdgeOne only recognises the fixed `destination: "/index.html"` form as an SPA fallback (static assets still match first); a different destination such as `/200.html` is treated as an ordinary rewrite and intercepts every request, including JS chunks. Without it, refreshing any deep link returns 404. The public `API_BASE_URL` is inlined at build time and **must be set explicitly** in the EdgeOne environment (otherwise requests go to `localhost`). Deploys are path-scoped: `.github/workflows/deploy-svelte.yml` mirrors `main` onto the `svelte-release` branch only when `apps/svelte/**` changes, and the EdgeOne production environment follows that branch.
