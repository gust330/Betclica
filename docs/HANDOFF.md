# Betclica — continuation handoff

Updated2026-11-14 after the user explicitly resumed the full goal. The user has now explicitly approved commit, push and deployment; publication is in progress through the existing GitHub-main → Vercel integration. The pre-publication checkpoint below is retained until live release verification records its exact commit/deployment. The previous account's2% quota pause is historical. **The overall public-readiness goal remains active; production acceptance/publication is not complete.**

## Objective and boundaries

Polish all agreed features, design and proper API integrations until basically ready for public use. Defer user-only credentials/dashboard/device actions to the final instructions in [LAUNCH.md](LAUNCH.md). Preserve the logo, charcoal/lime glass design, restrained motion, horizontal phone dock and integer-cent virtual EUR. No deposits, withdrawals, real orders or redeemable prizes.

## Preserve the local work

- Canonical folder `/home/gustavo/Documents/Projects/Betclica`, branch `polish/public-readiness`, HEAD/base `5cb0385`. Substantial modified/untracked readiness work remains **uncommitted, unpushed and undeployed**. Cloning GitHub will not recover it; never reset/clean/discard it.
- Private repository `https://github.com/gust330/Betclica`; production `https://betclica.vercel.app/` still has the earlier published code.
- Node22 native HTTP/browser modules, Vercel `api/handler.js`, managed Postgres cloud and isolated SQLite local. Dependencies remain `pg` and `@vercel/functions`; no new schema migration is needed.
- Existing vault note `/home/gustavo/Documents/Agent-Memory-Vault/Projects/Bancada.md` is the renamed product's memory; update it rather than creating a duplicate.
- Ignored `.env` has the user's actual Supabase URL/trusted CA. **Do not print it, use it for fixtures, reset user data or infer credentials.** Google/Resend/PropLine acceptance requires the user's deployed credentials, never secrets in chat.

## Previously completed readiness work

1. Atomic actor/payload-bound UUIDv4 command replay,24-hour retention/1000 daily results/account. Active identity before replay; every fresh command validates the displayed season under the same money lock. Accepted old-season operations replay without debiting the new bankroll. Client resets account/group/season caches on both refresh and command responses.
2. Private pool picks until lock; own sportsbook/ledger only; latest50 messages/wallet/settled activity plus older-page APIs/reply/receipt context. Stored archives retain all accounting participants while history responses project own tickets/ledger. Anonymous liabilities must settle before rollover.
3. Complete own JSON account export; data-use/support contact; host handover/invite rotation; explicit ELIMINAR removal. Identity/profile/chat/reactions/archive names/cached actor data scrubbed; neutral IDs/wallets/votes retained for correct accounting. Old/late sessions/in-flight commands denied; re-registration gets a new ID. Demo removal forbidden.
4.44px fixture details, long-label containment, Lisbon date filtering across DST/foreign device zones, week-date scrolling, chat composer clearance above dock, settled social review, explicit signed-in invite acceptance, empty/ended states, draft/caret/focus/scroll retention, native progress/reduced motion. Dialog replacement focuses its title; closure restores a current matching trigger or main.
5. Feed orientation/contradictory-ID checks, result preservation during partial outages, removed-league pending lookup, result reserve, quote removal invalidation and PropLine `/ids` merged aliases.12-minute polling/15-minute stale-price expiry. UEFA finals require independently verified90-minute scores; unknowns remain pending/void under the frozen deadline.
6. Consistent read-only backup,0600 exclusive output/checksum, dry-run restore by default, explicit apply only to an empty locked destination, no restored in-flight leases. Preserve AUTH_SECRET separately. Reconcile later removals through an operator's neutral removal-ID register before exposing an older recovery. No automated off-machine retention is claimed.

## Native tennis now implemented

The old participant-order parser failure is fixed; parser tests are included in `npm test`. `src/kalshi-feed.js` connects public native ATP/WTA singles alongside football/basketball, with separate persisted daily budget, backoff and cursors; result-first bounded discovery; exact original-contract historical fallback; outside-transaction entry preflight and locked validation in every betting/social mode. See [TENNIS.md](TENNIS.md) for the full contract, limits, sources and evidence.

