# GitHub Integration Vertical Slice Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver an end-to-end GitHub integration slice: install + webhook ingest + locale JSON import + PR export baseline for one project.

**Architecture:** Keep a single Next.js app with internal API routes for GitHub callbacks and sync actions. Route handlers delegate to focused service modules: webhook verification/routing, GitHub API client, locale parser/normalizer, and persistence layer. Use idempotent webhook processing and narrow MVP scope (JSON only, one path pattern) to reduce integration risk.

**Tech Stack:** Next.js 16, TypeScript, Prisma/Postgres, Vitest, Testcontainers, Clerk, GitHub App REST APIs, `shadcn/ui` for UI layer.

## Execution Status (2026-02-12)

- Completed: Tasks 1-7 from this document.
- Completed: GitHub App install callback link flow (`githubInstallationId` persisted in `project_github_settings`).
- Completed: GitHub installation repositories API (`GET /api/internal/github/repositories?projectId=<id>`), including unit tests.
- Completed: project settings UI flow (`/app`) with install URL generation, repositories loading, current settings prefill, and save.
- Completed: repository selection enforcement in settings upsert endpoint (must belong to linked installation).
- Note: npm registry was unavailable in this environment (`ENOTFOUND registry.npmjs.org`), so UI uses local `shadcn-compatible` primitives. Migrate to official `shadcn` package stack when network is available.
- Next: replace local UI primitives with generated official `shadcn/ui` components once dependency install is possible.

---

### Task 1: Add GitHub integration env and config primitives

**Files:**
- Modify: `/Users/olejqua/projects/ai-localiser/.env.example`
- Create: `/Users/olejqua/projects/ai-localiser/src/lib/github/config.ts`
- Test: `/Users/olejqua/projects/ai-localiser/tests/vitest/unit/github/config.test.ts`

**Step 1: Write the failing test**
Create `config.test.ts` asserting required env parsing for:
- `GITHUB_APP_ID`
- `GITHUB_WEBHOOK_SECRET`
- `GITHUB_APP_PRIVATE_KEY`

**Step 2: Run test to verify it fails**
Run: `pnpm run test:unit`
Expected: FAIL with missing module `src/lib/github/config.ts`.

**Step 3: Write minimal implementation**
Implement `getGithubConfig()` that throws clear errors for missing vars and normalizes multiline private key format.

**Step 4: Run test to verify it passes**
Run: `pnpm run test:unit`
Expected: PASS for config suite.

**Step 5: Commit**
```bash
git add /Users/olejqua/projects/ai-localiser/.env.example /Users/olejqua/projects/ai-localiser/src/lib/github/config.ts /Users/olejqua/projects/ai-localiser/tests/vitest/unit/github/config.test.ts
git commit -m "feat: add github app config parsing"
```

### Task 2: Add Prisma schema for webhook idempotency and project GitHub settings

**Files:**
- Modify: `/Users/olejqua/projects/ai-localiser/prisma/schema.prisma`
- Test: `/Users/olejqua/projects/ai-localiser/tests/prisma-schema-shape.test.mjs`

**Step 1: Write the failing test**
Add assertions requiring new models:
- `GithubDeliveryEvent`
- `ProjectGithubSetting`
And indexes:
- unique delivery id
- index on `projectId`

**Step 2: Run test to verify it fails**
Run: `pnpm run test`
Expected: FAIL in schema shape test.

**Step 3: Write minimal implementation**
Add the models with explicit relations and FK indexes, including:
- `deliveryId`, `eventType`, `processedAt`
- `repoId`, `repoOwner`, `repoName`, `defaultBranch`, `localePathPattern`

**Step 4: Run test to verify it passes**
Run: `pnpm run test`
Expected: PASS for schema checks.

**Step 5: Commit**
```bash
git add /Users/olejqua/projects/ai-localiser/prisma/schema.prisma /Users/olejqua/projects/ai-localiser/tests/prisma-schema-shape.test.mjs
git commit -m "feat: add github delivery and project settings schema"
```

### Task 3: Implement locale JSON parser/normalizer (JSON-only MVP)

**Files:**
- Create: `/Users/olejqua/projects/ai-localiser/src/lib/localization/json-flatten.ts`
- Test: `/Users/olejqua/projects/ai-localiser/tests/vitest/unit/localization/json-flatten.test.ts`

**Step 1: Write the failing test**
Add tests for:
- nested object flattening into dot keys
- deterministic ordering
- invalid JSON handling with clear error

**Step 2: Run test to verify it fails**
Run: `pnpm run test:unit`
Expected: FAIL because parser module does not exist.

**Step 3: Write minimal implementation**
Implement pure function:
- `flattenLocaleJson(content: string, namespace: string)`
Return array: `{ namespace, key, sourceText, checksum }`.

**Step 4: Run test to verify it passes**
Run: `pnpm run test:unit`
Expected: PASS for parser tests.

**Step 5: Commit**
```bash
git add /Users/olejqua/projects/ai-localiser/src/lib/localization/json-flatten.ts /Users/olejqua/projects/ai-localiser/tests/vitest/unit/localization/json-flatten.test.ts
git commit -m "feat: add json locale flatten parser"
```

### Task 4: Implement GitHub webhook verification and event router

**Files:**
- Create: `/Users/olejqua/projects/ai-localiser/src/lib/github/webhook.ts`
- Create: `/Users/olejqua/projects/ai-localiser/src/app/api/internal/github/webhook/route.ts`
- Test: `/Users/olejqua/projects/ai-localiser/tests/vitest/unit/github/webhook.test.ts`

