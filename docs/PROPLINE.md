# PropLine setup and provider combinations

Implemented 2026-11-14; expanded2026-11-16. Credentialed current coverage/settlement acceptance remains pending. Mocked tests are not a bookmaker-coverage guarantee.

## Activate on Vercel

Add Production environment variables:

```
SPORTS_PROVIDER=propline
PROPLINE_API_KEY=YOUR_PRIVATE_KEY
PROPLINE_SPORTS=europe
PROPLINE_BOOKMAKER=betclic_pt
PROPLINE_DAILY_BUDGET=900
```

Get a free key from https://prop-line.com/ . Keep it server-side. Leave SPORTS_FEED_URL empty: a custom normalized feed takes precedence. Redeploy the latest main commit. DATABASE_URL, DATABASE_SSL_CA, AUTH_SECRET and the canonical PUBLIC_ORIGIN remain required as already configured; Google or email login requires its separate credentials.

The PropLine adapter supports12 competitions (listed below); the older Odds API adapter keeps its narrower allowlist. It requests the named bookmaker only; missing Betclic PT coverage yields no quote rather than an undisclosed bookmaker substitute. It converts American odds to decimal. With `EXTENDED_MARKETS=0` the quote surface remains winner/totals/spreads; staged activation adds supported football team totals, BTTS, double chance, draw-no-bet, correct score, identity-bound scorers and match/team corners, shots and shots-on-target totals. See [MARKETS.md](MARKETS.md) for exact supported families, free result sources and activation/rollback requirements. Periods, suspended markets and unsupported lines remain excluded. Football requires a draw quote. Quotes retain provider timestamps; removed/suspended observed markets are invalidated immediately. A missing/stale quote never becomes fresh just because a refresh ran.

The odds schema omits ESPN fixture IDs. Expanded scorer/stat discovery therefore uses the free `/sports/{sport}/ids` crosswalk, joined by exact event and club IDs and cached within the existing daily budget. No new key is needed. Each selection keeps its own freshness timestamp, so older optional markets do not close fresh ordinary winner quotes. Missing IDs remain a supported reason for withholding a player market, not for inventing a name-based match.

Only final integer-score results and explicit cancellations settle. Postponed, in-progress and expired rows do not constitute a result. Accepted IDs survive observed merged-ID aliases; team IDs/keys preserve accepted home/away orientation. Unknown identity changes remain unresolved rather than assigning another team's win. Existing48-hour unresolved-event rules still apply. Tennis remains disabled pending retirement/cancellation acceptance. UEFA cup finals require independent regulation-time verification as described below. No paid grading endpoints are called.

## Budget and refresh

PropLine advertises 1,000 requests per UTC day, game scores included (https://prop-line.com/pricing). Betclica defaults to900, reserving40% for results. Usage is persisted under the shared database lease before each request; daily quota headers and Retry-After are honored. Bulk calls are per league, not per user or match. With two leagues at12-minute refresh, two requests each is an upper estimate of480/day; three leagues is720/day, excluding other usage, failures and retries. Free allowance is finite and provider policy can change.

Active users trigger refresh at most every12minutes. Vercel Hobby's daily cron does not provide unattended12-minute polling: configure an eligible cron plan or external scheduler with the CRON_SECRET bearer header. Provider failures remain visible; stale odds close. Increasing the app's configured budget does not purchase a plan.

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

## Expanded competitions and readable names — 2026-11-14

All match headings, featured cards, event sheets and search use original competition names, including existing stored API keys. Fixture IDs remain unchanged.

| PropLine key | Display name |
| --- | --- |
| soccer_portugal_primeira_liga | Liga Portugal |
| soccer_epl | Premier League |
| soccer_spain_la_liga | LaLiga |
| soccer_germany_bundesliga | Bundesliga |
| soccer_italy_serie_a | Serie A |
| soccer_france_ligue_one | Ligue 1 |
| soccer_netherlands_eredivisie | Eredivisie |
| soccer_uefa_champions_league | UEFA Champions League |
| soccer_uefa_europa_league | UEFA Europa League |
| soccer_uefa_conference_league | UEFA Conference League |
| soccer_uefa_european_championship | UEFA Euro finals (seasonal) |
| soccer_fifa_world_cup | FIFA World Cup finals (seasonal) |
| basketball_nba | NBA |
| basketball_euroleague | EuroLeague |

The older soccer_uefa_champs_league key remains an alias of soccer_uefa_champions_league. `PROPLINE_SPORTS=europe` expands to six domestic leagues, Champions/Europa, NBA and seasonal men's Euro/World Cup finals; Eredivisie/Conference remain supported for explicit/older configurations. Existing Vercel variables do not change on deployment. Discovery shares a persisted per-window allowance, holding capacity for match-sheet requests; accepted results retain their reserve and priority. Inactive international finals share a six-hour catalogue cache. See [European and international coverage](EUROPEAN-COVERAGE.md) for exact limits, verified historical tournament results, authentication/cooldown rules and activation. Actual selected-book coverage still requires a current authenticated sample.

### UEFA settlement

Three-way football markets remain90minutes plus stoppage time, excluding extra time and shootouts. PropLine's free ScoreOut schema does not provide an explicit90-minute score, despite its paid graded-markets descriptions. Cup finals therefore use the public ESPN summary linked by PropLine's espn_event_id, with exact event and home/away ESPN team-ID checks. A normal completed FT result is accepted. After extra time or penalties, structured non-shootout goal events are grouped by period; the complete goal totals must reconcile with the final match score before periods1–2 are extracted. Unknown IDs/status, missing/inconsistent timelines and outages remain pending under the existing48-hour void policy. Cancellations refund without score enrichment.

The ESPN endpoint has no published compatibility guarantee. Its response was inspected live and the parser verified against Champions League match733620 (PSG–Inter2025final:90-minute5–0) and733606 (Atlético–Real Madrid2025:90-minute1–0 despite Real winning the shootout). This is evidence of those responses, not a service guarantee. Requests cover pending football details and bounded pre-match fixture discovery, are capped locally at100/day, reserve usage before network access, honor429backoff and the function deadline, and use no extra API key. Discovery stops at60/day to preserve result capacity. No raw unverified cup final score is used to pay a ticket. See [MARKETS.md](MARKETS.md#free-scorer-results) for exact fixture/player identity rules, free directory lookups and caching limits.

Source: https://prop-line.com/odds-api/champions-league/totals and https://api.prop-line.com/openapi.json ; public source examples https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/summary?event=733620 and https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/summary?event=733606 .
