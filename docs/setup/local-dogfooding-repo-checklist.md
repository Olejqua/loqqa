# Local Dogfooding Repo Checklist

## Goal

Validate the real end-to-end path on your laptop:
- connect GitHub repo
- import locale files
- run AI translation
- review edits
- export changes

## 1) Local Runtime Prerequisites

Run infra (DB + Redis):
```bash
docker compose up -d postgres redis
```

Apply Prisma schema:
```bash
pnpm exec prisma db push --skip-generate
```

Run app directly:
```bash
pnpm run dev
```

Open:
- `http://localhost:3000/app`

## 2) Required Env Vars (minimum)

Required in `.env`:
- `DATABASE_URL`
- `DIRECT_URL`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `GITHUB_APP_ID`
- `GITHUB_APP_SLUG`
- `GITHUB_APP_PRIVATE_KEY`
- `GITHUB_WEBHOOK_SECRET`
- `GOOGLE_GENERATIVE_AI_API_KEY` (or another provider key)
- `BYOK_ENCRYPTION_KEY`

Optional for billing sync paths:
- `STRIPE_SECRET_KEY`
- `BILLING_SYNC_CRON_SECRET`

## 3) Create Test GitHub Repository

Create a public or private repo (example: `loqqa-test-localization`) with files:

`messages/en/common.json`
```json
{
  "welcome": "Welcome to Loqqa",
  "cta.start": "Start translation",
  "profile.title": "Your profile"
}
```

`messages/fr/common.json`
```json
{
  "welcome": "Bienvenue",
  "cta.start": "Demarrer",
  "profile.title": "Votre profil"
}
```

Commit and push to default branch.

## 4) Install GitHub App

1. In `/app`, use **GitHub Integration Setup**.
2. Click **Generate install URL**.
3. Open the generated link and install app to the test repo.
4. Back in `/app`, click **Load repositories**.
5. Select test repo and set locale pattern to `messages/**/*.json`.
6. Click **Save GitHub settings**.

## 5) Run Real User Flow

1. Trigger sync/import (from UI/API path available in current build).
2. In AI section, choose provider/model and run **Run AI Translation**.
3. In translation review panel:
   - load drafts
   - edit at least one translation
   - approve/reject a few rows
4. Trigger export flow and verify changes in GitHub (branch/PR depending on configured flow).

## 6) What to Capture (for bug triage)

For each issue collect:
- exact step number from this checklist
- projectId/repo name
- API error text from UI
- server log snippet from terminal running `pnpm run dev`
- expected vs actual behavior

This is enough to produce deterministic fixes quickly.
