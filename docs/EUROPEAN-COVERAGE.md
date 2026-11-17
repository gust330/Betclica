# European and international coverage within the free budget

Implementation and source research: 2026-11-16. This guide covers demand-driven refresh and the revised European/international profile. Exact release and deployment verification are tracked in the canonical Obsidian project note. Activation changes the competition setting; existing credentials, bookmaker settings and user data are preserved.

## Recommended free source

Keep PropLine for bookmaker odds and game scores. Its [Free plan](https://prop-line.com/pricing) advertises 1,000 requests/day, real-time odds, player markets and game scores. Its [bulk endpoint](https://prop-line.com/docs#odds) returns a whole competition in one request, including requested markets. One call does not cover every European league.

| Source | Verified free allowance | Fit |
| --- | --- | --- |
| [PropLine](https://prop-line.com/pricing) | 1,000 requests/day | Existing adapter, bulk odds and game scores; selected-book coverage must still be verified. |
| [The Odds API](https://the-odds-api.com/) | 500 credits/month | Too small for frequent broad coverage; market/region choices can multiply cost. |
| [API-Football](https://www.api-football.com/pricing) | 100 requests/day | Free seasons are restricted; current-season availability needs verification. |
| [football-data.org](https://www.football-data.org/pricing) | 10 calls/minute, 12 competitions | Delayed free fixtures/scores; odds and detailed statistics are paid add-ons. |

PropLine [terms](https://prop-line.com/terms) allow individual values in an end-user product and prohibit bulk redistribution. No bulk export, paid grading/SGP endpoint, duplicate-account quota evasion, new provider account or credential is added.

## Revised profile

Set `PROPLINE_SPORTS=europe` after publishing the implementation. The server expands it to the following eleven configured competitions. Existing explicit lists and stored identities remain supported.

| Competition | Configuration key | Discovery |
| --- | --- | --- |
| Liga Portugal | `soccer_portugal_primeira_liga` | Regular |
| Premier League | `soccer_epl` | Regular |
| LaLiga | `soccer_spain_la_liga` | Regular |
| Bundesliga | `soccer_germany_bundesliga` | Regular |
| Serie A | `soccer_italy_serie_a` | Regular |
| Ligue 1 | `soccer_france_ligue_one` | Regular |
| UEFA Champions League | `soccer_uefa_champions_league` | Regular |
| UEFA Europa League | `soccer_uefa_europa_league` | Regular |
| NBA | `basketball_nba` | Regular |
| UEFA Euro finals | `soccer_uefa_european_championship` | Provider catalogue must confirm active |
| FIFA World Cup finals | `soccer_fifa_world_cup` | Provider catalogue must confirm active |

Eredivisie and Conference League are excluded from this profile at the user's request. Their existing mappings remain for explicit configurations, older fixtures and accepted result obligations. Qualifiers, women's/club tournaments and outright tournament winners are separate competitions/contracts; they are not silently substituted.

The [official sport-key catalogue](https://the-odds-api.com/sports-odds-data/sports-apis.html) documents the finals keys separately from qualifiers. PropLine documents equivalent aliases in its [List Sports contract](https://prop-line.com/docs). Its authenticated catalogue is still required to confirm actual availability; a public unauthenticated read returned401 and no credential was retrieved.

## Demand-driven refresh

Opening a stale PropLine match sheet automatically requests its competition; a member can also choose **Atualizar cotações**. The authenticated `POST /api/feed/quotes` accepts an existing event and real member's group. It rejects outsiders, demo/closed groups, non-PropLine events, unconfigured competitions, started/final fixtures and expired result contracts before any provider work. Membership/eligibility is rechecked against fresh state under the existing feed lease.

The refresh fetches only the selected league's odds, while due accepted-result obligations still run first. A focused request does not postpone the global result-refresh clock. The same league has a persisted12-minute cooldown shared by all members, including failed attempts and across UTC quota reset. Concurrent requests share the existing lease; duplicate browser requests are coalesced. A source withdrawal closes affected quotes without invalidating other leagues.

Background refresh prioritises already-listed competitions with overdue primary prices. It reads and validates the batch's main odds before optional player/match identity lookups, so a slow enrichment request cannot consume the deadline before Liga Portugal, Champions League or NBA is reached. Optional failures retain validated main prices. Stale match cards expose **Atualizar cotações** directly; that action opens the existing refresh sheet and disappears when primary prices become fresh. The price lifetime, daily budget and result reserve are unchanged.

Validated primary prices publish under the feed lease before optional enrichment finishes. Vercel quote requests opt into the existing background-work mechanism and return promptly with a request ID; older clients retain synchronous responses. A waiting sheet checks passive authenticated state every second for up to 45 seconds, using fresh prices as soon as they appear. These reads do not trigger provider calls. Completed request outcomes, including cooldowns, are recognized even if the job finished before the first response. After another refresh completes, the sheet retries its competition at most once. Longer waits show an explicit retry message instead of indefinite busy.

Saved prices remain selectable immediately, including when older than 15 minutes. They are clearly treated as cached selections: final confirmation refreshes expired selected leagues automatically under the same limits before any money command. Unchanged verified prices submit; changed prices require explicit review with the entered stake preserved. Unavailable quotes leave the selection intact without reserving money. Withdrawn, started, resolved or unsupported events remain unselectable. Pending confirmations recover the original operation before repricing. Source timestamps and the backend's 15-minute acceptance check remain authoritative.

Visible state polls every 15 seconds and on tab resume, including with an open match or betting form. The server's 12-minute cadence and quotas still govern provider calls. Match category/focus, open rules and scroll survive updates; money-form drafts are preserved. Late responses cannot reopen dismissed sheets or overwrite changed context or a newer client state. Early/final batches still share feed validation and cannot pay a ticket twice.

## Request budget and priority

Keep `PROPLINE_DAILY_BUDGET=900`, below the advertised1,000/day account cap. At most540 requests go to discovery;360 remain for accepted results. Initial coverage checks, bulk odds, catalogue, ID crosswalks and player searches all count as discovery. Actual lower quota headers, observed shared-key usage, backoff and deadlines take precedence. Other clients using the same key can exhaust the account independently.

The remaining discovery allowance is paced across the remaining12-minute UTC-day windows. A window's absolute allowance is persisted and shared by background and focused requests: making another request cannot recalculate a new allowance. With an unused900/day budget at midnight, the first window permits five discovery calls. Up to two calls (or half of a smaller allowance) are held for focused reads; background polling cannot spend them first. The existing background rotation remains independent of which league a member opens.

Nine continuously polled competitions would need1,080 odds calls/day at12-minute intervals; eleven would need1,320, before any extras. The free budget cannot keep every competition fresh at all times. Demand-driven priority makes viewed games use available capacity, while idle leagues rotate. An exhausted window returns a retry time; it does not extend quote timestamps, consume the result reserve for discovery, or promise unlimited free freshness.

## Seasonal tournaments and knockout results

The two international finals share one authenticated catalogue read, cached for six hours: normally four catalogue calls/day total while inactive. Failed/malformed reads retry after15minutes/backoff. The cache survives UTC budget reset while still valid.

A unique canonical competition key or exact official finals title (optionally with its year) must identify the provider record. The provider-confirmed native key is retained for requests. Ambiguous, absent, qualifier or outright-only records stay unconfirmed; inactive/unconfirmed tournaments do not receive speculative odds/score discovery calls. An active record joins normal budgeted refresh. Inactivity closes cached open quotes, while accepted results remain eligible for polling regardless of current activation or profile membership. No future tournament calendar is guessed.

Both competitions use independent ESPN regulation verification: `uefa.euro` and `fifa.world`. Live historical reads on2026-11-16 verified Euro final703945 (2024-07-14) as2–1 and World Cup final760517 (2026-07-19), which ended1–0 after extra time, as0–0 after90minutes. Sources:
- [Euro final summary](https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.euro/summary?event=703945)
- [World Cup final summary](https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world/summary?event=760517)

The parser requires exact event/team identities and completed/reconciled timelines. Extra time and shootouts never become90-minute winners. Unknown results remain pending under the existing48-hour refund policy. This is historical parser proof, not current bookmaker coverage or a guarantee of the public ESPN endpoint.

## Activation and verification

After publishing this code, the intended settings are:

```dotenv
PROPLINE_SPORTS=europe
PROPLINE_DAILY_BUDGET=900
```

Keep the current provider key, Bovada selection and expanded-market setting. The server fallback with no explicit sports configuration remains the previous three-competition list; updating code alone does not overwrite existing Vercel variables.

Local checks cover full simulated days, foreground/background limits, healthy/failing leagues, catalogue transitions, inactive accepted-result settlement, source withdrawal, permissions, concurrent reads and placement at the refreshed price. Browser checks cover mobile loading/ready/error states, keyboard focus, retry feedback and dismissed-sheet races. Final results and publication state belong in the Obsidian project note.

Credentialed current coverage and actual added-league quote → virtual ticket → final/cancelled settlement remain acceptance work. Player shots/assists/cards and NBA player contracts are separate unimplemented markets. Domestic cups need their own verified IDs/rules. No live environment, deployment, scheduler or recurring automation has been changed here. Active sessions still drive background refresh; the existing Vercel Hobby cron is daily.
