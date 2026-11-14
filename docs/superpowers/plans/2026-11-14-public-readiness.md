# Betclica Public Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Polish every agreed feature and integration until this virtual-EUR private-league application is basically ready for public hosting and real friends, with remaining user-only actions isolated into a final step-by-step launch checklist.

**Architecture:** Preserve Node22, browser-native modules, the approved dark/lime interface and horizontal mobile dock. Keep authoritative server accounting in short Postgres transactions and private leagues; improve existing flows rather than rebuilding in a framework. Credentialed acceptance, real-device checks and operations are distinct from mock/unit coverage.

**Tech Stack:** Node22.13+, pg, Vercel Functions, PostgreSQL cloud / isolated SQLite local tests, native HTML/CSS/JS, Chrome CDP checks.

**Spec:** User's full goal and `docs/DESIGN.md`, prior full-app/Vercel plans, `docs/PROPLINE.md`. Older documents' no-publication claims are historical; user subsequently authorized GitHub publishing/Vercel deployment. User explicitly requests all necessary personal actions be deferred to the end; implementation choices are delegated, no intermediate approval gate.

## Global constraints
- Virtual EUR integer cents only; no real deposits, withdrawals or redeemable prizes.
- Football, basketball and tennis remain in scope. Never disguise unsupported coverage as live integration.
- Preserve user data, dirty worktrees, existing logo and approved visual identity. No production-data reset or real email sends during tests.
- Source event identities, quote timestamps, accepted prices, market periods and regulation/retirement rules must remain verifiable.
- Public hosting does not imply a public shared league: invite-based private groups and account boundaries remain required.
- All user-only credential/dashboard/provider/device actions are recorded in `docs/LAUNCH.md` at the end; no secrets in repository, logs or memory.

## Review focus
- Repeated requests, lost responses and reconnects must not duplicate money changes or messages.
- Every match and betting mode must remain reachable on a320px phone, including empty, pending and settled states.
- Result/provider changes must not silently pay the wrong event, side, period or retirement outcome.
- Privacy must hold between accounts/groups and before prediction pools lock; source credentials remain server-only.
- Account/public origins, migrations, backup/recovery, feed budgets, scheduled maintenance and external-service failures must have usable and honest paths.

## Task1 — Evidence and readiness matrix
**Files:** this plan; `docs/READINESS.md`; `docs/LAUNCH.md`.
- [x] Inspect live worktree/configuration and current source.
- [x] Dispatch independent backend, UI and feed audits with read-only boundaries.
- [x] Consolidate reproducible findings and missing requirements into an evidence matrix; classify unknown live services separately.
- [x] Verify current public deployment and available credential presence without printing secrets.

## Task2 — Accounting, identity and API boundaries
**Files:** `src/application.js`, `src/auth.js`, `src/engine.js`, `src/leagues.js`, `src/governance.js`, `src/storage.js`, matching tests; browser request client as needed.
- [x] Add regression coverage for duplicate accepted commands and implement durable request replay protection inside the same state transaction.
- [x] Fix confirmed group/account/privacy/governance issues from the audit and verify profile/history behavior.
- [x] Fix deployment-origin behavior consistently across GET, POST and OAuth; verify cold instance/restart behavior.
- [x] Exercise concurrent Postgres updates and ensure monetary/auth tests cover actual trust boundaries.

## Task3 — Provider and all-sport reliability
**Files:** `src/feed.js`, `src/propline.js`, `src/regulation.js`, `public/competitions.js`, config and provider tests.
- [x] Fix proven quote freshness, market removal, identity, result, quota/backoff and serverless-duration failures.
- [x] Complete safe documented tennis winner integration or explicitly identify the missing provider contract; do not mark the all-sport requirement complete without evidence.
- [x] Preserve authoritative results for already accepted entries through provider/league configuration changes.
- [x] Add an operator-readable acceptance/diagnostic path without exposing keys or consuming production data in automated tests.
- [x] Record exact live credentials/coverage acceptance still required in the final launch checklist.

