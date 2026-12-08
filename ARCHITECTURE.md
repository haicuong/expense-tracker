# Architecture Decisions

This document describes the system architecture, implemented infrastructure, planned features, and Architecture Decision Records (ADRs) for **Expense Tracker**. Each section explicitly distinguishes between what is **`[Implemented]`** in the repository today and what is **`[Planned]`**.

## 1. Overview & Design Goals

Expense Tracker is a multi-tenant personal expense tracking application targeting **Vercel** and **Neon PostgreSQL**. Its architecture prioritizes:

- **Strict Server Boundaries**: Environment parsing, database pooling, auth, and AI orchestration stay strictly server-side (`server-only`).
- **Financial & Temporal Accuracy**: Monetary values are stored as integer USD cents (`amountCents`) and expense dates as timezone-free SQL `DATE` columns (`@db.Date`).
- **Human-in-the-Loop AI Ingestion**: Fast LLM structuring converts messy user inputs into validated drafts, requiring explicit user confirmation/audit before persisting.
- **Serverless-Safe Pooling & Quotas**: Connection pools attach to Vercel Fluid Compute lifecycles, and AI rate limits / daily quotas live outside ephemeral Next.js memory.

## 2. High-Level System Topology

```mermaid
flowchart TD
    %% Nodes
    Client["<b>Browser Client</b><br/>React 19 + Base<br/>UI / shadcn UI"]

    NextJS["<b>Next.js 16 Runtime on Vercel [Implemented]</b><br/>• cacheComponents, partialPrefetching, reactCompiler<br/>• server-only boundary: src/lib/env.ts (Zod) & src/lib/prisma.ts"]

    Neon[("<b>Neon PostgreSQL</b><br/>(Pooled: DATABASE_URL)<br/>• users<br/>• categories<br/>• expenses<br/>• ai_usages")]

    PrismaCLI["<b>Prisma 7 CLI & Seed [Implemented]</b><br/>(DATABASE_URL_UNPOOLED)<br/>• prisma.config.ts<br/>• src/prisma/seed.ts"]

    Redis[("<b>External Store</b><br/>(e.g. Redis / Upstash)")]

    Gemini["<b>Google Gemini API</b><br/>• Gemini 3.5 Flash (fast structuring)<br/>• Gemini 4 Hydrogen (chat & tools)"]

    %% Connections
    Client -->|"HTTPS (App Router / Server Actions / Route Handlers)"| NextJS

    NextJS -->|"[Implemented]<br/>pg Pool (max: 10)<br/>+ PrismaPg Adapter<br/>+ attachDatabasePool"| Neon
    PrismaCLI --> Neon

    NextJS -.->|"[Planned]<br/>IP / Burst Rate Limits"| Redis
    NextJS -.->|"[Planned]<br/>AI Requests"| Gemini

    %% Styling to distinguish Implemented vs Planned
    classDef implemented stroke:#2e7d32,stroke-width:2px;
    classDef planned stroke:#ed6c02,stroke-width:2px,stroke-dasharray: 5 5;

    class NextJS,Neon,PrismaCLI implemented;
    class Redis,Gemini planned;
```

## 3. Application & Runtime Layer `[Implemented]`