**Step 1: Write the failing test**
Cover:
- invalid signature => 401
- duplicate delivery id => 200 with `duplicate: true`
- supported push event => routed to handler

**Step 2: Run test to verify it fails**
Run: `pnpm run test:unit`
Expected: FAIL because webhook module/route not implemented.

**Step 3: Write minimal implementation**
- Validate signature header.
- Extract `x-github-delivery`, `x-github-event`.
- Check and persist idempotency record.
- Delegate push event to import service stub.

**Step 4: Run test to verify it passes**
Run: `pnpm run test:unit`
Expected: PASS for webhook route tests.

**Step 5: Commit**
```bash
git add /Users/olejqua/projects/ai-localiser/src/lib/github/webhook.ts /Users/olejqua/projects/ai-localiser/src/app/api/internal/github/webhook/route.ts /Users/olejqua/projects/ai-localiser/tests/vitest/unit/github/webhook.test.ts
git commit -m "feat: add github webhook verification and idempotency"
```

### Task 5: Implement push ingest -> locale import persistence

**Files:**
- Create: `/Users/olejqua/projects/ai-localiser/src/lib/github/client.ts`
- Create: `/Users/olejqua/projects/ai-localiser/src/lib/github/import-locale-files.ts`
- Test: `/Users/olejqua/projects/ai-localiser/tests/vitest/unit/github/import-locale-files.test.ts`
- Test: `/Users/olejqua/projects/ai-localiser/tests/vitest/integration/postgres-container.test.ts`

**Step 1: Write the failing test**
Unit tests for:
- changed-files filtering by `localePathPattern`
- importing JSON file to `translation_keys`
Integration test for:
- webhook push fixture -> DB upserts.

**Step 2: Run tests to verify failure**
Run: `pnpm run test:unit && pnpm run test:integration`
Expected: FAIL with missing import service/client behavior.

**Step 3: Write minimal implementation**
- Add GitHub compare/content fetch wrappers.
- Parse only `.json` locale files.
- Upsert keys by `[projectId, namespace, key]`.

**Step 4: Run tests to verify pass**
Run: `pnpm run test:unit`
Run: `RUN_CONTAINER_TESTS=1 pnpm run test:integration`
Expected: PASS.

**Step 5: Commit**
```bash
git add /Users/olejqua/projects/ai-localiser/src/lib/github/client.ts /Users/olejqua/projects/ai-localiser/src/lib/github/import-locale-files.ts /Users/olejqua/projects/ai-localiser/tests/vitest/unit/github/import-locale-files.test.ts /Users/olejqua/projects/ai-localiser/tests/vitest/integration/postgres-container.test.ts
git commit -m "feat: import locale keys from github push events"
```

### Task 6: Add PR export baseline (manual trigger endpoint)

**Files:**
- Create: `/Users/olejqua/projects/ai-localiser/src/lib/github/export-pr.ts`
- Create: `/Users/olejqua/projects/ai-localiser/src/app/api/internal/github/sync/route.ts`
- Test: `/Users/olejqua/projects/ai-localiser/tests/vitest/unit/github/export-pr.test.ts`

**Step 1: Write the failing test**
Cover:
- creates branch name format
- creates commit with generated locale JSON content
- opens PR and returns `prNumber/url`

**Step 2: Run test to verify it fails**
Run: `pnpm run test:unit`
Expected: FAIL due to missing export module.

**Step 3: Write minimal implementation**
- Read approved translations from DB.
- Build file payloads.
- Use GitHub API wrappers for branch/commit/PR.
- Persist `pull_requests` row.

**Step 4: Run test to verify it passes**
Run: `pnpm run test:unit`
Expected: PASS.

**Step 5: Commit**
```bash
git add /Users/olejqua/projects/ai-localiser/src/lib/github/export-pr.ts /Users/olejqua/projects/ai-localiser/src/app/api/internal/github/sync/route.ts /Users/olejqua/projects/ai-localiser/tests/vitest/unit/github/export-pr.test.ts
git commit -m "feat: add github pr export baseline"
```

### Task 7: Update docs, runbook, and completion validation

**Files:**
- Modify: `/Users/olejqua/projects/ai-localiser/docs/setup/phase-1-foundation.md`
- Modify: `/Users/olejqua/projects/ai-localiser/docs/setup/docker-local.md`
- Modify: `/Users/olejqua/projects/ai-localiser/docs/plans/2026-02-12-phase-1-foundation-implementation.md`

**Step 1: Add doc updates**
Document:
- required GitHub App env values
- webhook endpoint setup
- local test commands for `RUN_CONTAINER_TESTS=1`

**Step 2: Verify all checks**
Run:
- `pnpm run test`
- `pnpm run test:unit`
- `pnpm run test:integration`
- `pnpm run build`
- `DIRECT_URL=<value> DATABASE_URL=<value> pnpm run prisma:validate`
Expected: PASS, no failing checks.

**Step 3: Final commit**
```bash
git add /Users/olejqua/projects/ai-localiser/docs/setup/phase-1-foundation.md /Users/olejqua/projects/ai-localiser/docs/setup/docker-local.md /Users/olejqua/projects/ai-localiser/docs/plans/2026-02-12-phase-1-foundation-implementation.md
git commit -m "docs: update runbooks and phase plan for github vertical slice"
```

---

## Execution Notes

- Apply `@test-driven-development` for each code task (tests first, verify fail, minimal code, verify pass).
- Apply `@systematic-debugging` for any red test/build failure before implementing fixes.
- Use `@prisma-expert` + `@supabase-postgres-best-practices` when changing Prisma schema/indexes.
- Use `@clerk` for auth/webhook integration patterns if route guard/auth side effects appear.
