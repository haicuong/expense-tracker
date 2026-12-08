<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# Project Agent Guide

This repository is **Expense Tracker** (`package.json` name: `invoice-tracker`), a multi-tenant Next.js 16 + Prisma 7 + Neon PostgreSQL application.

## 1. Current Implementation Status vs. Roadmap

- **Implemented**:
  - Next.js `16.5.0` App Router shell (`src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`), React `19.3.1`, TypeScript `5` (`strict: true`).
  - Tailwind CSS `4.3.3` + `shadcn` `4.24.1` (`base-nova` over `@base-ui/react`, `lucide-react`, `cn`).
  - Prisma `7.10.1` schema (`src/prisma/schema.prisma`), initial migration (`src/prisma/migrations/20261207093537_init/migration.sql`), idempotent two-user seed (`src/prisma/seed.ts`), and shared pool singleton (`src/lib/prisma.ts`).
  - Server-only Zod `4.6.7` environment validation (`src/lib/env.ts`).
- **Planned (Do NOT assume these exist yet — check files before referencing)**:
  - Custom authentication with Argon2id password hashing and `users.token_version` revocation.
  - Expense/Category CRUD routes and analytics UI.
  - Two-tier Gemini AI pipeline:
    - **Gemini 3.5 Flash** for fast parsing/structuring of messy data with mandatory **user final confirmation / audit** before DB persistence.
    - **Gemini 4 Hydrogen** for conversational expense analysis/querying with tool access to structure/draft expenses.
  - Hybrid AI rate limiting: Postgres `AiUsage` (`ai_usages`) for durable per-account daily quotas + external store (e.g., Redis/Upstash) for cross-instance IP and burst rate limits.
  - Vitest test suite (`vitest` `5.1.2` is installed in `devDependencies`, but no config, test script, or test files exist yet).

## 2. Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Run `prisma migrate deploy && prisma generate && next build` |
| `npm run start` | Start production Next.js server |
| `npm run lint` | Run ESLint (`eslint.config.mjs`) |
| `npx tsc --noEmit` | Type-check the project (no `typecheck` npm script defined) |
| `npm run db:generate` | Generate Prisma 7 client into `src/generated/prisma` |
| `npm run db:migrate:dev` | Create and apply a local dev migration |
| `npm run db:migrate:deploy` | Apply pending migrations with default env |
| `npm run db:migrate:test` | Apply pending migrations with `.env.test` (`--override`) |
| `npm run db:migrate:prod` | Apply pending migrations with `.env.production` (`--override`) |
| `npm run db:migrate:local` | Run `db:migrate:deploy` and `db:migrate:test` |
| `npx prisma db seed` | Run `tsx src/prisma/seed.ts` (configured in `prisma.config.ts`) |

## 3. Codebase Map & Path Aliases