- Optional `KALSHI_TENNIS=1`; default off. `KALSHI_DAILY_BUDGET=5000` is an internal cap, not a provider allowance;60% quote/preflight cap preserves40% results. Public429/503/network failures back off. No key, exchange account, order or paid endpoint.
- Deterministic native competitor UUID ordering. Exact event/milestone/live/player/contract/rule hashes; active binary YES asks with positive size; future schedule and exact `not_started`. Native metadata timestamps never stand in for offer freshness. HTTP Age over30seconds rejected; actual source lag remains possible and is disclosed.
- Entry reads individual native markets/milestone/live outside money transactions. Shared10-second observation cache; locked30-second maximum. Invalid/overdrawn commands reject before source quota. Shared fenced feed lease prevents quota races. Busy refresh yields retryable503.
- Changed/unavailable quotes persist outside a rejected money transaction. Client refreshes and requires explicit selection review. Engine also enforces native preflight age; accepted legs retain selected contract/rule fingerprint.
- Accepted replay comes before availability/new-entry switch/price/season checks. Account removal/rollover during HTTP reads still rejects before debit. Original accepted binding cannot be replaced by discovery/relisting/rule edits.
- Only matching finalized original binary contracts settle a winner; complementary scalar/fair-price outcomes or both no/0 refund under Betclica virtual policy. Missing/contradictory/provisional results remain pending until48hours from the first accepted schedule. No score/name/live-winner guessing.
- Filter/cards, slip, challenge creation/acceptance and pool entry disclose source, lag, retirement and virtual refunds; original primary/secondary rules are expandable. “Ver ligações” shows native switch, UTC usage and backoff. Disabled native quotes disappear from new-entry choices while history/results remain.

## Verification and remaining review

- Latest `npm run check`: **syntax +126 backend/CLI tests passed**, `/tmp/betclica-tennis-reviewed-check.log`.
- Disposable Postgres17: the existing **3 concurrency/account/recovery checks passed**, `/tmp/betclica-tennis-postgres.log`; final **9 tennis transaction cases passed**, `/tmp/betclica-tennis-final-postgres.log`. They cover mixed entries, changed-price rollback, outages/illiquidity/rule changes, social modes, concurrent retry, rollover, disabled-switch replay, deletion during preflight and quota-free invalid requests. No Supabase data used.
- **37 browser workflows passed, zero runtime errors**, `/tmp/betclica-tennis-final-browser.log`, `shots/browser-results.json`. Includes native source/original-rule confirmations and an actual UI/server mixed accumulator reservation/refund using synthetic native transport loaded only by the owned test server. `shots/tennis-slip.png` inspected; physical devices remain unverified.
- Fresh public ATP/WTA reads at17:21UTC verified full native quote/milestone/live/preflight chains for `KXATPMATCH-26NOV15SHEFIL` and `KXWTAMATCH-26NOV14NOSSVI`. Finalized pairs for `KXATPMATCH-26NOV13FRIMUS` and `KXWTAMATCH-26NOV13ANDSHN` had consistent binary payouts. Four earlier discovery passes used24 public reads and returned three ATP/two WTA fixtures without errors. The reviewed two-tour implementation was verified again at17:35UTC: one bounded refresh returned the same five fixtures in12 public reads without errors. Saved `/tmp/betclica-kalshi-{public,discovery,reviewed-discovery}-proof-20261114.json`; historical observations are not fresh selectable quotes.
- Native retirement/walkover/fair-price scenarios have fixtures but no newly observed live native cancellation/withdrawal example in this continuation. Deployed match-through-settlement acceptance remains separate.
- Earlier whole-app independent review fixed archive privacy, stale-season caches, old-season debit, Lisbon dates and dialog focus. User explicitly authorized a **fresh independent tennis reviewer** in this continuation. It found a12/24-minute ATP/WTA cadence defect; fixed by reading one bounded three-event page from each tour per refresh (rotating priority under bounds). Its timed regression proves both tours remain fresh at15minutes after a12-minute refresh. Reviewer independently rechecked the fix and all23 focused tests; no remaining confirmed must-fix in the reviewed accounting/auth/replay/freshness/result bindings.
- No actual user account, production wallet, email delivery, authenticated provider call, purchase or exchange order was used. No readiness commit/push/deployment was performed.

Additional release checks: `npm ls --omit=dev` matches `pg@8.23.1` and `@vercel/functions@3.11.2`; `npm audit --omit=dev --json` reports zero advisories. Fresh anonymous production health/bootstrap returned200 (Google/feed configured, email disabled); deployed client differs from local and has no native tennis module. The owned disposable `betclica-tennis-pg` container was stopped/automatically removed; no existing service was restarted.

## Next actions

1. Follow [LAUNCH.md](LAUNCH.md) once. Credentialed Google/optional-email and football/basketball acceptance, deployed native result/refund, operator support/source-use/retention/removal-register recovery and physical iPhone/Android/Safari/accessibility checks remain user-only work.
2. Commit/push/deployment is explicitly authorized by the user. Finish publication through the existing GitHub-main → Vercel integration, then record exact commit/deployment and live checks. No data reset/import/migration is needed for this readiness continuation.
3. Keep the goal incomplete while required acceptance/publication remains. Do not substitute demo/fixtures/public health flags for real account/device/provider proof.
