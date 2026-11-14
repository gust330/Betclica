# Native ATP/WTA tennis

Betclica can combine the existing football/basketball feed with public Kalshi ATP/WTA singles match-winner data. This is virtual play: the app never opens an exchange account, places an order or purchases data. No additional API key is used. `KALSHI_TENNIS=1` enables discovery and new entries; the default is off until the operator obtains written authorization covering this use and completes deployment acceptance. Public endpoint access does not grant redistribution rights. A compatible trusted normalized feed remains an alternative.

## Data-use permission is a release blocker

Checked2026-11-14: the [official API introduction](https://docs.kalshi.com/welcome) links API access to the [Developer Agreement v1.1](https://assets.kalshi.com/Kalshi-Developer-Agreement.pdf), also embedded on the [official agreement page](https://kalshi.com/developer-agreement). Section3 limits API usage to a member's own exchange trading. Section3.1 restricts collecting/caching/storing API content for other purposes and requires prior written authorization before sharing it with third parties. Section4.1 also specifies membership/registration responsibilities. The unauthenticated public-data guide establishes technical access, not a license for a separate virtual-sports app.

Betclica's third-party display, stored match/contract data, derived virtual odds and settlement results are not established as permitted by those published terms. **Keep `KALSHI_TENNIS=0` unless Kalshi supplies written authorization or an applicable written grant covering this exact use.** No such authorization is recorded. An operator merely reviewing the terms or adding a key does not resolve this gate. Do not claim that tennis is ready for public use on the strength of public endpoint responses. The adapter remains implemented and tested; permitted production use is unresolved.

The [official API help page](https://help.kalshi.com/en/articles/13823854-kalshi-api) points developers to its Discord `#dev` channel. The operator can use that published route to request the appropriate data-use/licensing contact. A community reply alone is not evidence of authorization from the rights holder. No message has been sent on the user's behalf, no account created and no paid data agreement accepted.

Suggested request for the operator to send:

> I operate Betclica, an invite-only app for friends using virtual EUR, without deposits, withdrawals, redeemable prizes or exchange orders. I would like to display ATP/WTA match schedules/participants and derive virtual decimal odds from native YES offers, cache the match/milestone/contract IDs and original rule text, and use finalized contract results to settle virtual entries. The app does not facilitate Kalshi account creation or trading. Can you provide written authorization covering that third-party display, caching, derived-odds and result/rule use, or identify an existing written grant that covers it? I am only considering a no-cost data option. Please confirm any attribution, retention, request-limit or registration requirements and the scope of permitted use before I enable it.

Retain the provider's response privately and record only its scope/date/reference in project documentation. If permission is unavailable, the all-sport requirement stays open until a permitted source with equally verified winner/retirement/walkover semantics is connected. A licensed normalized feed is an existing integration route, not evidence that such a feed has been obtained. No fallback scraping, fuzzy cross-provider matching or paid purchase is authorized.

Bounded alternative check: [Polymarket Terms of Use](https://polymarket.com/tos), effective2026-08-11, also address API data and written agreements for market-data-distributor uses. No applicable written grant for this app was established in that check, and no replacement adapter is claimed. This is not an exhaustive finding that no permitted free source exists.

## Configuration and diagnostics

Only after written permission covers this use, set `KALSHI_TENNIS=1` and `KALSHI_DAILY_BUDGET=5000` on the matching deployment, alongside the existing football/basketball provider variables. The daily budget is an internal ceiling, not a provider entitlement. Allowed range is 10–20000; at most60% is used for discovery/entry checks, preserving40% for accepted results. Public requests have separate provider limits; 429/503/network failures cause persisted exponential backoff, including Retry-After when supplied. Never raise the cap to bypass source limits.

In **Ver ligações**, inspect the tennis switch, UTC-day request count and current backoff. One refresh reads a bounded three-event page from each tour, alternating which tour gets priority when limits leave capacity for only one. Discovery/results take at most16 native requests and15seconds of the shared40-second refresh deadline; pending results run first. The existing12-minute scheduler/throttle remains. Limited pages and provider coverage can mean some meetings are absent; no complete-tour coverage is promised.

Before valid singles, accumulators, challenges, accepted challenges, pool creation or pool entries, the server checks each relevant native event outside the money transaction. Invalid/overdrawn commands are refused before consuming provider quota. The check reads both individual markets, the exact milestone and live state. A shared10-second observation cache avoids duplicate friend reads; locked execution refuses observations older than30seconds. The per-command deadline is40seconds and48 native requests, so slow or large selections can fail safely. A shared fenced feed lease prevents concurrent refresh/entry workers from losing quota updates; a busy worker yields a retryable response.

Turning off new native entries does not stop polling accepted native liabilities during active refresh/cron. Keep the scheduler and an appropriate result budget until every liability settles or reaches its deadline. A standalone server with no other provider configured still needs an external refresh trigger after disabling tennis; its startup timer is configured from enabled source variables.

## Identity, prices and settlement

- Only `KXATPMATCH`/`KXWTAMATCH`, singles, two distinct native competitor UUIDs, exact event/milestone/live/contract bindings and active binary YES quotes qualify. Competitors are ordered deterministically by UUID. Response/list/player-name order never determines the winning side.
- Start must be more than60seconds ahead and live status must be exactly `not_started`. Both YES asks and available sizes must be positive. Decimal odds are the reciprocal YES price, rounded down to two decimals, and are locked as displayed. These are virtual odds derived from prediction-market offers, without exchange fees or any promise of execution/liquidity for real wagers.
- Quote observations are timestamped from the beginning of the read, never from non-trading `updated_time`. Explicit HTTP cache Age over30seconds is rejected. Recent HTTP/live responses can still lag real play; the confirmation explains this limitation. No native delayed-state or real-time guarantee is claimed.
- Accepted event/milestone/player/contract IDs and rule fingerprints stay immutable. Changed identities/rules invalidate new entries instead of changing a pending ticket's settlement target. Accepted sportsbook legs also retain the selected contract/rule fingerprint for export/history.
- Changed prices and unavailable observations persist independently of a rejected money transaction. The client refreshes after a quote/unavailability rejection and requires review of the selection. No automatic new-price submission occurs.
- Durable accepted-operation replay runs before new source/price/season checks, including outages, a disabled new-entry switch and season rollover. Active account identity is still required. Locked checks reject account removal or season change during HTTP preflight.
- Settlement requires both original contracts exactly once, matching participants/rule fingerprints and `finalized` status. Opposite binary yes/1 and no/0 determines the winner, including whatever retirement treatment the accepted contracts specify. Provisional, missing, changed or contradictory data stays pending; no set-score or live-winner inference is used.
- Both finalized no/0 contracts refund. Complementary finalized scalar/fair-price outcomes refund under **Betclica's virtual policy**; this is not a statement about native exchange payouts. Cancellation before start and withdrawal after start can therefore differ. The confirmation surfaces explain retirement/refund treatment and provide expandable original primary/secondary rules for both contracts.
- Each original market is queried independently of current quote discovery. A404 triggers the documented historical market endpoint. Missing/contradictory results remain pending until the existing48-hour deadline frozen at first acceptance. Postponement never extends it.

## Evidence — 2026-11-14

Automated fixtures cover deterministic ATP/WTA identity, quote size/freshness, rules, normal winners, scalar/no-winner refunds, missing/duplicate/contradictory finals, historical fallback, separate budget/backoff/deadline, provider-failure isolation, invalidation and all entry modes. HTTP money cases run on isolated SQLite and disposable Postgres; browser fixtures check the tennis filter and disclosures on the slip, challenge creation/acceptance and pool entry. Browser workflows use a server-only synthetic native transport and verify a mixed accumulator reservation/refund through the actual UI/server; they do not contact Kalshi.

Fresh public reads at17:21UTC confirmed:

- `KXATPMATCH-26NOV15SHEFIL`: both contracts, milestone `7e19e4a8-e91a-48b6-a8b3-1929861962b0`, future schedule, `not_started`, positive quotes and successful four-read preflight.
- `KXWTAMATCH-26NOV14NOSSVI`: same chain with milestone `bc847ef9-bcad-49de-8ac9-79d1975289f2` and successful preflight.
- Finalized pairs for `KXATPMATCH-26NOV13FRIMUS` and `KXWTAMATCH-26NOV13ANDSHN` returned consistent yes/1.0000 and no/0.0000 results.
- Four earlier bounded discovery passes used24 public reads and returned three upcoming ATP and two WTA fixtures without errors. The reviewed two-tour loop at17:35UTC returned all five in one12-read refresh without errors. Public evidence is saved locally under `/tmp/betclica-kalshi-{public,discovery,reviewed-discovery}-proof-20261114.json`; these are observations, not future selectable quotes.

No real account, exchange order, authenticated provider request, production wallet or paid endpoint was involved. Real retirement/walkover/fair-price cancellations have fixture coverage but no newly observed public live example in this continuation. A deployed end-to-end acceptance with an actual upcoming match through final/refund, source data-use permission and real-device acceptance remain operator steps in [LAUNCH.md](LAUNCH.md).

Independent review reproduced and fixed the alternate-tour24-minute refresh gap. A fake-clock regression now verifies both tours atT0/T+12minutes remain fresh atT+15minutes+1ms. All23 focused cases were independently rechecked; no remaining confirmed must-fix was found in the reviewed accounting/auth/replay/freshness/result bindings.

## Official references

- [Public market-data access](https://docs.kalshi.com/getting_started/quick_start_market_data)
- [Event discovery](https://docs.kalshi.com/api-reference/events/get-events.md) and [nested event markets](https://docs.kalshi.com/api-reference/events/get-event.md)
- [Individual market schema](https://docs.kalshi.com/api-reference/market/get-market.md)
- [Milestones](https://docs.kalshi.com/api-reference/milestone/get-milestones.md) and [live data](https://docs.kalshi.com/api-reference/live-data/get-live-data.md)
- [Historical market lookup](https://docs.kalshi.com/api-reference/historical/get-historical-market.md)
- [Public limits and backoff](https://docs.kalshi.com/getting_started/rate_limits.md)
