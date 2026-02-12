# AI Localization SaaS - Product and Technical Design (MVP v1)

Date: 2026-02-12
Owner: Olejqua
Status: Validated for implementation

## 1. Product Intent

Build a modern AI-first localization SaaS for React/Next.js teams that replaces slow and clunky localization workflows.

Primary pain points to solve:
- Slow translation iteration cycles.
- Poor translation UI/UX in current tools.
- Weak developer experience around GitHub-based localization files.
- Lack of transparent choice between managed AI billing and bring-your-own-key (BYOK).

## 2. Target Customer and Scope

### ICP (initial)
- Indie and SaaS teams (1-20 people) building with React/Next.js.

### MVP v1 scope (confirmed)
- GitHub integration (import locale files, sync changes, export via PR).
- AI translation with selectable providers/models.
- Human-in-the-loop translation editing and review in UI.
- Team roles and review states.
- Billing for managed AI usage.
- BYOK mode for customer-provided provider keys.

### Explicitly deferred to MVP v2
- Auto-trigger translation from feature branches.
- CI/CD endpoint-triggered translation runs.
- Auto-approve translation policies.

MVP v1 must still include data model and interface seams for these v2 capabilities.

## 3. Product Approach Decision

Chosen approach: Vertical-first.

Reasoning:
- Fastest path to value and revenue.
- Clear differentiation around a single high-value flow.
- Lower architecture risk than platform-first.

Golden path for v1:
1. Connect GitHub repo.
2. Detect/import locale files.
3. Run AI batch translation.
4. Human review/edit translations.
5. Open PR with generated locale changes.

## 4. UX and Role Model

### Roles
- Owner: billing, provider settings, org/project setup, member management.
- Translator: run AI translation, edit strings.
- Reviewer: approve/reject translation drafts and prepare PR output.

### Core UI surfaces
Design system note:
- All MVP v1 UI surfaces are implemented with `shadcn/ui`.

1. Project Setup Wizard
- GitHub install/repo selection.
- Locale path config.
- Base language + target languages.

2. Translations Editor
- Table/grid of keys.
- Filters: untranslated, AI draft, review-needed, approved.
- Side-by-side source/target editing.
- Inline regenerate with model/provider controls.

3. Review Queue
- Prioritized list of low-confidence or changed translations.

4. PR Center
- Diff preview, branch metadata, open PR, sync PR status.

5. Billing and Keys
- Usage ledger.
- Managed billing vs BYOK.

## 5. Technical Architecture

## 5.1 Stack (MVP v1)
- Frontend/API: Next.js (App Router), TypeScript.
- UI system: `shadcn/ui` (Radix primitives + Tailwind CSS).
- Auth: Clerk (selected for v1 velocity).
- Database: PostgreSQL + Prisma.
- Queue/Jobs: Redis-based queue for translation/import jobs.
- Object storage: S3-compatible for file snapshots/artifacts (optional but recommended).
- Observability: Sentry + PostHog.

## 5.2 Auth decision

Selected: Clerk for v1.

Why:
- Fast implementation of GitHub OAuth and org/member primitives.
- Reduces initial auth engineering overhead.

Future-proofing:
- Introduce internal `AuthAdapter` abstraction (user/org/role interface) to reduce switching risk to Better Auth later.

## 5.3 Core services/modules
- Auth and Organization Service.
- GitHub Integration Service (App + webhooks + PR write-back).
- Localization Domain Service.
- AI Gateway Service (provider abstraction).
- Billing/Metering Service.
- Review Workflow Service.

## 5.4 Data model (initial entities)
- organizations
- users
- memberships
- projects
- github_installations
- repositories
- locale_files
- translation_keys
- translations
- ai_jobs
- billing_ledger
- provider_configs
- byok_secrets
- pull_requests
- audit_events
- automation_rules (v2 seam only)

Status fields (minimum):
- translations.status: new | ai_draft | reviewed | approved
- ai_jobs.status: queued | running | failed | completed

## 5.5 Data flow

Import flow:
1. GitHub webhook/poll event.
2. Fetch configured locale files.
3. Parse and normalize key graph.
4. Upsert `translation_keys` + source values.

Translate flow:
1. User starts job from editor/run config.
2. Queue worker batches untranslated keys.
3. AI Gateway executes provider/model calls.
4. Store drafts and confidence/meta in `translations`.
5. Meter usage/cost in `billing_ledger`.

Review flow:
1. Translator/reviewer edits drafts.
2. Reviewer marks approved.

Export flow:
1. Generate updated locale files.
2. Commit to service branch.
3. Open GitHub PR and track status.

## 6. AI Provider and Billing Strategy

### Provider strategy
- Unified provider adapter with per-provider capability flags.
- First managed provider: OpenAI.
- Extendable adapters for Anthropic, Google, Azure OpenAI.

### Billing modes
1. Managed mode
- Platform key is used.
- Customer is billed for usage + margin.

2. BYOK mode
- Customer key is used.
- No model-usage charge from platform, only SaaS subscription (or reduced fee).

### Security
- Encrypt BYOK at rest.
- Never expose raw keys to client.
- Strict audit trail on key create/update/delete events.

## 7. Error Handling and Reliability

- Idempotent webhook processing.
- Retry policy with exponential backoff for AI/GitHub transient errors.
- Dead-letter queue for failed jobs.
- Per-job cancellation.
- Partial batch failures should preserve successful translations.
- Rate-limit protection per org and provider.

## 8. Testing Strategy

- Unit tests:
  - parser/normalizer
  - translation status transitions
  - AI provider adapter contracts
  - billing metering calculations

- Integration tests:
  - GitHub webhook ingest -> DB update
  - AI job execution -> translation persistence
  - PR generation pipeline

- E2E tests:
  - onboarding -> import -> translate -> review -> PR open

- Non-functional:
  - queue throughput under batch load
  - retry behavior under provider timeouts

TDD rule for implementation: add failing tests first for all behavior changes.

## 9. Foundation v1 Implementation Plan (4-6 weeks)

Phase 1 (Week 1)
- Monorepo/app scaffold, Clerk, Prisma, CI, staging baseline.

Phase 2 (Week 1-2)
- GitHub App integration + locale import + branch commit/PR draft.

Phase 3 (Week 2-3)
- Localization core + AI Gateway (OpenAI first) + job queue.

Phase 4 (Week 3-4)
- Editor UI + review workflow + audit events.

Phase 5 (Week 4-5)
- Billing ledger + Stripe + BYOK management.

Phase 6 (Week 5-6)
- Hardening, observability, private beta onboarding.

## 10. External Accounts Required

Required for launch:
- GitHub App registration.
- Clerk project.
- Stripe account/products.
- OpenAI account/key.
- Sentry project.
- PostHog project.
- Managed Postgres provider (Neon/Supabase/etc).
- Redis provider (Upstash/etc).
- Deployment target (Vercel/Render/Fly).

## 11. MVP v2 Prepared Interfaces

Predefine but do not fully implement:
- `automation_rules` schema with trigger types:
  - branch_push
  - ci_call
- Signed endpoint contract for CI trigger.
- `auto_approve` policy fields and guard rails.
- Feature flag gates for all automation entry points.

## 12. Success Criteria for v1

- Team can onboard and connect GitHub repo in under 10 minutes.
- First translation PR can be produced in one guided flow.
- Human reviewers can fully approve edits before PR.
- Usage and billing are transparent and auditable.
- BYOK workflow is secure and operational.
