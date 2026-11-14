# PropLine setup and provider combinations

Implemented 2026-11-14 from the official https://prop-line.com/docs contract. Credentialed live acceptance remains pending: no PropLine key is configured in this workspace. Mocked tests are not a coverage guarantee.

## Activate on Vercel

Add Production environment variables:

```
SPORTS_PROVIDER=propline
PROPLINE_API_KEY=YOUR_PRIVATE_KEY
PROPLINE_SPORTS=soccer_portugal_primeira_liga,basketball_nba
PROPLINE_BOOKMAKER=betclic_pt
PROPLINE_DAILY_BUDGET=900
```

Get a free key from https://prop-line.com/ . Keep it server-side. Leave SPORTS_FEED_URL empty: a custom normalized feed takes precedence. Redeploy the latest main commit. DATABASE_URL, DATABASE_SSL_CA, AUTH_SECRET and the canonical PUBLIC_ORIGIN remain required as already configured; Google or email login requires its separate credentials.

The adapter supports the same selected football/basketball league allowlist as the existing Odds API adapter (up to three configured leagues). It requests the named bookmaker only; missing Betclic PT coverage yields no quote rather than an undisclosed bookmaker substitute. It converts American odds to decimal, accepts full-game main markets only, and rejects team totals, periods, suspended markets and unsupported lines. Football requires a draw quote. Quotes retain provider timestamps; removed/suspended observed markets are invalidated immediately. A missing/stale quote never becomes fresh just because a refresh ran.

Only final integer-score results and explicit cancellations settle. Postponed, in-progress and expired rows do not constitute a result. Accepted IDs survive observed merged-ID aliases; team IDs/keys preserve accepted home/away orientation. Unknown identity changes remain unresolved rather than assigning another team's win. Existing48-hour unresolved-event rules still apply. Tennis/cups remain disabled pending retirement/cancellation and regulation-time acceptance. No paid grading endpoints are called.

## Budget and refresh

PropLine advertises 1,000 requests per UTC day, game scores included (https://prop-line.com/pricing). Betclica defaults to900, reserving40% for results. Usage is persisted under the shared database lease before each request; daily quota headers and Retry-After are honored. Bulk calls are per league, not per user or match. With two leagues at15-minute refresh, two requests each is an upper estimate of384/day; three leagues is576/day, excluding other usage, failures and retries. Free allowance is finite and provider policy can change.

Active users trigger refresh at most every15minutes. Vercel Hobby's daily cron does not provide unattended15-minute polling: configure an eligible cron plan or external scheduler with the CRON_SECRET bearer header. Provider failures remain visible; stale odds close. Increasing the app's configured budget does not purchase a plan.

## Can multiple APIs increase free coverage?

Yes, if each source is used within its published plan and product-use terms. Quotas are independent and have different units/reset windows. Combining different providers is different from rotating duplicate accounts/keys to evade a provider limit; do not do the latter.

| Combination | Value | Current support |
| --- | --- | --- |
| PropLine + The Odds API | Daily primary supply plus a separate monthly source | Both selectable. Old Odds API tickets continue result polling first if ODDS_API_KEY is retained. No automatic source switch for new matches. |
| PropLine + football-data.org | Separate fixtures/delayed football scores; can reduce result workload | Research only. Needs explicit fixture-ID mapping and score semantics; no adapter is implemented. Odds are a paid add-on. |
| More odds providers | Potentially disjoint leagues or emergency coverage | Requires independent adapters, budgets, event IDs and licensed use; not a shared unlimited quota. |

The safest future expansion is to assign disjoint leagues to providers, with one authoritative result source per accepted event. A general fallback would need verified event/participant/market matching; names/start times alone are insufficient. Never change accepted prices or silently replace an accepted event's settlement provider.

When switching from The Odds API to PropLine, keep ODDS_API_KEY until all old tickets settle. Legacy results are requested before new quotes and successful legacy results survive a failing or malformed PropLine response. A switch back while PropLine bets remain pending is refused; wait for settlement. Different providers' event namespaces stay separate. Custom normalized-feed changes also need a deliberate cutover.

Sources: https://prop-line.com/docs , https://prop-line.com/pricing , https://prop-line.com/terms , https://www.football-data.org/pricing , https://the-odds-api.com/ , https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing . No unlimited-free, complete-tennis or production-ready claim is made.

## First live acceptance

After configuring the key: create a real league, open matches and allow a background refresh/next UI poll. Confirm bookmaker/competition, timestamps, decimal price conversion and provider quotas in your account. Try a small virtual ticket and verify a final result and cancelled fixture. Check postponed/unresolved behavior before inviting wider use. If unavailable, verify your key's selected-league and bookmaker coverage; do not raise budget or add bookmakers blindly.
