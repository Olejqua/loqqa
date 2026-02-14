# AGENTS.md

This document is the persistent execution guide for contributors and AI agents working in this repository.

It must be updated after each phase milestone.

## 1. Product Snapshot

Product: AI-first localization SaaS for React/Next.js teams.

MVP v1 scope:
- GitHub integration (import locale files, sync changes, export via PR)
- AI translation with multi-provider support
- Human-in-the-loop editing/review
- Team roles and review states
- Billing for managed usage + BYOK mode

Deferred to MVP v2:
- Auto-trigger translation from feature branches
- CI/CD endpoint-triggered translation runs with auto-approve policies

Primary references:
- `docs/plans/2026-02-12-ai-localization-saas-design.md`
- `docs/plans/2026-02-12-phase-1-foundation-implementation.md`
- `docs/plans/2026-02-12-github-integration-vertical-slice-implementation.md`
- `docs/plans/2026-02-12-phase-3-ai-provider-stack.md`

## 2. Current Phase Status

- Phase 1 (Foundation): Completed
- Phase 2 (GitHub vertical slice): Completed
- Phase 3 (AI pipeline): In progress
  - Completed:
    - `POST /api/internal/ai/jobs`
    - `POST /api/internal/ai/jobs/run`
    - `executeAiJob` service with status transitions and billing write
    - Unit + integration coverage for create/run/execute path
    - Managed/BYOK API key resolver wired into AI execution path
    - Provider runtime hardening (error taxonomy + fenced JSON normalization)
    - Minimal UI trigger flow from `/app` (`create job -> run job`)
  - Next:
    - Phase 3 core scope is functionally complete; remaining items are polish and production hardening.
- Phase 4 (Editor + review): In progress
  - Completed:
    - `GET /api/internal/translations/review` for listing `ai_draft` items by project/locale
    - `POST /api/internal/translations/review/approve` to mark translation as `approved`
    - `PATCH /api/internal/translations/review` to edit draft translation text
    - `POST /api/internal/translations/review/reject` to move draft to `reviewed`
    - `POST /api/internal/translations/review/batch` for batch approve/reject actions
    - `/app` translation review panel with load + approve flow
    - Reviewer attribution wiring in approve/reject (`reviewedByMembershipId`)
    - Auth-driven reviewer attribution from Clerk membership context
    - Batch review UX (`Select All`, `Batch Approve`, `Batch Reject`)
    - E2E smoke for translation review flow
  - Next:
    - Diff/history context for reviewer decisions is implemented (audit-backed history view).
    - Next: strengthen audit actor attribution for review events.
- Phase 5 (Billing productization + BYOK management): In progress
  - Completed:
    - `GET/POST/DELETE /api/internal/ai/provider-keys` for BYOK key state and key lifecycle
    - `PATCH /api/internal/ai/billing-mode` for project billing mode update
    - `/app` AI Billing panel for loading settings, switching mode, and managing provider keys
    - Unit + E2E coverage for billing-mode and provider-keys flow
    - Owner-only guard for billing/BYOK endpoints based on Clerk membership role
    - Audit events for BYOK upsert/delete and billing mode transition
    - Billing ledger events for BYOK upsert/delete and billing mode transitions
    - UI permission handling for forbidden billing/BYOK actions (read-only lock + explicit status)
    - E2E coverage for non-owner forbidden path in AI billing panel
    - Unit coverage for owner authorization resolver (`resolveProjectOwnerAccess`)
    - Integration coverage scaffold for owner authorization against real Postgres role data
    - Stripe metering contract (`billing_ledger` -> meter event mapping + internal sync route)
    - `POST /api/internal/billing/stripe/sync` with sync-status persistence to ledger metadata
    - Unit coverage for Stripe mapping and billing sync route
    - Retry policy for Stripe sync failures (attempt cap + exponential backoff)
    - `POST /api/internal/billing/stripe/sync/batch` for background retry processing
    - Unit coverage for retry policy and batch sync route
    - `POST /api/internal/billing/stripe/sync/cron` protected scheduler trigger for periodic batch execution
    - Unit coverage for cron trigger auth/contract
  - Next:
    - Add deployment-level scheduler config (Vercel/cron) and runbook
    - Execute container-backed integration suite in CI with `RUN_CONTAINER_TESTS=1`
- Phase 6 (Hardening + observability + beta readiness): Not started

## 3. Stack and Architecture

Core stack:
- Next.js 16 (App Router)
- TypeScript (strict)
- Prisma + PostgreSQL
- Clerk auth
- shadcn/ui + Tailwind v4
- Vitest + Playwright + Testcontainers

Main architecture:
- Route handlers in `src/app/api/internal/**`
- Domain/services in `src/lib/**`
- Prisma as persistence boundary
- Route handlers should be thin: parse/validate -> delegate -> map errors

## 4. Working Conventions

### 4.1 Test-First Rule

For behavior changes:
1. Write failing test.
2. Verify fail.
3. Implement minimal fix.
4. Verify pass.
5. Refactor if needed.

### 4.2 Debugging Rule

No blind fixes. Always:
- Reproduce reliably
- Identify root cause
- Fix source, not symptom
- Re-run full relevant checks

