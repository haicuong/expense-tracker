# Expense Tracker

An expense tracker web application featuring a two-tier Gemini AI workflow: fast structured extraction of messy expense inputs with explicit user confirmation/audit, plus conversational spending analysis and drafting.

## Project Status

### Implemented

- **App Foundation**: Next.js `16.5.0` App Router (`cacheComponents`, `partialPrefetching`, `reactCompiler`, Turbopack) with React `19.3.1` and strict TypeScript `5`.
- **UI & Styling**: Tailwind CSS `4.3.3` with OKLCH CSS variables, `tw-animate-css`, `shadcn` `4.24.1` (`base-nova` style built on `@base-ui/react`), `lucide-react`, and Geist / Geist Mono fonts.
- **Database & ORM**: PostgreSQL (Neon) with Prisma `7.10.1` (`prisma-client` generator outputting to `src/generated/prisma`, `prisma.config.ts`, `@prisma/adapter-pg`, `pg` connection pool, and `@vercel/functions` `attachDatabasePool`).
- **Schema & Migrations**: Initial relational schema (`users`, `categories`, `expenses`, `ai_usages`) and migration in `src/prisma/migrations/20261207093537_init/`.
- **Environment Validation**: Fail-fast Zod `4.6.7` validation in `src/lib/env.ts` guarded with `server-only`.
- **Database Seeding**: Idempotent seed script (`src/prisma/seed.ts`) creating two isolated demo users (`alice@example.com`, `bob@example.com`), default categories, and multi-month sample expenses.

### Planned / Roadmap

- **Authentication & Sessions**: Custom auth with Argon2id password hashing and `tokenVersion`-based session/token revocation.
- **Expense & Category Management**: Full CRUD UI, filtering, and analytics dashboards scoped per user.
- **AI Ingestion Pipeline (Gemini 3.5 Flash)**: Fast parsing, validation, and structuring of messy expense inputs with a mandatory **user final confirmation / audit** step before persisting.
- **AI Assistant Chat (Gemini 4 Hydrogen)**: Conversational interface to query and analyze spending, with tool access to structure/draft expenses under the same validation and confirmation guardrails.
- **Hybrid AI Usage & Rate Limiting**: Durable per-account daily quotas in Postgres (`ai_usages`) paired with an external store (e.g., Redis/Upstash) for cross-instance IP and burst rate limiting.
- **Automated Test Suite**: Vitest (`5.1.2` installed) configuration, test scripts, and unit/integration tests.

## Tech Stack

| Layer          | Technology                                                                     | Notes                                                     |
| -------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Framework      | Next.js `16.5.0`, React `19.3.1`, TypeScript `5`                               | App Router, React Compiler, Turbopack                     |
| Styling & UI   | Tailwind CSS `4.3.3`, `shadcn` (`base-nova`), `@base-ui/react`, `lucide-react` | OKLCH theme tokens in `src/app/globals.css`               |
| Database & ORM | Neon PostgreSQL, Prisma `7.10.1`, `@prisma/adapter-pg`, `pg`                   | Pooled runtime + unpooled migrations                      |
| Validation     | Zod `4.6.7`, `server-only`                                                     | Strict server-side env and payload validation             |
| Hosting        | Vercel (`@vercel/functions`)                                                   | Fluid Compute pool attachment (`Planned` full deployment) |
| AI Models      | Gemini 3.5 Flash, Gemini 4 Hydrogen                                            | `Planned` (structuring + chat/analysis)                   |
| Rate Limiting  | Postgres `AiUsage` + Redis/Upstash                                             | `Planned` (daily account quotas + IP/burst limits)        |
| Auth & Testing | Argon2id + `tokenVersion`, Vitest `5.1.2`                                      | `Planned` (`vitest` dependency installed)                 |

## Project Structure

