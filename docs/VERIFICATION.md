# Historical readiness checkpoint — 2026-11-14

> **Scope update 2026-11-16:** Tennis is removed, including source polling. Historical tennis tests and permission gates below no longer describe current scope. Existing accepted history and deadline refunds remain supported; see [HANDOFF.md](HANDOFF.md) for current proof/publication status.

> **Resumed2026-11-14.** Native ATP/WTA integration is implemented. Full syntax/backend:126 tests pass; existing3 Postgres checks and final9 tennis Postgres cases pass. 37 browser workflows pass with zero runtime errors; independent tennis review completed with its cadence defect fixed/rechecked. Application release `1c764c8` is deployed and its live assets match reviewed source. Details: [TENNIS.md](TENNIS.md), [HANDOFF.md](HANDOFF.md).


Working branch: `polish/public-readiness`, original base `5cb0385`; application release `1c764c8` is committed, pushed to readiness/main and deployed. This checkpoint is not a public-release certification.

- `npm run check`: JavaScript syntax and126 backend/CLI regression tests pass. Isolated SQLite, fixture Google/email/provider transport; no real emails or authenticated sports calls.
- `npm run test:postgres`:3 existing real Postgres17 checks plus9 final tennis transaction cases pass on a disposable localhost database: concurrent wallet/auth/lease/import/replay behavior, exact backup/restore, and account removal fencing an in-flight authenticated duplicate command/late-created session. No Supabase user data is used.
- `npm run test:browser`:37 Chrome workflow checks pass on an isolated SQLite database. Added lost accepted-response retry (one ticket/debit),40-character unbroken names,60-character league names, long competition labels, seven fixture dates,120 chat messages and reply context, older ticket/wallet pages, settled social histories, archives and explicit signed-in invite confirmation, actual account JSON download, mobile host handover/removal and cached older-chat redaction.
- Screenshot inspection of games/ranking/chat found a composer/dock overlap after the initial assertions were green. Its new geometry regression failed before the layout correction and passed afterward. Long competition wrapping also has a reproduced failing/passing regression. Current screenshots: `shots/stress-games.png`, `shots/stress-league.png`, `shots/stress-chat.png` and existing portrait/landscape frames. These are not real-device proof.
- Request replay uses the same Postgres state transaction as the accepted action; immutable payload/actor binding, expiry/conflict/cap and real concurrent duplicate checks pass. Other members' prediction-pool picks remain hidden until lock. Paginated snapshots preserve full saved seasons.
- Provider regressions cover one-sided market orientation, contradictory participant IDs, successful result preservation during quote outages, removed leagues/markets, pending-event aliases and result priority. Polling defaults to12 minutes while quote expiry remains15 minutes. Actual bookmaker/score acceptance is pending.
- `git diff --check` passes. Backup CLI tests reject malformed files and avoid echoing arguments; recovery is dry-run by default and refuses occupied destinations/corrupt snapshots.

Season/history review fixes: the archive API now projects only the requesting member's sportsbook tickets and ledger, while stored archives retain every participant's records. Browser caches reset on both refresh and command response when the season changes. Every new command carries the displayed season before its operation hash; under the state lock, new stale/missing-season requests are rejected before execution, while an accepted old operation replays safely. Three new HTTP regressions cover missing/stale commands, a gated request spanning rollover with no debit and accepted replay followed by a valid current-season bet. The browser recovered a lost accepted season2 bet after rollover to3, identified the old confirmation, cleared stale UI and left the new bankroll untouched. Foreign membership is checked before season details. Reviewer independently rechecked the focused fixes and five test files; root full backend/PG/browser evidence is separate.

Account lifecycle verification:4 domain and4 HTTP tests cover own-data export (including archived records, eligibility, audits and boosts), host handover/invite rotation, identity/chat/archive/cached-result scrubbing, other members' balances and pending anonymous payouts, correction replay, blocked premature rollover, old sessions/failed cleanup/stale commands and fresh-ID re-registration. The browser's old-chat cache regression failed before the visible-message correction and passed afterward. Phone profile/removal screenshots inspected. No production accounts were removed. Fresh focused review completed and rechecked its fixes; no remaining blocker was confirmed in that review.

Public read-only checks returned200 from `/healthz` and `/api/bootstrap`, with productiontrue, Google/feed configured and email disabled. This does not establish successful real sign-in or provider settlement. After explicit user approval, release `1c764c8` was published; asset hashes match reviewed code. Production tennis is disabled and support absent; no credential/data change was made.

Native continuation also verified fresh public ATP/WTA discovery/entry chains/final pairs, a UI/server mixed accumulator with synthetic native transport, original rule disclosures and source diagnostics. All23 focused cases independently pass after fixing the alternate-tour refresh gap. Runtime `npm audit --omit=dev --json` reports zero advisories. Final full backend log `/tmp/betclica-tennis-reviewed-check.log`; browser `/tmp/betclica-tennis-final-browser.log`;3 existing Postgres checks `/tmp/betclica-tennis-postgres.log` plus9 final tennis cases `/tmp/betclica-tennis-final-postgres.log`.

