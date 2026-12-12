# Better Admin — React (UI Source of Truth)

The **React SPA implementation** of Better Admin and the product's **UI reference**: page structure, interactions, visuals, and design tokens are defined here, with Vue / Next.js / Nuxt aligning to this app.

- Live demo: <https://react.better-admin.cc> (Tencent Cloud EdgeOne Makers, static SPA)
- Data source: all requests go through the **NestJS API** (start `apps/nest` locally; see `VITE_API_BASE_URL` in [`.env.example`](./.env.example)); no direct database access
- UI components: **Hero UI v3 + project-level custom components** (no Shadcn / Radix); style variables follow the project design tokens, with Hero UI as the visual reference
- Core stack: React 19 · Vite 8 · TanStack Router (file-based routing) · TanStack Query · Zustand · Tailwind CSS 4 · TypeScript

## Features

Authentication (sign-in / dual tokens / silent refresh / forced sign-out) · Dashboard overview · Users / roles / permissions / menus / dictionaries / logs · My account (Supabase Storage avatar) · Organization center (organizations / positions / directory / notices / inbox / org chart / export) · Preferences · Multi-tab workspace (KeepAlive) · Command palette · Full i18n · Route transitions · Playground demos. See [`docs/feature-matrix.md`](../../docs/feature-matrix.md) for parity status.

## Commands

```bash
pnpm dev            # development
pnpm build          # production build (includes type checking)
pnpm preview        # preview the build output
pnpm lint           # ESLint
pnpm test           # Vitest
pnpm check-locales  # locale consistency check (enforced in CI)
```

## Deployment

Tencent Cloud EdgeOne Makers (static SPA): Root Directory = `apps/react`, build output `dist/`; build settings (Node / pnpm / build command / output) live in [`edgeone.json`](./edgeone.json). SPA deep-link fallback is provided by its `rewrites: [{ "source": "/*", "destination": "/index.html" }]` — without it, refreshing any deep link returns 404 (static assets are matched first, so `/assets/*` is unaffected). Only the public `VITE_API_BASE_URL` build variable is needed and **must be set explicitly**: it is inlined at build time, and the code default is `http://localhost:3000/api`. Deploys are path-scoped: `.github/workflows/deploy-react.yml` mirrors `main` onto the `react-release` branch only when `apps/react/**` changes, and the EdgeOne production environment follows that branch.
