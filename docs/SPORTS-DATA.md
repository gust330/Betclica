> Update2026-11-14: PropLine adapter is implemented and fixture-tested. See [current setup and multi-provider assessment](PROPLINE.md). The research below records the earlier pre-integration state; live credentialed acceptance is still pending.

# Free sports data for Betclica

Research checked 2026-11-12. Recommendation: evaluate **PropLine Free** for the private app. It is a zero-price plan with a quota, not unlimited access. No provider was configured and no application code or database was changed during this research.

## Shortlist

| Source | Free allowance / useful data | Limitation for Betclica |
| --- | --- | --- |
| [PropLine](https://prop-line.com/pricing) | Advertises $0 forever, 1,000 requests/day, odds and game scores. | Requires an email-issued key; authenticated feeds remain unverified here. |
| [football-data.org](https://www.football-data.org/pricing) | Free forever; 10 calls/minute; fixtures, delayed scores and tables. [Coverage](https://www.football-data.org/coverage) includes Primeira Liga. | Football only; odds are a paid add-on. Potential independent results source, with explicit event matching. |
| [The Odds API](https://the-odds-api.com/) | 500 credits/month. | Already targeted by the app, but too small for frequent multi-league polling. Credits are not necessarily requests. |
| [TheSportsDB](https://www.thesportsdb.com/pricing) | $0, 30 requests/minute, limited sports searches. | Live scores are paid; not a complete odds/settlement source. |

## PropLine: evidence and boundaries

- Its [Betclic PT page](https://prop-line.com/odds-api/book/betclic-pt) advertises Portuguese bookmaker prices under `betclic_pt`, covering Primeira Liga and NBA among other competitions. This bookmaker's feed is prematch only; tennis is not listed for it. Signup is advertised without a credit card.
- Direct network request to `https://api.prop-line.com/v1/freshness` returned **HTTP 200**. At `2026-11-12T22:40:36.396418+00:00`, it reported 119 bookmaker entries and `betclic_pt` with `is_stale: false`, 5,133 market rows, 131 active market rows, and latest write about two seconds earlier. This verifies the operational endpoint and its report, not any individual price's accuracy or league coverage.
- Unauthenticated requests to `/v1/sports` and NBA `/scores` returned **HTTP 401**, explicitly requiring an API key. No authenticated odds, scores, quota or signup flow was tested. Initial sandbox DNS failed; these HTTP results came from approved network access.
- [Documentation](https://prop-line.com/docs#authentication) describes server-side `X-API-Key`, daily quota headers, a UTC daily reset, `Retry-After`, bulk odds and a free `/scores?days_from=3` endpoint. Scores use `status`, `home_score`, `away_score`.
- [Tennis documentation](https://prop-line.com/tennis-odds-api) puts odds under `tennis`; graded results/history require a paid tier. Lower-tour matches may have odds without grading. Free automatic tennis settlement is therefore **not established**; distinguish raw scores from paid grading before enabling it.
- [Terms](https://prop-line.com/terms) allow individual values inside an end-user product and prohibit bulk redistribution or a service primarily mirroring its data. Keep the key on the server. A general-purpose public data proxy would need a different licensing assessment.

## Fit with the existing application

`src/feed.js` already validates a normalized feed and maps The Odds API responses. PropLine is **not a configuration-only replacement**: the app hardcodes the other provider's host, monthly credit accounting, result structure and event namespace. PropLine's documentation also describes changing canonical event IDs, bookmaker-specific team spellings and American prices, which require verification and mapping before importing into the app's decimal-price, stable-event model.

For a first free setup, use a few league competitions and prematch entries. A proposed ceiling of three feeds, each fetching bulk odds and scores every 15 minutes, is `3 × 2 × 96 = 576 requests/day`, leaving 424 for discovery, retries and acceptance checks. This assumes each endpoint call costs one daily request; verify account headers. Cache centrally so additional friends do not multiply calls. The existing 15-minute stale-price cutoff also needs headroom around refresh times.

Do not enable tennis or football cups until the actual free responses prove final results, retirement/cancellation rules and regulation-time score semantics. Preserve correction review, locked ticket prices and the existing 48-hour void deadline. Never infer a win from odds disappearing or an expired event.

## Next action

Obtain a **Free** key through [PropLine's Get API Key form](https://prop-line.com/), store it privately, and perform read-only acceptance: discover exact league keys; retrieve odds and a known final score for each selected league; verify price units, timestamps, IDs, outcome names and quota headers. Then adapt the existing feed module and its tests. Do not paste a PropLine key into `ODDS_API_KEY`: that currently sends requests to The Odds API.

No accounts created, subscription purchased, services restarted, tests rerun or deployment performed. This document records a researched candidate with a working public operational endpoint, not an installed live-data integration.
