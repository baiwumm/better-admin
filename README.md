<p align="center">
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <!-- Brand asset source: assets/logo/ (light/dark variants follow the artwork color, see docs/ui-spec.md §19.3) -->
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/logo-light.svg" />
    <img src="assets/logo/logo-dark.svg" width="112" height="112" alt="Better Admin Logo" />
  </picture>
</p>

<h1 align="center">Better Admin</h1>

<p align="center">
  One product, one UI, one set of business logic, one database —<br />
  an open-source full-stack admin system (admin dashboard template) implemented independently with <strong>React, Vue, Next.js, Nuxt, Svelte, and NestJS</strong>.
</p>

<p align="center">
  <a href="https://www.better-admin.cc"><img src="https://img.shields.io/badge/docs-live-0A0A0A?style=flat-square" alt="Docs site" /></a>
  <a href="https://github.com/baiwumm/better-admin/actions/workflows/ci.yml"><img src="https://github.com/baiwumm/better-admin/actions/workflows/ci.yml/badge.svg?branch=main&style=flat-square" alt="CI" /></a>
  <img src="https://img.shields.io/github/package-json/v/baiwumm/better-admin?style=flat-square&label=version" alt="Current version" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-0A0A0A?style=flat-square" alt="MIT License" /></a>
  <a href="https://hub.xerj.org/contributors/baiwumm"><img src="https://hub.xerj.org/contributors/baiwumm/badge.svg" alt="XERJ Corpus Hub contributor" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-111?style=flat-square&logo=react&logoColor=61DAFB&labelColor=111" alt="React 19" />
  <img src="https://img.shields.io/badge/Vue-3.5-111?style=flat-square&logo=vuedotjs&logoColor=42b883&labelColor=111" alt="Vue 3.5" />
  <img src="https://img.shields.io/badge/Next.js-16-111?style=flat-square&logo=nextdotjs&logoColor=fff&labelColor=111" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/Nuxt-4-111?style=flat-square&logo=nuxt&logoColor=00DC82&labelColor=111" alt="Nuxt 4" />
  <img src="https://img.shields.io/badge/Svelte-5-111?style=flat-square&logo=svelte&logoColor=FF3E00&labelColor=111" alt="Svelte 5" />
  <img src="https://img.shields.io/badge/NestJS-11-111?style=flat-square&logo=nestjs&logoColor=DD0031&labelColor=111" alt="NestJS 11" />
  <img src="https://img.shields.io/badge/ORM-Drizzle-111?style=flat-square&logo=drizzle&logoColor=C5F7A6&labelColor=111" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/DB-PostgreSQL-111?style=flat-square&logo=postgresql&logoColor=336791&labelColor=111" alt="PostgreSQL (Supabase)" />
</p>

<p align="center">
  📚 <a href="https://www.better-admin.cc">Documentation</a> ·
  🧩 <a href="docs/feature-matrix.md">Feature matrix</a> ·
  🤖 <a href="AGENTS.md">Dev conventions</a> ·
  📈 <a href="docs/progress.md">Progress log</a>
</p>

## 🎬 Promo video

<p align="center">
  <video src="https://github.com/user-attachments/assets/79289879-3fe4-468a-893b-e39427e63c27" width="90%" controls muted playsinline></video>
</p>

## ✨ Highlights