- **Framework & Compiler**: `next.config.ts` enables `cacheComponents: true`, `partialPrefetching: true`, `reactCompiler: true`, and Turbopack CSS processing via `@tailwindcss/turbopack`.
- **Server-Only Isolation**: Both `src/lib/env.ts` and `src/lib/prisma.ts` import `"server-only"` so any accidental client bundle import fails at build time.
- **Fail-Fast Environment Validation**: `src/lib/env.ts` validates `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and `NODE_ENV` (`development` | `test` | `production`) with Zod `4.6.7` on module evaluation.
- **UI & Design System**:
  - Tailwind CSS `4.3.3` with OKLCH color tokens and dark mode (`.dark` class) defined in `src/app/globals.css`.
  - `shadcn` `4.24.1` configured in `components.json` (`style: "base-nova"`, `rsc: true`) using `@base-ui/react` primitives (not Radix UI) and `lucide-react` icons, with `cn` re-exported from `src/lib/utils.ts`.
  - Root layout (`src/app/layout.tsx`) uses Next.js 16 `LayoutProps<"/">` and loads `Geist` and `Geist_Mono` fonts.

## 4. Data & Persistence Layer `[Implemented]`

- **Prisma 7 Client & Driver Adapter**:
  - `src/prisma/schema.prisma` uses the `prisma-client` generator outputting TypeScript/JS modules to the gitignored `src/generated/prisma` directory.
  - Runtime queries in `src/lib/prisma.ts` use `pg.Pool` (`max: 10`) wrapped with `@prisma/adapter-pg` (`PrismaPg`) and `@vercel/functions` (`attachDatabasePool(pool)`), cached on `globalThis` in non-production environments to survive Next.js HMR reloads.
- **Dual Connection Strings**:
  - `DATABASE_URL` (pooled) serves application runtime queries in `src/lib/prisma.ts`.
  - `DATABASE_URL_UNPOOLED` (direct) is configured in `prisma.config.ts` for schema migrations and is preferred by `src/prisma/seed.ts` (falling back to `DATABASE_URL`).
- **Schema & Data Model** (`src/prisma/migrations/20261207093537_init/migration.sql`):
  - `User` (`users`): `id`, `name`, `email` (unique), `passwordHash`, `tokenVersion` (default `0`), `createdAt`, `updatedAt`.
  - `Category` (`categories`): `id`, `userId`, `name`, `description?`, `createdAt`, unique constraint `(userId, name)`, `onDelete: Cascade` from `User`.
  - `Expense` (`expenses`): `id`, `userId`, `categoryId`, `amountCents` (integer USD cents), `description`, `occurredAt` (`@db.Date`), `createdAt`, `updatedAt`, `onDelete: Cascade` from `User`, `onDelete: Restrict` from `Category`. Composite indexes on `(userId, occurredAt DESC)` and `(userId, categoryId, occurredAt DESC)` optimize chronological and category-filtered feeds.
  - `AiUsage` (`ai_usages`): `id`, `userId`, `date` (`YYYY-MM-DD`, `VarChar(10)`), `requestCount` (default `0`), `tokensUsed` (default `0`), `updatedAt`, unique constraint `(userId, date)`, `onDelete: Cascade` from `User`.
- **Multi-Environment Migrations & Seeding**:
  - `package.json` separates migration scripts for default (`db:migrate:deploy`), test (`db:migrate:test` via `.env.test`), production (`db:migrate:prod` via `.env.production`), and combined local sync (`db:migrate:local`).
  - `src/prisma/seed.ts` idempotently seeds two users (`alice@example.com` and `bob@example.com`) with 4 default categories each (`Food`, `Transport`, `Subscriptions`, `Utilities`) and sample expenses across the previous and current month, disconnecting both `prisma` and `pool` on exit.

## 5. AI Data Ingestion & Chat Architecture `[Planned]`

The AI layer uses a two-tier Gemini architecture tailored to latency vs. reasoning needs:

1. **Fast Structuring Pipeline — Gemini 3.5 Flash `[Planned]`**:
   - **Purpose**: Rapidly parse, normalize, and structure messy user-provided expense text/notes into candidate records.
   - **Flow**: Raw messy input -> Rate limit & daily quota check -> Gemini 3.5 Flash structured extraction -> Zod schema validation & category matching -> Draft preview presented to the user -> **Explicit user final confirmation / audit** -> Atomic write to `expenses` + `ai_usages` increment.
   - **Invariant**: Unconfirmed AI output is never silently committed to `expenses`.

2. **Conversational Assistant — Gemini 4 Hydrogen `[Planned]`**:
   - **Purpose**: Multi-turn chat for querying, summarizing, and analyzing user-scoped expense history, with tool access to structure or draft expenses during conversation.
   - **Guardrails**: Query tools execute strictly within the authenticated `userId` scope; any expense structuring/drafting tool invokes the same Zod validation and user confirmation flow before database writes.

## 6. Authentication & Multi-Tenancy `[Planned]`

- **Password Hashing**: Replace the seed placeholder (`"seed-placeholder-hash"`) with Argon2id hashing into `users.password_hash`.
- **Session / Token Revocation**: Include `users.token_version` in issued session/JWT claims and validate it server-side so password changes or explicit sign-out-all actions invalidate existing tokens immediately without a separate session table.
- **Tenant Isolation**: Every `Category`, `Expense`, and `AiUsage` read or write must filter by the authenticated `userId` and verify ownership on single-record operations.

## 7. Architecture Decision Records (ADRs)

### ADR-001: Hybrid AI Usage Persistence & Rate Limiting (Postgres `AiUsage` + External Store)

- **Context**: Next.js serverless / Fluid Compute functions on Vercel do not share reliable in-memory state across instances or cold starts. Both short-window abuse protection (per-IP and burst throttling) and durable per-account daily quota accounting (`requestCount`, `tokensUsed`) are required.
- **Decision**: Use a hybrid persistence model:
  - **PostgreSQL `AiUsage` (`ai_usages`) `[Schema Implemented]`**: Durable per-account, per-day ledger keyed by `@@unique([userId, date])` for daily request/token caps and auditability.
  - **External Low-Latency Store (e.g., Redis / Upstash) `[Planned]`**: Ephemeral sliding-window / token-bucket counters for cross-instance IP rate limiting and burst protection before invoking Gemini APIs.
- **Consequences**: Prevents serverless memory drift, keeps high-frequency IP throttling off the primary relational database, and preserves transactional daily account usage in Postgres alongside user records.

### ADR-002: Two-Tier Gemini Model Split with Mandatory User Confirmation

- **Context**: Structuring messy expense text demands low latency and predictable schema adherence, whereas conversational analytics and ad-hoc querying demand stronger reasoning and tool orchestration. Writing AI-extracted financial records automatically risks silent amounts/dates/category errors.
- **Decision**: Pair **Gemini 3.5 Flash** (fast messy-data structuring) with **Gemini 4 Hydrogen** (conversational analysis, querying, and tool-assisted drafting), and enforce a mandatory **user final confirmation / audit** step before persisting any AI-drafted expense.
- **Consequences**: Keeps ingestion responsive and cost-efficient while reserving higher-capability reasoning for chat, and guarantees human oversight over persisted financial data.

### ADR-003: Dual Pooled/Unpooled Neon Connections with `attachDatabasePool`

- **Context**: Serverless functions can exhaust PostgreSQL connection limits under burst concurrency, while Prisma schema migrations require direct connections unsupported by transaction-mode poolers.
- **Decision**: Route runtime queries in `src/lib/prisma.ts` through pooled `DATABASE_URL` with `pg.Pool` (`max: 10`), `@prisma/adapter-pg`, and `@vercel/functions` `attachDatabasePool(pool)`, while routing `prisma.config.ts` migrations through `DATABASE_URL_UNPOOLED`.
- **Consequences**: Prevents connection exhaustion in Vercel deployments and avoids pooler incompatibilities during `prisma migrate`.

### ADR-004: Integer USD Cents (`amountCents`) and Date-Only (`@db.Date`) Modeling

- **Context**: Floating-point currency arithmetic introduces rounding drift, and storing expense calendar dates as timestamps causes off-by-one-day bugs across user timezones.
- **Decision**: Store monetary amounts as `Int` USD cents (`amountCents`, e.g., `$12.50 = 1250`) and expense occurrence dates as PostgreSQL `DATE` (`@db.Date`, written at UTC midnight in `src/prisma/seed.ts`).
- **Consequences**: Exact integer aggregation in SQL/TypeScript and consistent calendar dates regardless of client timezone. (Multi-currency support would require adding a currency code column later.)

### ADR-005: `Restrict` Category Deletion vs. `Cascade` User Deletion

- **Context**: Deleting a user should cleanly remove all owned data, whereas deleting a category that still has historical expenses would silently destroy financial records if cascaded.
- **Decision**: Configure `onDelete: Cascade` on all `User` foreign keys (`categories`, `expenses`, `ai_usages`) and `onDelete: Restrict` on `Expense.category`.
- **Consequences**: Account deletion is atomic; category deletion requires explicit reassignment or guard handling in application logic when expenses exist.

### ADR-006: Prisma 7 Generated Client (`src/generated/prisma`) with Driver Adapter

- **Context**: Prisma 7 decouples the CLI config (`prisma.config.ts`), removes default binary-engine connection assumptions in favor of explicit driver adapters, and recommends generating the client into source-controlled path mappings rather than `node_modules`.
- **Decision**: Output the `prisma-client` generator to gitignored `src/generated/prisma` and instantiate `PrismaClient` with `PrismaPg`.
- **Consequences**: Clean TypeScript resolution via `@/generated/prisma/client`, deterministic builds (`npm run build` runs `prisma migrate deploy && prisma generate && next build`), and zero reliance on `node_modules` mutation.

## 8. Testing & Verification Strategy `[Partially Implemented / Planned]`

- **Type & Lint Gates `[Implemented]`**: Strict TypeScript (`tsconfig.json`) and ESLint 10 (`eslint.config.mjs` with `eslint-config-next/core-web-vitals` and `typescript`).
- **Isolated Test Database & Multi-Tenant Seed `[Implemented]`**: Dedicated `.env.test` migration script (`npm run db:migrate:test`) and two-user seed (`alice@example.com`, `bob@example.com`) designed to validate cross-tenant isolation.
- **Test Runner `[Planned]`**: `vitest` (`5.1.2`) is installed in `devDependencies`; test configuration, `test` npm scripts, unit tests (Zod schemas, currency/date helpers, AI parser normalization), and DB integration tests will be added as application features are built.
