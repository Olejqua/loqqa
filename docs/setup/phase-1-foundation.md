# Phase 1 Foundation Setup

## Required Accounts

1. Clerk project (authentication + organizations)
2. Postgres database (Supabase or Neon)
3. GitHub App registration (webhooks + repository access)
4. Optional: Redis provider for upcoming queue phase

## Environment Setup

1. Copy `.env.example` to `.env.local`.
2. Replace mock values with real credentials.

Required keys:
- `DATABASE_URL`
- `DIRECT_URL`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `CLERK_WEBHOOK_SIGNING_SECRET`
- `NEXT_PUBLIC_CLERK_SIGN_IN_URL`
- `NEXT_PUBLIC_CLERK_SIGN_UP_URL`
- `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL`
- `NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL`
- `GITHUB_APP_ID`
- `GITHUB_WEBHOOK_SECRET`
- `GITHUB_APP_PRIVATE_KEY`

## Install and Run

```bash
pnpm install
pnpm run prisma:validate
pnpm run prisma:generate
pnpm run test:legacy
pnpm run test:unit
pnpm run test:integration
pnpm run dev
```

## Testing Commands

- `pnpm run test:legacy`: existing Node test runner suite.
- `pnpm run test:unit`: Vitest unit suite.
- `pnpm run test:integration`: Vitest integration suite.
- `RUN_CONTAINER_TESTS=1 pnpm run test:integration`: enables Testcontainers-backed Postgres integration tests.
- `pnpm run test:e2e`: Playwright suite.

## Prisma Workflow

1. Update `prisma/schema.prisma`
2. Create migration

```bash
pnpm run prisma:migrate:dev --name init_foundation
```

3. Regenerate client if needed:

```bash
pnpm run prisma:generate
```

## Clerk Baseline Routing

- Public route: `/`
- Protected route namespace: `/app`
- Middleware protects `/app(.*)` and `/api/internal(.*)`

## GitHub Integration Endpoints

- Webhook ingest: `/api/internal/github/webhook`
- Manual PR export trigger: `/api/internal/github/sync`

Expected webhook headers from GitHub:
- `x-hub-signature-256`
- `x-github-delivery`
- `x-github-event`

## Notes

- `AutomationRule` schema is present as a v2 seam only.
- Role mapping from Clerk org roles lives in `src/lib/auth/auth-adapter.mjs`.
