# Local Dogfooding Test Flight Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Запустить локально рабочий end-to-end путь на реальном тестовом GitHub-репозитории (DB в Docker, app локально), чтобы рано найти продуктовые и интеграционные баги.

**Architecture:** Идем от минимального “операционного” vertical slice: инфраструктура -> подключение GitHub -> AI запуск -> review -> PR/export. Код меняем только при обнаружении блокера, через TDD-цикл и быстрые инкременты.

**Tech Stack:** Next.js 16, Prisma/Postgres, Clerk, GitHub App/Webhooks, AI providers, Docker Compose, Playwright/Vitest.

---

## 1) Текущий обзор готовности (на 2026-02-14)

- Phase 1: готово.
- Phase 2: готово (GitHub vertical slice).
- Phase 3: функционально готово (AI jobs + provider key resolution + runtime hardening).
- Phase 4: основной workflow готов (review/edit/approve/reject/batch/history).
- Phase 5: продвинут до billing/BYOK/Stripe sync + retry + cron endpoint.
- Phase 6: не начинали.

Оценка общего прогресса MVP v1: **~85%** по backend-потоку, **~70%** по production-hardening и эксплуатационному качеству.

Ключевой риск сейчас: мы много покрыли тестами, но **еще не прогнали живой локальный сценарий с реальным GitHub repo + реальными переводами**.

---

## 2) Приоритетный фокус

Сначала делаем **Local Dogfooding Flight (P0)**, потом возвращаемся к остальным задачам roadmap.

P0 цели:
1. Поднять локально runtime (DB в Docker, app напрямую).
2. Подключить тестовый GitHub repo к приложению.
3. Импортировать locale-файлы.
4. Запустить AI перевод.
5. Проверить review/approve.
6. Выполнить экспорт в PR (или эквивалентный commit/export шаг, если PR на текущем этапе не полный).
7. Зафиксировать баги и быстро закрыть критические.

---

### Task 1: Freeze Baseline Before Dogfooding

**Files:**
- Verify only: `AGENTS.md`, `docs/plans/2026-02-14-local-dogfooding-test-flight.md`

**Step 1: Зафиксировать рабочее дерево**

Run: `git status --short`  
Expected: нет неожиданных файлов/артефактов.

**Step 2: Базовая проверка качества**

Run:
- `pnpm run test:unit`
- `pnpm run build`

Expected: PASS.

**Step 3: Commit**

```bash
git add -A
git commit -m "chore: snapshot baseline before local dogfooding"
```

---

### Task 2: Local Runtime Boot (DB in Docker, App Direct)

**Files:**
- Verify/Modify if needed: `.env`, `.env.example`, `docker-compose.yml`

**Step 1: Поднять инфраструктуру**

Run: `docker compose up -d postgres redis`  
Expected: контейнеры healthy.

**Step 2: Применить schema к локальной БД**

Run: `pnpm exec prisma db push --skip-generate`  
Expected: schema synced without errors.

**Step 3: Старт приложения напрямую**

Run: `pnpm run dev`  
Expected: app доступно на `http://localhost:3000`.

**Step 4: Commit**

Если пришлось править env/docs:
```bash
git add .env.example docker-compose.yml
git commit -m "chore: align local runtime configuration for dogfooding"
```

---

### Task 3: Prepare Real Test Repository (One-Time)

**Files:**
- Create doc: `docs/setup/local-dogfooding-repo-checklist.md`

**Step 1: Создать тестовый GitHub repo**

Manual expected structure:
```text
messages/en/common.json
messages/fr/common.json
```

Example `messages/en/common.json`:
```json
{
  "welcome": "Welcome to Loqqa",
  "cta.start": "Start translation"
}
```

**Step 2: Установить GitHub App в этот repo**

Expected: repo виден в `/api/internal/github/repositories`.

**Step 3: Commit**

```bash
git add docs/setup/local-dogfooding-repo-checklist.md
git commit -m "docs: add local dogfooding test repository checklist"
```

---

### Task 4: Run Real User Flow End-to-End (Manual Acceptance)

**Files:**
- Capture results: `docs/reports/2026-02-14-local-dogfooding-report.md`

**Step 1: GitHub settings flow в UI**

Path: `/app` -> GitHub Integration Setup  
Actions:
1. Generate install URL
2. Load repositories
3. Save repo + locale pattern

Expected: settings сохранены без ошибок.

**Step 2: Sync/import locale data**

Action: выполнить sync/import шаг доступным способом (UI/API).  
Expected: translation keys появились в DB.

**Step 3: AI translate run**

Action: запустить `Run AI Translation` для реального `target locale`.  
Expected: job `completed`, `ai_draft` записи появились.

**Step 4: Human review**

Action: открыть review panel, отредактировать минимум 1 ключ, approve/reject несколько ключей.  
Expected: статусы и history/audit обновились.

**Step 5: Export/PR**

Action: запустить export flow в GitHub.  
Expected: изменения оказываются в ветке/PR тестового repo.

**Step 6: Commit**

```bash
git add docs/reports/2026-02-14-local-dogfooding-report.md
git commit -m "docs: add local dogfooding execution report"
```

---

### Task 5: Bug Triage and Fast Fix Loop (Only If Failures Found)

**Files:**
- Modify: только затронутые bug-файлы
- Test: соответствующие `tests/vitest/**` и/или `tests/e2e/**`
- Update: `docs/reports/2026-02-14-local-dogfooding-report.md`

**Step 1: Для каждого бага — воспроизведение и root cause**

Run relevant command first (example):
- `pnpm run test:unit -- <target-test>`
- `pnpm run test:e2e -- <target-spec>`

Expected: failing test reproduces bug.

**Step 2: Minimal fix via TDD**

1. Write failing test
2. Verify red
3. Minimal code fix
4. Verify green

**Step 3: Regression checks**

Run:
- `pnpm run test:unit`
- `pnpm run build`
- при необходимости: `RUN_CONTAINER_TESTS=1 pnpm run test:integration`

**Step 4: Commit per bug cluster**

```bash
git add -A
git commit -m "fix: <short bug summary from dogfooding>"
```

---

### Task 6: Reprioritize Main Roadmap After Dogfooding

**Files:**
- Modify: `AGENTS.md`
- Modify: `docs/plans/2026-02-14-local-dogfooding-test-flight.md`

**Step 1: Обновить факт-статус**

Зафиксировать:
- что реально прошло end-to-end,
- какие блокеры остались,
- что переносится в следующий приоритет.

**Step 2: Перестроить ближайший backlog**

P1 после dogfooding:
1. Deployment-level scheduler runbook (Vercel cron).
2. CI job для `RUN_CONTAINER_TESTS=1`.
3. Phase 6 observability hardening (Sentry/PostHog/retries/alerts).

**Step 3: Commit**

```bash
git add AGENTS.md docs/plans/2026-02-14-local-dogfooding-test-flight.md
git commit -m "docs: reprioritize roadmap after local dogfooding"
```

---

## 3) Minimal Checklist To Start Dogfooding Today

Минимально нужно выполнить:
1. `docker compose up -d postgres redis`
2. `pnpm exec prisma db push --skip-generate`
3. заполнить `.env` рабочими ключами (Clerk, GitHub App, хотя бы один AI key)
4. `pnpm run dev`
5. пройти `/app` флоу на тестовом GitHub repo

Если пункт 5 проходит до AI+review+export без критического падения — можно возвращаться к остальным roadmap задачам.