Still required for the full goal: deployed native tennis match-through-result/cancellation acceptance, credentialed football/basketball/OAuth acceptance, operator contact/backup retention/removal-register handling, physical iPhone/Android keyboard/accessibility checks, off-machine retention/recovery rehearsal, remaining user/operator acceptance after the reviewed publication. See [READINESS.md](READINESS.md), [LAUNCH.md](LAUNCH.md) and [RECOVERY.md](RECOVERY.md).

Production release: existing Vercel deployment [9rkCfWmupht9YCLNs7vF7A19XiUu](https://vercel.com/gustvomt-7559s-projects/betclica/9rkCfWmupht9YCLNs7vF7A19XiUu) succeeded. Read-only smoke checks compare all reviewed client asset hashes, confirm health/bootstrap200, private state/export/cron401, foreign-origin command403 and deployed CSP/nosniff. Evidence `/tmp/betclica-release-smoke-results.json`. The anonymous production browser passed5 smoke checks with zero runtime errors: Google entry/demo absence/email-disabled state/logo,320×568/390×844/932×430 containment, privacy dialog and keyboard focus restoration. Screenshot `shots/deployed-entry-mobile.png` inspected; evidence `/tmp/betclica-production-browser-results.json`. No real sign-in, wallet mutation or provider quote refresh was used.

---

The dated entries below are historical checkpoints, not the current deployment/configuration state.

# Competition refinements — 2026-11-14

- Syntax +64 backend tests pass;22 Chrome browser checks pass. The new browser fixture keeps a raw soccer_uefa_champs_league value in storage and verifies the heading displays UEFA Champions League without overflow at320px. Existing mobile dock/account/betting flows still pass.
- Eight competition/settlement tests cover friendly labels and aliases, extra-time/shootout exclusion, stoppage-time period handling, event/team mismatch rejection, incomplete timeline rejection, independent cup-score verification, quota/deadline behavior, missing FT period, and merged pending IDs without current odds.
- New public competitions.js catalog is used by frontend headings/search and feed ingestion; no fixture IDs or balances are migrated. PropLine catalog expands to12 supported competitions, including UCL/Europa/Conference and Eredivisie; older Odds API adapter remains restricted. Vercel PROPLINE_SPORTS must be updated explicitly to fetch new leagues.
- Live read-only ESPN summaries verified normal-time5–0 for Champions League2025final733620 and90-minute1–0 for the penalties match733606. Endpoint compatibility is not guaranteed. Cup settlement fails closed if the public secondary result cannot be verified; existing48-hour void policy remains.
- Independent reviewer confirmed the merged-cup-ID fix and no remaining must-fix issue in reviewed changes. Credentialed PropLine cup/bookmaker coverage remains unverified because the key is configured only on the user's deployment, not this workspace.

# PropLine update — 2026-11-14

- Syntax +56 regression tests pass, including9 new PropLine tests: American prices, full-game filtering/suspension, stable team IDs/keys and merged IDs, cancelled vs expired results, separate daily quotas/header reconciliation/backoff, locked-ticket payout, result reserve, and independent provider failures. Independent reviewer confirmed fixes and no remaining blocker in the reviewed changes.
- Public production `/healthz` and `/api/bootstrap` returned HTTP200. Bootstrap reports production true, canonical https://betclica.vercel.app, Google false, email false, feed false. This verifies backend/database liveness, not sign-in or sports coverage.
- No PropLine key configured locally; no real odds/score call or live settlement acceptance performed. No frontend changes or new physical-phone acceptance. See [activation and multi-provider research](PROPLINE.md).

# Betclica verification — 2026-11-12

## Vercel adaptation — latest

- `npm run check`: syntax and 46 tests pass: engine17, lifecycle5, markets5, auth4, feed8, HTTP1, storage3, runtime3. Tests use isolated SQLite and mocked email/provider transport. HTTP/browser test environments explicitly clear cloud database/platform variables.
- `npm run test:postgres`: 1 real Postgres17 integration test passes against a disposable local container, also with `VERCEL=1`. Checks concurrent wallet writes across pools, rollback, single-use login under a race, atomic rate limits, worker leases, cold instances, function entry/rewritten aliases, dry-run/apply import, preserved sessions and overwrite refusal. No cloud database was used.
- `npm run test:browser`: all21 existing phone/account/league checks pass after the runtime extraction. No frontend/logo changes.
- Independent review's two blocking database findings were fixed: idle pool error handling and Vercel `attachDatabasePool` lifecycle cleanup. Reviewer confirmed fixes; no further confirmed blocker. Background refresh returns before provider completion and quotas are reserved before requests.
- The normal local preview was not restarted during this migration. User data/backups were not imported, reset or modified by tests. The disposable Postgres container is removed after verification.
- Cloud deployment is authorized but **not performed**: Vercel plugin/account remains uninstalled/unconnected, no project or managed database is provisioned. No actual Vercel build/routing/runtime, live login/email/provider acceptance, or cloud backup restore is claimed.
- See [deployment, safe import and scheduler limits](VERCEL.md). Hobby cron runs daily within an hour-wide window; unattended15-minute refresh requires a suitable scheduler/plan.

## Previous local app baseline

- `npm run check`: syntax checks and **39 tests passed**, across engine (17), league/season lifecycle (5), markets/governance (5), authentication (4), feed/settlement (7), and HTTP integration (1).
- `npm run test:browser`: **21 checks passed** in isolated real headless Chrome. Covers explicit entry, winner and totals slips, pool choices, money reservation/settlement/rankings, escaped chat and retained drafts, receipts, profile access, league creation, invite joining and majority-approved equal promotions.
- Phone suite visits all four screens at 320×568, 360×800, 390×844, 430×932, 844×390 and 932×430. Verifies one horizontal dock, one current destination, no horizontal overflow, 16px visible inputs and 44px dock targets. Additional checks simulate 34px/21px bottom and 47px side insets, center-point dock hit testing and last-action clearance. Ranking also checked at 768/1280/1920.
- HTTP integration uses an isolated SQLite database and a fixture representing an already-delivered email code. It verifies real-session login, no demo fixtures/impersonation in real leagues, revoked invites, equal once-only bankrolls, membership enforcement, private chat, logout, and session/chat survival across server restart. No real email is sent.
- Authentication verifies single-use and guess limits, session expiry/revocation, and real RSA-signed Google token validation with mocked public-key transport. Wrong issuer/audience/nonce/expiry/email-verification claims fail. This is not a credentialed Google sign-in.
- Feed tests validate official-shaped provider payloads and normalized all-sport payloads; no provider network request is made. Tests cover same-winner score correction notices, result-only polling after odds budget exhaustion, frozen timeout after postponement, and rejecting scoreless results that would strand score-market tickets.
- Independent review identified quota/result starvation, lost same-winner corrections, scoreless correction/result traps and invalid pool options. These were fixed with regressions. No auth/group-isolation vulnerability was found in that review; this is not a production security certification.

## Local runtime

The updated app is running at `http://127.0.0.1:4173`. Fresh `/healthz` returned `{ok:true,service:"Betclica"}`. `/api/bootstrap` reported anonymous entry, demo enabled, and **Google/email/feed unconfigured**. No service credentials were inferred or invented.

The owned old preview was stopped before migration. Its database was preserved at `data/backups/20261112-212802-before-full.sqlite`. Existing demo state was upgraded without resetting balances. Source directory is now `/home/gustavo/Documents/Projects/Betclica`; old `Bancada` storage names remain for compatibility. No Git initialization, commit, push or deployment.

## Visual and mobile limits

The approved reference-led UI, logo, dark lime palette and dock are retained. Portrait/landscape screenshots were inspected during mobile work; current tests continue to save `shots/phone-390.png`, `shots/phone-932.png`, `shots/verified-mobile.png` and `shots/browser-results.json`. Generated stadium WebP is local and 185KB.

The earlier Taste presentation-site gate returned `GATE: FAIL 41 (round 1 of 3)`: full-screen marketing hero/CTA/section/container requirements conflict with this sportsbook UI, and that gate was not passed, hidden or waived. Its genuine 40px touch target was fixed. Pixel-level image-background contrast has not been independently certified.

**Unverified:** physical iPhone/Android, Safari software keyboard/input zoom, largest text setting, screen reader, frame budget/performance score, production TLS/proxy/backup restore and multi-user load. Reduced motion, focus-contained dialogs, Escape and viewport geometry were exercised in Chrome.

## External acceptance still required

- Google web OAuth configuration and a real login.
- Resend verified sender and actual code delivery.
- Real provider credentials, coverage, quota measurements, bookmaker freshness and final-score semantics.
- Real tennis/cup coverage through a compatible normalized feed; built-in Odds API adapter intentionally excludes unproven settlement coverage.
- Vercel account connection, database provisioning, actual deployment/build/runtime and cloud backup/restore acceptance. Code supports Functions/Postgres, but no deployment exists yet.

See `docs/SETUP.md` and `.env.example`. Code integration and tests do not replace live credentialed acceptance.

## Data-use permission audit — 2026-11-14

Read the official Kalshi Developer Agreement v1.1 embedded at kalshi.com/developer-agreement. Sections3/3.1 limit own-trading/data use and require prior written authorization for third-party sharing. No authorization covering Betclica is recorded. Technical unauthenticated reads and fixture results do not prove permission. Native tennis must stay off until a suitable written grant or an equivalently verified permitted source exists; the full tennis requirement remains open. See [TENNIS.md](TENNIS.md#data-use-permission-is-a-release-blocker). No additional live native reads, production data change, outreach or paid purchase was made during this audit.
