# Phase 1 Foundation (Prisma + Clerk) Implementation Plan

> Status (2026-02-12): Completed. Next execution plan: `/Users/olejqua/projects/ai-localiser/docs/plans/2026-02-12-github-integration-vertical-slice-implementation.md`.

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build production-ready Phase 1 foundation with Prisma schema, Clerk authentication baseline, org/role adapter, and environment scaffolding.

**Architecture:** Keep a single Next.js app with Prisma-backed domain data and Clerk as the identity/organization provider for v1. Add a thin internal auth adapter so business logic is decoupled from Clerk APIs. Use schema/index patterns aligned with Supabase Postgres guidance (FK indexes, composite indexes, constraints) and Prisma best practices (explicit relations, enums, timestamps).

**Tech Stack:** Next.js 15, React 19, TypeScript, Prisma ORM, PostgreSQL (Supabase-compatible), Clerk, `shadcn/ui` for UI components, Node test runner.

---

### Task 1: Add foundation dependencies and scripts

**Files:**
- Modify: `package.json`

**Step 1: Write the failing test**
No behavior test needed; this is dependency/tooling setup.

**Step 2: Run verification to confirm current scripts are insufficient**
Run: `pnpm run prisma:validate`
Expected: FAIL with missing script.

**Step 3: Write minimal implementation**
Add dependencies and scripts:
- `@prisma/client`, `prisma`
- `@clerk/nextjs`
- `prisma:generate`, `prisma:validate`, `prisma:migrate:dev`

**Step 4: Run verification**
Run: `pnpm run test`
Expected: PASS (existing tests still green).

**Step 5: Commit**
`git commit -m "chore: add prisma and clerk foundation dependencies"`

### Task 2: Create Prisma schema for v1 core entities

**Files:**
- Create: `prisma/schema.prisma`

**Step 1: Write the failing test**
Create parser-level test to assert required models and enums exist:
- `tests/prisma-schema-shape.test.mjs`

**Step 2: Run test to verify it fails**
Run: `node --test tests/prisma-schema-shape.test.mjs`
Expected: FAIL because `prisma/schema.prisma` is missing or incomplete.

**Step 3: Write minimal implementation**
Create schema with:
- Enums: `ProjectRole`, `TranslationStatus`, `AiJobStatus`, `BillingMode`, `AutomationTriggerType`
- Models: `Organization`, `User`, `Membership`, `Project`, `GithubInstallation`, `Repository`, `LocaleFile`, `TranslationKey`, `Translation`, `AiJob`, `BillingLedger`, `ProviderConfig`, `ByokSecret`, `PullRequest`, `AuditEvent`, `AutomationRule`
- Explicit relations with `onDelete`
- Indexes on all FK columns
- Composite indexes for common filters (e.g. translation status by project/language)
- `@@map` with lowercase snake_case table names

**Step 4: Run test to verify it passes**
Run: `node --test tests/prisma-schema-shape.test.mjs`
Expected: PASS.

**Step 5: Commit**
`git commit -m "feat: add prisma v1 schema with indexed relations"`

### Task 3: Add env scaffolding with mock placeholders

**Files:**
- Create: `.env.example`
- Create: `src/lib/env.mjs`
- Test: `tests/env.test.mjs`

**Step 1: Write the failing test**
`tests/env.test.mjs` validates required keys are read and that missing keys return explicit errors.

**Step 2: Run test to verify it fails**
Run: `node --test tests/env.test.mjs`
Expected: FAIL because module missing.

**Step 3: Write minimal implementation**
- `.env.example` with mock values:
  - `DATABASE_URL`, `DIRECT_URL`
  - `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
  - `CLERK_SIGN_IN_URL`, `CLERK_SIGN_UP_URL`
  - `CLERK_AFTER_SIGN_IN_URL`, `CLERK_AFTER_SIGN_UP_URL`
- `src/lib/env.mjs` with helper functions to read and validate env values.

**Step 4: Run tests**
Run: `node --test tests/env.test.mjs`
Expected: PASS.

**Step 5: Commit**
`git commit -m "feat: add env scaffolding with validation helpers"`

### Task 4: Add Clerk baseline and auth adapter

**Files:**
- Create: `src/middleware.ts`
- Modify: `src/app/layout.tsx`
- Create: `src/lib/auth/auth-adapter.mjs`
- Test: `tests/auth-adapter.test.mjs`

**Step 1: Write the failing test**
`tests/auth-adapter.test.mjs` should verify role mapping and guard behavior:
- maps Clerk org role to app role
- rejects unsupported role

**Step 2: Run test to verify it fails**
Run: `node --test tests/auth-adapter.test.mjs`
Expected: FAIL because module missing.

**Step 3: Write minimal implementation**
- `auth-adapter.mjs`:
  - `mapClerkRoleToProjectRole`
  - `assertSupportedClerkRole`
- `src/middleware.ts` using Clerk middleware for protected app routes.
- Wrap app in `ClerkProvider` in layout.

**Step 4: Run tests**
Run: `pnpm run test`
Expected: PASS.

**Step 5: Commit**
`git commit -m "feat: add clerk middleware and auth adapter baseline"`

### Task 5: Add baseline docs and runbook

**Files:**
- Create: `docs/setup/phase-1-foundation.md`

**Step 1: Write failing check**
Run: `test -f docs/setup/phase-1-foundation.md`
Expected: FAIL.

**Step 2: Write minimal implementation**
Document:
- Required accounts (Clerk, Supabase/Neon)
- Env setup using `.env.example`
- Local startup commands
- Prisma command sequence

**Step 3: Verify**
Run: `test -f docs/setup/phase-1-foundation.md`
Expected: PASS.

**Step 4: Commit**
`git commit -m "docs: add phase 1 foundation setup runbook"`

### Task 6: Final validation

**Files:**
- Verify only

**Step 1: Run all tests**
Run: `pnpm run test`
Expected: PASS.

**Step 2: Optional schema validation**
Run: `pnpm run prisma:validate`
Expected: PASS once dependencies are installed.

**Step 3: Review git status**
Run: `git status --short`
Expected: clean (after commits).