## Task4 — Complete mobile and social workflows
**Files:** `public/app.js`, `public/accounts.js`, `public/style.css`, `public/index.html`, browser tests.
- [x] Make every fixture's details/totals/handicaps accessible with44px phone targets.
- [x] Complete pending/settled ticket, challenge and pool history; connect profile/season/reward/governance surfaces.
- [x] Fix signed-in invite consumption, empty-event creation, focus/scroll/draft retention, retry/loading/error behavior.
- [x] Render worst-case realistic names, balances and states and inspect real browser screenshots; preserve reduced motion, keyboard and screen-reader support.

## Task5 — Operations and launch handoff
**Files:** deployment/environment config, README/setup/docs/LAUNCH, targeted diagnostic/backup scripts if evidence requires them.
- [x] Supply explicit validated configuration, actionable sanitized errors, protected maintenance and trustworthy health/readiness signals.
- [x] Document and verify backup/restore on disposable data; never use user data as a test fixture.
- [x] Ensure public-facing copy accurately explains virtual money, private groups, data use and coverage.
- [x] Keep dependency/configuration/secret handling and repository setup accurate for a clean install.

## Task6 — Completion audit
- [x] All targeted regressions and full syntax/backend suites pass.
- [x] End-to-end browser flows cover every agreed feature and mobile geometry, with screenshots inspected.
- [x] Independent review fixes are rechecked; real Postgres concurrency and restore paths are proven on disposable data.
- [x] Reconcile every requirement with authoritative evidence in docs/READINESS; distinguish contradicted/missing/indirect evidence.
- [x] Publish verified code as authorized and verify public deployment without leaking personal data.
- [ ] Deliver user-only remaining actions once, with numbered instructions and precise expected outputs.
- [ ] Mark active goal complete only when its full outcome is proven. Credentialed/device/provider gaps remain incomplete, not implicitly waived by this plan.

## Audit ledger (confirmed so far)
- No durable command idempotency: identical accepted bet replay charges twice.
- Phone CSS hides per-card market/detail control.
- Settled challenges/pools absent from UI history.
- Deployment GET host is accepted but same-host mutation Origin is refused.
- Pool picks appear visible before prediction lock; verify and preserve fairness with explicit reveal rules.
- Poll-based full-root rendering can discard focus/scroll; reproduce before fixing.

## Verified checkpoint — 2026-11-14
- Syntax +90backend tests,2real disposable-Postgres checks and28Chrome workflow checks pass. No production data used.
- New money/history/provider regressions, backup/restore tooling, private-pick handling and mobile fixes remain local on polish/public-readiness.
- Stress screenshots inspected; long competition and chat composer overlap regressions verified RED→GREEN.
- Remaining overall goal includes verified tennis contract, credentialed sign-in/odds/results, operator privacy/contact/account-lifecycle process, physical-device acceptance, final review and publication. User-only steps are collected in docs/LAUNCH.md.

## Resumed native-tennis checkpoint — 2026-11-14

Native ATP/WTA integration completed with immutable contracts, independent quota/backoff, fresh entry checks, all modes, original-rule disclosures and diagnostics.126 backend/CLI tests,3 existing Postgres checks plus9 final tennis transaction cases,37 Chrome workflows and dependency audit (zero advisories) pass. Fresh independent review fixed/rechecked the ATP/WTA cadence defect and all23 focused tests. Public discovery/preflight and normal finalized pairs verified; actual deployed retirement/cancellation, credentialed auth/football/basketball, device/operator acceptance and publication remain open in LAUNCH.md. No commit/push/deployment or user-data mutation.

## Publication — 2026-11-14

User explicitly approved commit/push/deployment. Application release `1c764c8` is pushed to readiness/main and deployed through the existing Vercel integration. Reviewed static assets match production; health/bootstrap200, anonymous private state/export/cron401 and foreign-origin command403. No schema/data/secret change. Production tennis disabled/support absent; LAUNCH.md isolates the remaining user/operator acceptance.
