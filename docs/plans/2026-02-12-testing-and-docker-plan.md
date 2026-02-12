# Testing and Docker Strategy (MVP v1)

Date: 2026-02-12

## 1. Target Testing Stack

Chosen stack:
- Unit/Integration runner: Vitest
- E2E runner: Playwright
- Real dependency integration: Testcontainers (Postgres, Redis)

## 2. Testing Pyramid for This Product

1. Unit tests (fast, high volume)
- Domain rules and pure functions.
- AI provider adapter contracts (without network).
- Auth adapter role mapping and access guards.

2. Integration tests (medium)
- Prisma repositories against real Postgres container.
- Queue/job orchestration against real Redis container.
- GitHub webhook handlers with deterministic fixtures.

3. E2E tests (small, critical paths)
- Onboarding + repo setup.
- Import -> AI draft -> human review -> PR flow.

## 3. Rollout Plan

Phase A (now):
- Keep existing `node --test` suite green.
- Add Docker baseline for app + Postgres + Redis.

Phase B:
- Add Vitest config and migrate unit tests from `node:test`.
- Keep old tests until parity is reached.

Phase C:
- Add integration tests using Testcontainers.
- Start with schema/repository tests and job worker flow.

Phase D:
- Add Playwright smoke suite for auth + protected routes.
- Expand to full localization workflow.

## 4. CI Gates (target)

- PR required checks:
  - Unit tests (Vitest)
  - Integration tests (Testcontainers)
  - Lint + typecheck
- Nightly:
  - Full Playwright E2E

## 5. Docker Baseline

`docker-compose.yml` provides:
- `app` on 3000
- `postgres` on 54322 (host)
- `redis` on 6379 (host)

This is intended for predictable local development and future CI reuse.
