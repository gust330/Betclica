# Native tennis integration plan

Status: implemented2026-11-14; parser regression fixed, native transport/budgets/preflight/all entry modes/disclosures wired. Public ATP/WTA discovery and normal finalized pairs verified. 37 browser workflows pass; independent review fixed/rechecked the ATP/WTA refresh-cadence defect and found no remaining confirmed must-fix; deployed acceptance remains. See `docs/TENNIS.md` and `docs/HANDOFF.md`.

**Goal:** Add real ATP/WTA singles match-winner quotes and automatic virtual-EUR settlement, alongside the existing football/basketball provider, using one exact-ID tennis source.

**Selected approach:** Kalshi's public data API provides native tennis events, participant UUIDs, match milestones/live state, available YES quotes and finalized contract results. This avoids an unproven PropLine score/retirement contract or cross-provider player matching. A PropLine/Kalshi native-ID crosswalk is a fallback, not required if native scheduling/quotes validate. No tennis odds should appear until the complete chain passes acceptance.

## Verified primary evidence — 2026-11-14

- [Public market-data guide](https://docs.kalshi.com/getting_started/quick_start_market_data): market/event reads require no credentials. No trade endpoints belong in Betclica.
- [Milestones](https://docs.kalshi.com/api-reference/milestone/get-milestones.md) filter by related event ticker; [live data](https://docs.kalshi.com/api-reference/live-data/get-live-data.md) is preferred for current status. Provider state can lag; a recent HTTP response is not a guarantee of the true match state.
- Runtime ATP `KXATPMATCH-26NOV15SHEFIL` maps to milestone `7e19e4a8-e91a-48b6-a8b3-1929861962b0`, scheduled `2026-11-15T19:30:00Z`, singles/ATP/best-of3/not_started. Both competitor UUIDs match native contract custom-strike IDs. Root independently read the milestone/live JSON; public research files are `/tmp/betclica-kalshi-{event,milestone,live}.json`.
- WTA independently researched: `KXWTAMATCH-26NOV14NOSSVI`, milestone `bc847ef9-bcad-49de-8ac9-79d1975289f2`, scheduled `2026-11-14T21:10:00Z`, singles/WTA/not_started.
- [Market schema](https://docs.kalshi.com/api-reference/market/get-market.md): YES ask and available size are quote fields. `updated_time` concerns non-trading metadata, so never use it as quote freshness. Record successful current-offer observation separately.
- Public ATP `KXATPMATCH-26NOV13FRIMUS-FRI` and WTA `KXWTAMATCH-26NOV13ANDSHN-AND` were finalized yes/1.0000; opponent contracts were finalized no/0.0000. Official series metadata at `/series/KXATPMATCH` and `/series/KXWTAMATCH` explains before-start fair-price cancellation and after-start withdrawal treatment. These examples prove those responses, not future service quality.

## Decisions and implementation requirements

1. Create a small server-only native adapter. Restrict series to KXATPMATCH/KXWTAMATCH, singles, exactly two distinct competitor UUIDs, exact main-event/milestone/live/contract IDs, active binary markets, future scheduled start, exact not_started live status and positive available YES asks. Missing/mismatched data stays unavailable. Never infer start from contract expiry or winner from sets/names.
2. Use native YES quotes for each competitor to avoid assuming PropLine's h2h side is a YES contract. Establish quote observation/size semantics from actual API responses. Convert to explicitly displayed locked decimal odds without hidden precision differences; price changes require user review.
3. Persist event namespace, milestone ID, competitor UUIDs, both selection contract tickers and accepted rule fingerprints. Do not replace an accepted event's settlement contract after postponement/relisting. Preserve pending lookups when quote discovery changes or an event disappears; use documented historical-market fallback after404.
4. Settle only mutually consistent finalized binary results. Define fair-price/scalar cancellation as a **Betclica virtual refund policy**, not an assertion of native exchange payout. Contradictory/provisional/missing results remain pending under the existing48-hour void deadline. Show source and retirement/refund rules before confirmation.
5. Integrate as a separate tennis source beside PropLine/Odds API with separate persisted quota/backoff/cursor and short fenced batches. Verify public rate limits, reserve result capacity and obey the40-second worker deadline. Existing football/basketball behavior stays supported. No duplicated accounts/keys or paid tier workaround.
6. Before any new bet/challenge/accept/pool entry reserves virtual funds, preflight relevant tennis status/quotes **outside** the money transaction, then validate fresh observations under the state lock. Accepted-operation replay must bypass new availability/price/season checks. Persist quote metadata separately so rejected price changes remain visible after rollback. Handle concurrent preflights without multiplying provider calls per friend.

## Files and proof

- New server adapter/parser and fixture tests; wire `src/feed.js`, `src/application.js`, event/accepted-selection metadata, and `.env.example` only after the parser contract is proven.
- Capture small factual public fixtures; no long copied rule text or credentials. RED→GREEN cases: ATP/WTA normal final, retirement rule, walkover/fair-price refund, scalar/contradictory finals, identity mismatch, relisting, disappeared odds, missing size, stale/started match, provider outage/429, result reserve and deadline.
- HTTP money tests: rejected preflight leaves no debit, fresh changed price requires review, concurrent retry debits once, old accepted replay survives unavailable native data and season rollover.
- Mobile browser: readable original competition names, tennis filter, source/rule disclosure, single and mixed accumulator, friend/pool entry, pending/final/refund history. Run full syntax/backend, isolated Postgres and browser checks; fresh independent review.
- Update READINESS/LAUNCH/Obsidian. Source/public-data use terms, actual quote/settlement acceptance and physical-phone checks remain separate evidence; do not mark the overall goal complete on fixtures alone.
