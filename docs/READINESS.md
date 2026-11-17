# Public readiness evidence matrix

> **Scope update 2026-11-16:** Tennis has been removed at the user's request. The native adapter, entry preflight, UI and activation settings are removed; no tennis requests run. Historical evidence below is retained as a dated checkpoint, not current scope or a launch requirement. See [HANDOFF.md](HANDOFF.md) for removal verification and publication status.

> **Resumed2026-11-14.** Native ATP/WTA integration is implemented and fixture/public-schema verified. Latest completed checks:126 backend/CLI,3 existing Postgres checks plus9 final tennis Postgres cases. 37 Chrome workflows pass with zero runtime errors; independent tennis review is complete and its cadence finding is fixed/rechecked; see [HANDOFF.md](HANDOFF.md). Application release `1c764c8` is deployed; live static assets match reviewed source.


Status: in progress,2026-11-14. User goal covers the entire agreed application. Existing tests and screenshots do not establish credentialed production readiness.

| Requirement | Current evidence | Status / next proof |
| --- | --- | --- |
| Exact virtual EUR/accounting | Atomic request replay; lost-response browser check; real Postgres duplicate race | Fixed in readiness branch; live acceptance pending |
| Auth/private league boundaries | Session/rate/invite tests; canonical OAuth redirect and deployment-origin regressions | Live Google/email acceptance pending |
| Singles/accumulators/full markets | Engine tests and44px details controls across phone fixtures | Implemented; real provider prices/settlement pending |
| Friend challenges and both pools | Settled history/payout/pick review; other members' picks hidden until lock | Backend/browser fixtures pass; live two-account acceptance pending |
| Ranking/profiles/seasons/rewards/governance | Lifecycle tests; all-member archives independent of50-record snapshot; older activity pages | Long names fit Chrome; full real-user season acceptance pending |
| Chat/receipts/replies/reactions |120-message pagination; older reply context; draft/caret/focus/scroll retained on reaction | Browser checks pass; composer/dock overlap reproduced and fixed with a direct geometry regression |
| Football/basketball providers | PropLine/Odds fixtures, user reports working | Local API credentials absent; live schema/coverage acceptance pending |
| UEFA regulation settlement | Mock tests +2livepublicESPNexamples; identity mismatch/outage preservation regressions | Public endpoint lacks compatibility guarantee; credentialed cup acceptance pending |
| Tennis winner/retirement settlement | Native ATP/WTA exact-ID contracts, bounded discovery, fresh preflight/all modes, immutable finalized results; live public ATP/WTA chains and final pairs | Adapter implemented; published Developer Agreement does not establish permitted third-party use. Written authorization or a permitted alternative source is required before enabling; then deployed final/cancellation acceptance. See [TENNIS.md](TENNIS.md) |
| Mobile glass dock and native interactions |37 Chromechecks, including long names/week dates/history/invites/retry; screenshots inspected | Long competition wrapping and chat composer clearance fixed; physical phones/Safari unverified |
| Public deployment | Release `1c764c8` deployed successfully; live asset hashes match, health/bootstrap200, anonymous private endpoints401, foreign-origin command403 | Published; Google/feed configured, email/tennis disabled, support contact gustvo.dev@gmail.com verified. Credentialed acceptance remains |
| Recovery/backups/operations |3 real Postgres checks: concurrency/import, exact snapshot restore and deletion/in-flight race; dry-run/occupied/corruption refusal | Proven locally; provider retention/off-machine backup/recovery rehearsal pending |
| Data use/account lifecycle | Own JSON download, data-use view, host handover, identity/chat/cache removal; stale-session/command and anonymous-wallet correction/rollover tests | Implemented and verified on fixtures; operator selected gustvo.dev@gmail.com for SUPPORT_EMAIL (deployed config and live bootstrap/privacy link verified), backup retention/removal-register process and real acceptance remain user actions |

No requirement is marked complete solely because its code exists. Update this matrix as actual verification arrives.

Latest backend checkpoint: syntax +126 backend/CLI tests,3 existing disposable-Postgres checks plus9 final tennis transaction cases. 37 Chrome workflows passed with zero runtime errors, including a mixed native/football accumulator reservation/refund through the actual UI/server with synthetic transport. Stress screenshots for games/ranking/chat were inspected; long competition overflow and composer/dock overlap each failed a regression before the fix and passed afterward. These are desktop-Chrome results, not physical-phone acceptance. Test fixtures never use the configured Supabase database, real email delivery or authenticated sports keys.

Readiness application release `1c764c8` is committed/pushed from `polish/public-readiness` over base `5cb0385`, and published through the existing Vercel integration. See [LAUNCH.md](LAUNCH.md) for all deferred user-only actions and [RECOVERY.md](RECOVERY.md) for safe recovery.

Account lifecycle: `src/accounts.js` retains anonymous accounting while deleting sign-in/profile/chat identity. A removed email creates a new account ID, never the old wallet. New host/voter/ranking choices exclude removed accounts; already-fixed historical electorates remain intact. Cached older chat/replies redact removed actors after refresh, including retired authors. See [PRIVACY.md](PRIVACY.md); independent focused review completed; its archive-privacy and season-boundary findings were fixed with regressions.

Review corrections: stored archives retain all participants, but the history API exposes only own sportsbook/ledger. Season changes clear client caches through refresh and command responses. New commands are bound to the displayed season under the state lock; accepted operations replay safely after rollover. Gated HTTP and browser lost-response regressions prove the new bankroll is not debited by an old request. All focused reviewer findings were addressed.

Native integration review: fresh independent reviewer confirmed the original alternate-tour24-minute cadence defect, then rechecked the fix (both tours per bounded refresh) and all23 focused cases. No remaining confirmed must-fix found in that scope. Larger/slow catalogues may still expire under explicit bounds. Runtime dependency audit reports zero advisories; live production assets now match the reviewed source. Five anonymous production-browser checks pass with zero runtime errors, including phone-size containment and privacy-dialog focus. Publication completed with explicit approval; production data/credentials were not reset or migrated.

Permission audit2026-11-14: official Kalshi Developer Agreement v1.1 sections3/3.1 limit own-trading/data use and require prior written authorization for third-party sharing. No grant for Betclica is recorded. This is a source-permission blocker, not just a missing environment toggle. Production remains off; no further live native reads were performed after this finding. See TENNIS.md for exact primary sources and the operator request.

Operator update2026-11-14: support contact selected as gustvo.dev@gmail.com and configured in vercel.json and deployed as076cc4a. Live bootstrap/privacy address and mailto target match;6 anonymous browser smoke checks pass with zero runtime errors. User explicitly reports iPhone untested; Android/two-account results remain unreported. No physical acceptance inferred.