### 4.3 Type/Lint Gate

No merge-ready state unless all pass:
- `pnpm run lint`
- `pnpm run typecheck`
- `pnpm run test:unit`
- `pnpm run build`

When integration behavior changes, also run:
- `RUN_CONTAINER_TESTS=1 pnpm run test:integration`

### 4.4 Package Install Protocol

Per user preference:
- If package installation is needed, the agent must provide exact `pnpm` command for user to run.
- Do not assume package install happened until confirmed in `package.json`/lockfile.

## 5. Key Domain Rules

### 5.1 GitHub Integration

- Webhooks must be idempotent (`github_delivery_events`).
- Project GitHub settings must be tied to linked installation.
- Repository selection must be validated against installation repositories.

### 5.2 AI Jobs

- Status transitions: `queued -> running -> completed/failed`.
- Token usage must be persisted to `ai_jobs`.
- Billing usage event must be persisted to `billing_ledger`.
- Translation writes from AI execution must be `ai_draft`.

### 5.3 Security and Keys

- No provider key exposure in client code.
- Managed keys resolved server-side from env.
- BYOK keys resolved server-side from encrypted storage (`byok_secrets`) when wired.

## 6. Repo Structure Map

- `src/app/api/internal/*` - internal HTTP handlers
- `src/lib/github/*` - GitHub integration services
- `src/lib/ai/*` - AI provider/job services
- `src/lib/clerk/*` - Clerk webhook/event sync
- `src/lib/db/*` - Prisma client
- `src/components/*` - UI components
- `tests/vitest/unit/*` - unit tests
- `tests/vitest/integration/*` - integration tests
- `tests/e2e/*` - Playwright tests
- `docs/plans/*` - execution and architecture plans

## 7. Definitions of Done

### 7.1 Feature Slice DoD

A slice is done only when:
- Tests added/updated
- Route/service contracts typed
- Error mapping explicit
- Lint/typecheck/unit/build pass
- Integration/e2e updated when impacted
- Plan status updated if milestone changed

### 7.2 Phase Completion DoD

A phase is done only when:
- All phase tasks implemented and validated
- `docs/plans/*` statuses updated
- Remaining risks and next phase entry criteria documented

## 8. Update Checklist (After Each Phase)

When a phase is completed, update this file:
1. Update `Current Phase Status` section.
2. Add completed capabilities and new “next” items.
3. Update domain rules if contracts changed.
4. Update command checklist if CI/QA gates changed.
5. Add new references to relevant plan docs.

Keep this section current; stale phase status is treated as a documentation bug.

## 9. Phase 3 Immediate Next Tasks

1. Implement managed/BYOK key resolution service for provider runtime.
2. Wire provider adapter to actual runtime invocation with stable parsing/error mapping.
3. Add tests for BYOK fallback and missing-key failures.
4. Add minimal internal trigger path from UI/workflow for AI job run.

Status:
- Items 1-4 are completed.
- BYOK encryption/decryption is completed (`enc:v1` format + runtime decryption + invalid-key handling).
- Provider/model/source/target selection in UI trigger is completed.
- Execution audit trail events are completed (`ai_job.started/completed/failed`).
- Review filters/search and pagination are completed in API + UI.
- Current focus is Phase 5 billing/BYOK productization hardening (audit + permissions).

## 10. Practical Commands

Core:
- `pnpm run lint`
- `pnpm run typecheck`
- `pnpm run test:unit`
- `pnpm run build`

Integration:
- `RUN_CONTAINER_TESTS=1 pnpm run test:integration`

E2E:
- `pnpm run test:e2e`
- Focused: `pnpm exec playwright test tests/e2e/github-settings-flow.spec.ts`

Prisma:
- `pnpm run prisma:validate`
- `pnpm run prisma:generate`
- `pnpm run prisma:migrate:dev`

## 11. Locked Product Decisions

- Auth provider for MVP: Clerk
- UI system for MVP: shadcn/ui on Tailwind v4
- Primary VCS integration: GitHub App + webhooks
- AI providers strategy: multi-provider abstraction + managed billing + BYOK fallback
- MVP2 boundary:
  - Dev-branch auto-trigger translation flow
  - CI/CD initiated translation runs with auto-approve policies

These are considered baseline constraints unless explicitly changed in plans.

## 12. Environment Baseline

Required groups of env vars (values may stay mocked in local setup):
- App/runtime: `NODE_ENV`, `NEXT_PUBLIC_APP_URL`
- Database: `DATABASE_URL`, `DIRECT_URL`
- Clerk: publishable key, secret key, webhook signing secret
- GitHub App: app id, private key, webhook secret
- AI managed keys: provider key envs for enabled managed providers

Rules:
- Keep secrets server-side only.
- Do not expose provider secrets via `NEXT_PUBLIC_*`.
- Update `.env.example` whenever a new required variable is introduced.

## 13. Change Management

For every phase task:
1. Update relevant plan file in `docs/plans/*`.
2. Update this `AGENTS.md` status/constraints if behavior or sequence changed.
3. Confirm CI gates (lint/type/test/build) still reflect real requirements.

If docs and implementation diverge, treat it as blocking tech debt and fix in the same branch.
