# Account privacy and lifecycle implementation plan

> **For agentic workers:** Use superpowers:executing-plans inline. The user has delegated implementation choices and deferred user-only actions until the final launch handoff.

**Goal:** Finish the account-management gap in the public-readiness plan with an honest data-use view, complete own-data download, host handover and safe account removal.

**Architecture:** Keep the existing browser modules and JSON state transaction. A deleted user becomes an identity-free tombstone: retaining IDs/wallets prevents financial replay from corrupting other members' payouts. The application rejects deleted identities before cached command replay; all mutation helpers also check fresh state. SQL auth cleanup follows the durable tombstone, so a cleanup failure cannot reactivate access.

**Tech Stack:** Node22, existing SQLite/Postgres stores, native browser downloads/dialogs. No new dependency or schema migration.

**Spec / decisions:** Implements Task5 data-use/account-lifecycle gap in `2026-11-14-public-readiness.md`. Alternatives considered: delete members/wallets (breaks historical correction accounting), remove only authentication (leaves unnecessary identity/chat), or tombstone identity while preserving accounting (selected). User delegated choices; no production account/data will be changed by development/tests.

## Constraints and review focus
- Never delete monetary entries, IDs, outcomes, wagers or historical voting evidence; pending virtual payouts continue to the retained wallet.
- Remove email/Google subject/name/avatar identity and own chat/reactions, including archived ranking names and cached message results. Shared league/pool titles and proposal reasons remain; disclose that and offer operator contact for further content requests.
- Host handover is explicit, only to an active member, idempotent via the existing command envelope; rotate the invite. Solo-host groups close on deletion.
- Deleted members cannot mutate state, log in using old sessions, occupy current rankings or be selected as future voters/hosts. Historical electorate snapshots remain fixed. Keep their wallet membership through this season for correction replay; retire membership only after archiving.
- Export only the authenticated account, its memberships, its own current/archived tickets/wallet/chat/votes/reactions and its own pool entries; never another account's private picks or credentials.
- Existing backups and other members' authored mentions are not silently claimed erased. Document operator retention/recovery reconciliation. SUPPORT_EMAIL is an optional public contact configuration, required by final operator checklist before wider use.

## Task1 — Domain behavior
- [x] Add `src/accounts.js` and `tests/accounts.test.js`: own-data export, guarded removal, host handover and preservation/correction/replay regressions; prove tests fail before implementation.
- [x] Reach all callers: engine membership/ranking/commands; leagues join/profile/ownership/rollover; governance future eligibility. Preserve historical ledger recalculation.

## Task2 — HTTP/auth boundary
- [x] Add GET `/api/account/export` and POST `/api/account/delete`; derive account from session, require explicit ELIMINAR confirmation, existing same-origin client checks.
- [x] Revoke sessions/email codes after durable removal; reject tombstoned sessions even if SQL cleanup/in-flight login races leave a row. Guard before executeOnce replay.
- [x] Add real isolated HTTP/SQLite tests including old sessions, peer isolation, foreign-origin refusal and cached command after deletion. Add Postgres race coverage proportionate to these boundaries.

## Task3 — UI and user information
- [x] Add anonymous/account data-use dialog, own-data download, irreversible confirmation, host handover and accurate retained-data text; usable without group membership. Demo deletion disabled.
- [x] Add browser checks for actual JSON download, privacy view, host transfer, real fixture-account removal; preserve mobile dock/44px controls/reduced motion.

## Task4 — Verification and handoff
- [x] Run syntax/full backend, isolated Postgres as needed and full browser checks; inspect mobile account dialog.
- [x] Update .env.example, READINESS/VERIFICATION/LAUNCH/RECOVERY and Obsidian with exact results/limits. No public-readiness completion claim until remaining provider/device requirements are met.

## Execution ledger
- Ruling: retain a tombstone and full virtual accounting through the season, rather than remove membership immediately — correction replay resets every participant wallet before replay — removing a wallet/member would change other members' balances.
- Ruling: removal may proceed with pending virtual entries after host handover — future results use the retained anonymous wallet — deleted accounts cannot regain that wallet.

- Ruling: protect season boundaries at the command API, not domain-only callers — independent review reproduced a request authenticated in season1 debiting season2 after waiting for mutation — new client payload/HTTP fixtures now carry season; accepted replay remains before this validation.
- Review completed normally. Archive privacy, rollover caches and stale-season race were reproduced, fixed and rechecked. Cached peer-message/reaction identity and retired-author cases also have RED→GREEN regressions.
- Final verification: full syntax/backend 102 tests,3 real disposable Postgres checks,34 Chrome workflows; profile/removal screenshots inspected; git diff --check clean. Disposable container removed. No real accounts/provider credentials/production DB used. Overall public-readiness goal stays active.