- Path aliases (`tsconfig.json`): `@/*` -> `./src/*`, `@components/*` -> `./src/components/*`.
- Key files:
  - `next.config.ts` — `cacheComponents: true`, `partialPrefetching: true`, `reactCompiler: true`, Turbopack CSS loader (`@tailwindcss/turbopack`).
  - `prisma.config.ts` — Prisma 7 config pointing to `src/prisma/schema.prisma`, `src/prisma/migrations`, seed command `tsx src/prisma/seed.ts`, and `DATABASE_URL_UNPOOLED`.
  - `src/lib/env.ts` — `server-only` Zod schema for `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `NODE_ENV`.
  - `src/lib/prisma.ts` — `server-only` Prisma 7 client singleton (`pg` `Pool` `max: 10`, `@vercel/functions` `attachDatabasePool`, `@prisma/adapter-pg` `PrismaPg`).
  - `src/lib/utils.ts` — re-exports `cn` from `"cn"`.
  - `src/components/ui/button.tsx` — `shadcn` (`base-nova`) Button built on `@base-ui/react/button`.
  - `src/generated/prisma/` — **gitignored** generated Prisma client (run `npm run db:generate` if missing).
  - `components.json` — `shadcn` configuration (`base-nova`, `rsc: true`, `lucide` icons, `src/app/globals.css`).

## 4. Framework & UI Conventions

- **Next.js 16**: Read relevant docs in `node_modules/next/dist/docs/` before using or changing Next.js APIs (especially caching with `cacheComponents: true`, `partialPrefetching: true`, Server Actions, and `LayoutProps<"/">`).
- **Server-Only Guard**: Add `import "server-only";` at the top of all server-only infrastructure, database, auth, env, and AI modules so accidental client imports fail at build time.
- **UI Primitives**: `shadcn` here uses `@base-ui/react` (`base-nova` style) — **not** Radix UI. Follow `src/components/ui/button.tsx` patterns (`data-slot`, `cva`, `cn`, Tailwind v4 OKLCH CSS variables in `src/app/globals.css`).

## 5. Database & Prisma 7 Conventions

- **Prisma Import Path**: Always import `PrismaClient` and generated types from `@/generated/prisma/client` (never `@prisma/client`).
- **Shared Singleton**: In application code, always import `{ prisma }` from `@/lib/prisma`. Do not instantiate new `PrismaClient` or `pg.Pool` objects inside routes, Server Actions, or components.
- **Pooled vs. Unpooled URLs**: Runtime app code uses pooled `DATABASE_URL` (`src/lib/prisma.ts`); migrations (`prisma.config.ts`) use `DATABASE_URL_UNPOOLED`; standalone scripts (like `src/prisma/seed.ts`) prefer `DATABASE_URL_UNPOOLED ?? DATABASE_URL` and must disconnect both `prisma` and `pool` in `finally`.
- **Schema Changes**: Edit `src/prisma/schema.prisma`, run `npm run db:migrate:dev`, and regenerate `src/generated/prisma` via `npm run db:generate`. Keep `src/prisma/seed.ts` idempotent.

## 6. Domain Invariants & Guardrails

- **Money in Integer Cents**: Store and compute amounts in integer USD cents (`Expense.amountCents`, e.g., `$12.50 = 1250`). Never store currency amounts as floats.
- **Dates**: `Expense.occurredAt` is `@db.Date` (calendar date only; normalize to UTC midnight when constructing `Date` values, as in `src/prisma/seed.ts`). `AiUsage.date` is a `YYYY-MM-DD` string (`VarChar(10)`).
- **Multi-Tenant Isolation**: Every query and mutation on `Category`, `Expense`, and `AiUsage` must be strictly scoped to the authenticated `userId`. Seed data provides `alice@example.com` and `bob@example.com` specifically to verify cross-user isolation.
- **Foreign Key Semantics**: `User` relations use `onDelete: Cascade`; `Expense.category` uses `onDelete: Restrict`. Category deletion flows must check for or handle existing expenses rather than assuming cascade deletion.
- **Environment Variables**: Add any new required env vars to `src/lib/env.ts` (Zod v4) and add placeholder keys to `.env.example`. Never commit real `.env*` files.
- **AI Pipeline Guardrails (for upcoming AI work)**:
  - Validate all structured outputs from Gemini 3.5 Flash and Gemini 4 Hydrogen tool calls with Zod before rendering drafts or writing to Postgres.
  - Require explicit **user final confirmation / audit** before persisting AI-structured or AI-drafted expenses.
  - Enforce both external-store IP/burst rate limiting and durable Postgres `AiUsage` daily account quotas (`requestCount`, `tokensUsed` per `(userId, date)`).

## 7. Installed Workspace Skills

Repo-local Neon and Prisma skills are installed under `.agents/skills/` (tracked in `skills-lock.json`), including `neon-*` and `prisma-*` (`prisma-cli`, `prisma-client-api`, `prisma-orm-setup`, `prisma-postgres-setup`, `neon-postgres`, `neon-ai-gateway`, etc.). Consult the relevant `SKILL.md` before modifying database, Neon, or Prisma configurations.

## 8. Pre-Handoff Verification

After code or schema changes:
1. Run `npm run db:generate` if `src/prisma/schema.prisma` changed.
2. Run `npm run lint` and `npx tsc --noEmit`.
3. Run `npm run build` when verifying production compilation or Next.js `cacheComponents` / Server Component boundaries.
4. Keep both `<!-- BEGIN:nextjs-agent-rules -->` and `<!-- BEGIN:nextjs-agent-upgrade -->` blocks at the top of `AGENTS.md` untouched.