```text
.
├── .agents/skills/          # Installed Neon and Prisma agent skills
├── public/                  # Static SVG assets
├── src/
│   ├── app/                 # Next.js App Router pages, layout, and globals.css
│   ├── components/ui/       # shadcn (base-nova / @base-ui/react) UI primitives
│   ├── generated/prisma/    # Gitignored Prisma 7 generated client
│   ├── lib/
│   │   ├── env.ts           # Zod-validated server-only environment config
│   │   ├── prisma.ts        # Shared pg Pool + PrismaPg singleton
│   │   └── utils.ts         # Utility exports (cn)
│   └── prisma/
│       ├── migrations/      # SQL migration history
│       ├── schema.prisma    # PostgreSQL schema (User, Category, Expense, AiUsage)
│       └── seed.ts          # Idempotent two-user seed script
├── .env.example             # Required environment variable template
├── AGENTS.md                # AI coding agent instructions and invariants
├── ARCHITECTURE.md          # System architecture and ADRs
├── components.json          # shadcn configuration
├── eslint.config.mjs        # ESLint 10 Next.js + TypeScript config
├── next.config.ts           # Next.js 16 configuration
├── package.json             # Dependencies and npm scripts
├── prisma.config.ts         # Prisma 7 CLI & migration configuration
└── tsconfig.json            # TypeScript compiler options and path aliases
```

## Getting Started

### Prerequisites

- Node.js (LTS recommended) and `npm`
- A PostgreSQL database (such as [Neon](https://neon.com)), providing both a pooled connection string (`DATABASE_URL`) and a direct/unpooled connection string (`DATABASE_URL_UNPOOLED`)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (or `.env.local`) and fill in your PostgreSQL connection strings:

```bash
cp .env.example .env
```

Required variables validated by `src/lib/env.ts`:

- `DATABASE_URL` — Pooled PostgreSQL URL used by the Next.js runtime (`src/lib/prisma.ts`).
- `DATABASE_URL_UNPOOLED` — Direct PostgreSQL URL used by Prisma CLI migrations (`prisma.config.ts`) and preferred by `src/prisma/seed.ts`.
- `NODE_ENV` — `development` | `test` | `production` (defaults to `development`).

Optional environment files referenced by migration scripts:

- `.env.test` — Used by `npm run db:migrate:test` and `npm run db:migrate:local`.
- `.env.production` — Used by `npm run db:migrate:prod`.

### 3. Run Migrations, Generate Prisma Client, and Seed

```bash
npm run db:migrate:dev
npm run db:generate
npx prisma db seed
```

`npx prisma db seed` executes `tsx src/prisma/seed.ts` and idempotently seeds two demo users for testing multi-tenant isolation:

- `alice@example.com` (`Alice Demo`) — 4 default categories (`Food`, `Transport`, `Subscriptions`, `Utilities`) and 12 sample expenses across the previous and current month.
- `bob@example.com` (`Bob Test`) — 4 default categories and 2 sample expenses.

> **Note:** Seeded users currently use a placeholder `passwordHash` (`"seed-placeholder-hash"`) until Argon2id authentication is implemented.

### 4. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

| Command                     | Description                                                                 |
| --------------------------- | --------------------------------------------------------------------------- |
| `npm run dev`               | Start the Next.js development server                                        |
| `npm run build`             | Deploy migrations, generate Prisma client, and build Next.js for production |
| `npm run start`             | Start the production Next.js server                                         |
| `npm run lint`              | Run ESLint across the repository                                            |
| `npm run db:generate`       | Generate the Prisma 7 client into `src/generated/prisma`                    |
| `npm run db:migrate:dev`    | Create and apply a development migration                                    |
| `npm run db:migrate:deploy` | Apply pending migrations using the default environment                      |
| `npm run db:migrate:test`   | Apply pending migrations against `.env.test`                                |
| `npm run db:migrate:prod`   | Apply pending migrations against `.env.production`                          |
| `npm run db:migrate:local`  | Run `db:migrate:deploy` followed by `db:migrate:test`                       |
| `npx prisma db seed`        | Run `src/prisma/seed.ts` via `tsx`                                          |

## Documentation & License

- [Architecture Decisions](./ARCHITECTURE.md)
- [Agent Guide & Coding Conventions](./AGENTS.md)
- Licensed under the [MIT License](./LICENSE) (Copyright © 2026 Nguyễn Hải Cường).
