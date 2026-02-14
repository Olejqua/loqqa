# Local Dogfooding Report (2026-02-14)

## Environment Snapshot

- App URL: `http://localhost:3000`
- Runtime mode: app local + DB/Redis in Docker
- Git branch/commit: `<fill>`
- Date/time start: `<fill>`
- Date/time end: `<fill>`

## Test Repository

- Repo URL: `<fill>`
- Default branch: `<fill>`
- Locale path pattern: `messages/**/*.json`
- Base locale: `<fill>`
- Target locales: `<fill>`

## User Flow Checklist

### 1) GitHub Integration Setup

- [ ] Generate install URL
- [ ] Install GitHub App into test repository
- [ ] Load repositories in app
- [ ] Save GitHub settings
- Result: `<pass/fail>`
- Notes: `<fill>`

### 2) Locale Import / Sync

- [ ] Trigger import/sync
- [ ] Verify translation keys appear
- Result: `<pass/fail>`
- Notes: `<fill>`

### 3) AI Translation Run

- [ ] Create AI job from UI
- [ ] Run AI job
- [ ] Verify status `completed`
- [ ] Verify `ai_draft` translations created
- Result: `<pass/fail>`
- Notes: `<fill>`

### 4) Review Workflow

- [ ] Load drafts
- [ ] Edit at least one draft
- [ ] Approve/reject multiple items
- [ ] Verify history/audit appears
- Result: `<pass/fail>`
- Notes: `<fill>`

### 5) Export Flow

- [ ] Trigger export to GitHub
- [ ] Verify branch/PR (or commit flow) produced
- Result: `<pass/fail>`
- Notes: `<fill>`

## Bugs Found

### Bug 1

- Step: `<flow step>`
- Severity: `<high/medium/low>`
- Expected: `<fill>`
- Actual: `<fill>`
- API/UI error: `<fill>`
- Repro details: `<fill>`
- Logs snippet: `<fill>`

### Bug 2

- Step: `<flow step>`
- Severity: `<high/medium/low>`
- Expected: `<fill>`
- Actual: `<fill>`
- API/UI error: `<fill>`
- Repro details: `<fill>`
- Logs snippet: `<fill>`

## Summary

- Flow status: `<blocked/partial/success>`
- Critical blockers: `<count + short list>`
- Next fix priorities:
  1. `<fill>`
  2. `<fill>`
  3. `<fill>`