- **Multi-stack parity**: one product, one UI, one set of business logic, one database — implemented independently with React, Vue, Next.js, Nuxt, Svelte, and NestJS.
- **Feature parity**: the first four frontends are aligned at 30/30, with only two intentional architecture differences; Svelte has implemented all of stage 3 (M0–M4) with acceptance fixes, docs, launch preparation, keyboard sorting, and the Playground port (10 routes: 9 demo pages + 1 unsupported notice; theme-switch-animation 0.8.0 Svelte adapter connected) complete — 30 applicable features are implemented and pending the first launch to turn ✅, with Playground turning ✅ after launch while keeping the skip note — and will ship together with the stage-3 single acceptance, merge, and first launch ([feature matrix](docs/feature-matrix.md)).
- **Auth & RBAC**: dual-token JWT sessions and permission bitmasks, enforced on the server ([auth docs](https://www.better-admin.cc/docs/architecture/auth/)).
- **Contract-first API**: OpenAPI is the single source of truth for every app ([API contract](https://www.better-admin.cc/docs/architecture/api/)).
- **One data layer**: PostgreSQL + Drizzle ORM with the same 17 tables across stacks ([database design](https://www.better-admin.cc/docs/architecture/database/)).
- **UI consistency**: React is the UI source of truth; Hero UI and Nuxt UI v4 are aligned visually and behaviorally ([UI spec](https://www.better-admin.cc/docs/design/ui/)).

## 🌐 Live Demo

All sites run in read-only demo mode: the login page offers one-click "Admin / Random user" sign-in, and write operations are blocked by a read-only guard.

| App | URL | Hosting |
| --- | --- | --- |
| Docs | <https://www.better-admin.cc> | Tencent Cloud EdgeOne Makers (static export) |
| React (UI reference) | <https://react.better-admin.cc> | Tencent Cloud EdgeOne Makers (static SPA) |
| Vue | <https://vue.better-admin.cc> | Tencent Cloud EdgeOne Makers (static SPA) |
| Next.js | <https://next.better-admin.cc> | Vercel |
| Nuxt | <https://nuxt.better-admin.cc> | Vercel |
| Svelte | <https://svelte.better-admin.cc> | Tencent Cloud EdgeOne Makers (static SPA; first launch after the stage-3 merge, pending) |
| NestJS API | <https://api.better-admin.cc> | Render |

The six sites above Docs / React / Vue / Next.js / Nuxt / NestJS are live; Svelte's stage 3 (M0–M4) is fully implemented with acceptance fixes and launch preparation done, awaiting user sign-off for the single merge into `main` and first launch.

- Swagger: <https://api.better-admin.cc/docs>
- API contract (single source of truth): [`apps/nest/openapi/openapi.yaml`](apps/nest/openapi/openapi.yaml)
- Database: one PostgreSQL instance (Supabase) shared by every app, accessed through Drizzle ORM

## 📖 Documentation Site

| Page | Contents |
| --- | --- |
| [Overview](https://www.better-admin.cc/docs/) | App responsibilities, data flow, and architecture rules |
| [Quick start](https://www.better-admin.cc/docs/start/quick-start/) | Run all apps locally |
| [API contract](https://www.better-admin.cc/docs/architecture/api/) | Response envelope, pagination, and error codes |
| [Auth & RBAC](https://www.better-admin.cc/docs/architecture/auth/) | Dual-token JWT and permission bitmasks |
| [Database design](https://www.better-admin.cc/docs/architecture/database/) | 17 tables and permission-bit storage |
| [UI spec](https://www.better-admin.cc/docs/design/ui/) | Design tokens and component priority |
| [React implementation](https://www.better-admin.cc/docs/frontends/react/) | UI reference, structure, and data flow |
| [Vue implementation](https://www.better-admin.cc/docs/frontends/vue/) | React parity with Nuxt UI v4 |
| [Next.js implementation](https://www.better-admin.cc/docs/frontends/next/) | Full-stack App Router implementation |
| [Nuxt implementation](https://www.better-admin.cc/docs/frontends/nuxt/) | Full-stack Nitro implementation |
| [Svelte implementation](https://www.better-admin.cc/docs/frontends/svelte/) | SvelteKit SPA + shadcn-svelte implementation (stage 3 M0–M4 implemented with docs/launch prep, keyboard sorting, and Playground 9 demos + 1 unsupported notice; 30 applicable features pending first launch to turn ✅, Playground turning ✅ with react-okr-tree skip note) |

## 🧱 Tech Stack

| App | Directory | Stack | UI library |
| --- | --- | --- | --- |
| React | [`apps/react`](apps/react) | React 19 + Vite 8 + TanStack Router/Query + Zustand | Hero UI v3 |
| Vue | [`apps/vue`](apps/vue) | Vue 3.5 + Vite 8 + Pinia + vue-query | Nuxt UI v4 |
| Next.js | [`apps/next`](apps/next) | Next 16 App Router (full-stack, no NestJS dependency) | Hero UI v3 |
| Nuxt | [`apps/nuxt`](apps/nuxt) | Nuxt 4 + Nitro (full-stack, no NestJS dependency) | Nuxt UI v4 |
| Svelte | [`apps/svelte`](apps/svelte) | Svelte 5 + SvelteKit 3 SPA (pure frontend) + TanStack Query/Table | shadcn-svelte |
| NestJS | [`apps/nest`](apps/nest) | Nest 11 + Drizzle ORM + PostgreSQL | — |
| Docs site | [`apps/website`](apps/website) | Next 16 static export; fumadocs for `/docs` | fumadocs-ui |

React is the **UI source of truth**: the frontends share page structure, interactions, and behavior (see [`docs/ui-spec.md`](docs/ui-spec.md)); the first four share the same design tokens, while Svelte uses shadcn-svelte defaults.

## 📁 Project Structure

```text
better-admin/
├── apps/          # Independently runnable / buildable / deployable apps
├── docs/          # Requirements, UI spec, progress, mechanisms
├── assets/logo/   # Shared brand assets
├── scripts/       # Repo-level scripts (version sync)
├── package.json   # Single source of truth for the product version
└── AGENTS.md      # Development conventions
```

Each app is self-contained: no pnpm workspace, separate lockfile / install / build / deploy.

## 🚀 Quick Start

```bash
# Backend API (data source for React / Vue; inject server-side env vars first, see AGENTS.md §9)
cd apps/nest && pnpm install
pnpm db:migrate && pnpm db:seed
pnpm start:dev            # http://localhost:3000/api (Swagger at /docs)

# Any frontend
cd apps/react && pnpm install && pnpm dev    # or apps/vue / apps/svelte
cd apps/next && pnpm install && pnpm dev     # or apps/nuxt (full-stack, connects to the DB directly)
```

Requirements: Node.js ≥ 20, pnpm (version pinned per app), and a PostgreSQL connection string in server-side env vars (see each app's `.env.example`).

## 🤖 Ask an AI About the Code

This repository is indexed by [XERJ Corpus Hub](https://hub.xerj.org/contributors/baiwumm) as an agent-readable corpus. Point an AI coding agent at the repo and ask where a feature lives or how it works — answers cite files and lines instead of relying on model memory.

- AI entry point for the docs site: [`llms.txt`](https://www.better-admin.cc/llms.txt)

## 📚 Repository Docs

Repository documentation:

| Document | Contents |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Development conventions and agent rules |
| [`docs/requirements.md`](docs/requirements.md) | Product requirements |
| [`docs/feature-matrix.md`](docs/feature-matrix.md) | Feature parity across the frontends |
| [`docs/launch-runbook.md`](docs/launch-runbook.md) | Deployment, smoke tests, rollback |

## ❓ FAQ

**What is Better Admin?**
An open-source full-stack admin system (admin dashboard template): one product, UI, business logic, and database, implemented independently with React, Vue, Next.js, Nuxt, Svelte, and NestJS.

**Why implement the same product across multiple stacks?**
To compare how one product lands across different stacks and provide a reference implementation; every app runs, builds, and deploys independently.

**Do all versions share the same database?**
Yes. One PostgreSQL database with Drizzle ORM; schema, data model, business rules, data types, and API contract stay aligned.

**Can I use it commercially?**
Yes. The project is MIT licensed; keep the copyright notice. Issues and pull requests are welcome.

## 🤝 Contributing

Issues and pull requests are welcome. Read [`AGENTS.md`](AGENTS.md) before making changes; when adding a feature or changing feature status, update [`docs/feature-matrix.md`](docs/feature-matrix.md) too.

## ⚖️ License

[MIT](./LICENSE) — see `LICENSE` for copyright (© 2026 baiwumm).
