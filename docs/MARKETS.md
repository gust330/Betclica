# Expanded markets and accumulators

Implemented on 2026-11-16. The user approved the grouped charcoal/lime match sheet, **free sources only**, and publication of the compatible release with new expanded-market entries disabled. `EXTENDED_MARKETS` defaults to0; live-source acceptance is required before activation. Exact publication evidence is recorded in the shared project vault.

## API recommendation

[PropLine](https://prop-line.com/docs) is the existing adapter's best fit for a Betclic-style market catalogue. Its [Free plan](https://prop-line.com/pricing) advertises 1,000 requests/day, ordinary odds and game scores. The catalogue is broader than a winner/draw feed: team totals, both teams to score, double chance, draw-no-bet, correct score, scorer/player props, corners, cards, periods and named combination markets. Availability is specific to bookmaker, competition and event; a catalogue entry is not a live quote.

Example public API shape (authentication stays server-side):

```text
GET https://api.prop-line.com/v1/sports/soccer_epl/odds
    ?bookmakers=betclic_pt
    &markets=h2h,spreads,totals,both_teams_to_score,double_chance,draw_no_bet,correct_score,anytime_goal_scorer,2plus_goals,total_corners,team_corners,total_shots,team_shots,total_shots_on_target,team_shots_on_target
    &includeBookIds=true
```

The adapter requests the selected bookmaker only and displays its identity. The documented `betclic_pt` coverage is primarily pre-match game lines; the platform's full player/other-market catalogue is not guaranteed for Betclic PT. Other documented books have wider prop coverage, but changing `PROPLINE_BOOKMAKER` is deliberate, never an automatic substitute. No configured local PropLine/Odds API/custom feed was present during this implementation, and no authenticated current odds or bookmaker-specific coverage was claimed.

After user-approved Vercel team access on 2026-11-16, metadata-only inspection confirmed that production already has the PropLine key/provider/bookmaker/league/budget variables registered. Their secret values were not retrieved. `EXTENDED_MARKETS` is absent, production remains the calendar release `7e717cd`, and bootstrap reports feed configured. Existing production configuration can be preserved for a separately authorized release; another production key is not needed just to proceed. Variable presence is not proof of key validity, market coverage or final settlement.

The [The Odds API market list](https://the-odds-api.com/sports-odds-data/betting-markets.html) is another catalogue of soccer player/BTTS/correct-score markets, but odds alone do not supply player participation or settlement. Betclica's older adapter remains on its existing main-market path.

## What Betclica implements

| Market | Result rule |
| --- | --- |
| Winner, game over/under, handicap | Existing score-based rules; exact whole lines refund |
| Team over/under | Selected team's regulation score; exact line refunds |
| Both teams score | Both regulation scores greater than zero |
| Double chance | Explicit home-or-draw, away-or-draw, or home-or-away proposition |
| Draw no bet | Selected team wins; a draw refunds |
| Correct score | Exact home/away regulation score |
| Anytime scorer, 2+ scorer | Stable player identity, regulation goals, explicit participation |
| Corners, shots, shots on target — match or team O/U | Exact event/team IDs and explicit regulation box-score counts; exact lines refund |

Cards, first/last scorer, player shots/assists, partial-period markets and arbitrary same-game combinations are **not enabled by this adapter**. The API may quote them; they require their own verified result/rules before accepting a virtual stake. They are not represented by fabricated demonstration prices in a real league. In particular, card weighting, second yellows and bench cards must not be guessed from a raw yellow/red total. Quarter Asian lines remain rejected until split-stake accounting exists.

## Ordinary parlays versus same-game bets

Different games can contribute different supported market types to one accumulator: e.g. a team-total over, a double chance and an anytime scorer. Prices and definitions lock at acceptance; one selection per game remains enforced on the client and server. Void legs drop to 1.00 as before.

For related selections inside one game, multiplying the displayed single prices is wrong. PropLine documents a `/sgp` bookmaker-pricing endpoint, but Free redacts its prices; it is a paid feature. Some books also publish already-priced named combo markets, which would be a single source-priced proposition rather than an arbitrary builder. No paid SGP, grading or bet-placement endpoint is used. A complete free Betclic-style same-game builder is not established by the current sources.

## Free scorer results

Member-triggered match-sheet refresh, the shared request budget and conditional Euro/World Cup finals are described in [European and international coverage](EUROPEAN-COVERAGE.md). Competition expansion does not enable additional player-stat contracts or weaken source-price expiry.

PropLine `/stats` is free but its public `PlayerStatOut` schema has only name, team abbreviation, stat type/value; it does not establish regulation participation or a stable player ID for safe scorer settlement. `/results` grading is paid, so it is not called.

Scorer quotes require a stable `espn:<athlete ID>`, an ESPN event ID, and both stable ESPN club IDs. The public `EventOddsOut` schema does **not** include `espn_event_id`; the adapter joins the free league `/ids` crosswalk by exact provider event ID/observed alias and both ordered club IDs. Known verified identities are reused. Discovery caches the compact league ID map for one hour, shares the existing persisted request budget/backoff and cannot consume the result reserve; merged-result lookups can refresh after one minute. An absent ESPN field on a later ordinary odds response is not an identity contradiction; a supplied conflicting value still suspends the event. Contract source: https://api.prop-line.com/openapi.json .

PropLine documents that ESPN fixture IDs may only be matched during play. For upcoming football within 14 days, missing mappings can use the public ESPN scoreboard: exact competition, ordered canonical club IDs, scheduled status and kickoff within 60 seconds, with exactly one candidate. Conflicting crosswalks never use this fallback. At most two dates per league are read per refresh, with six-hour schedule caching (one hour for empty schedules); discovery stops at 60 of the shared 100 ESPN requests/day to preserve result capacity. Porto–Sporting on 2026-11-29 at 20:30 UTC was verified live as ESPN `401885387`, clubs `437`/`2250`; this verifies the public fixture, not authenticated bookmaker odds.

Missing player IDs can use PropLine's free `/players?search=…&limit=100` directory after the match is identified. A full name must exactly match the provider's canonical name or confirmed `known_names` alias after case/accent/whitespace normalization, with one unique valid ESPN athlete ID. Ambiguous, missing, foreign-sport, truncated or malformed responses stay unavailable; explicit IDs are never overwritten. No fuzzy name or roster guess is used. Lookups share the odds budget/result reserve and backoff, stop at two names per league/four per refresh, and cache successful identities for the UTC day and negative results for one hour (128 entries maximum). Auxiliary failures preserve main quotes and source prices/timestamps. Private coverage diagnostics count missing player and match IDs independently; one quote may lack both. Only anytime/2+ goal scorers are supported player bets.

The bounded public ESPN summary path covers domestic football and player details. It verifies the exact event/teams, completed status, 11 starters per side, unique roster IDs, complete goal totals, individual goal reconciliation and explicit appearance/substitution data. It excludes own goals and shootouts, separates extra-time goals, and refunds an extra-time-only participant for the regulation-only market. Missing/ambiguous evidence stays pending, never zero goals or an automatic loss.

The historical PSG–Inter final `733620` was actually fetched and parsed: regulation 5–0; 45 verified player identities, four scorers, 13 non-players. Source: https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/summary?event=733620 . That proves this response and parser behavior, not current-book quote coverage or an ESPN service guarantee. Source schema/availability may change; the existing 100/day summary budget and backoff remain bounded and persisted before network reads.

The final score and player/stat detail may arrive separately. Pending contracts keep result polling after the match winner is final, even if the bookmaker has withdrawn the board. Missing details void only unresolved legs at the originally frozen 48h deadline. Duplicate delivery does not pay twice. Later observations can add missing fields, but conflicting previously recorded facts become correction evidence. Independent corrections require complete evidence for accepted player/stat contracts and display those facts to voters. No host override is added.

Quote freshness is selection-specific: `quoteUpdated` carries validated source-market timestamps through ingestion, the fixture list, market board and locked placement. A stale optional player/BTTS quote cannot disable a fresh 1/X/2 quote or become fresh because another market updated. The conservative legacy event timestamp stays intact for older handlers. Complete source withdrawal clears per-selection timestamps too. Old stored events without this map retain the existing event-timestamp fallback.

## Free match-stat results

The documented PropLine keys `total_corners`, `team_corners`, `total_shots`, `team_shots`, `total_shots_on_target` and `team_shots_on_target` map to match/team O/U contracts. Quotes require the same stable ESPN event and team identities as the scorer route. Partial periods, suspended/withdrawn quotes and unknown team scope are excluded.

The same bounded ESPN summary supplies `boxscore.teams[].statistics`: `wonCorners`, `totalShots` and `shotsOnTarget`. Counts are joined by exact team ID, must be explicit non-negative integers on both sides, and are accepted only at completed full time under the verified regulation score. Missing or duplicated statistics are omitted rather than treated as zero. Aggregate extra-time/penalty box scores do not prove 90-minute counts and remain pending/refund under the frozen deadline. Player-roster availability is independent: missing player evidence does not erase verified match statistics.

A fresh public historical read on 2026-11-16 actually passed the new parser for event `733620`: PSG–Inter 5–0, corners 4–6, shots 23–8, shots on target 8–2, and 45 verified player records. This establishes that response, not current bookmaker odds or guaranteed ESPN availability. These virtual contracts use the app's disclosed result policy; they are not a claim to reproduce every bookmaker's proprietary grading rules.

## Activation and rollback

1. Publish compatible code with `EXTENDED_MARKETS=0` first. Existing winner/totals/spreads remain available; local demo markets are explicitly synthetic.
2. Let old requests/feed workers drain (production function maximum is 60s; the existing feed lease is 120s). Verify the compatibility release and source setup before activation.
3. Configure a free PropLine key directly in the local environment or Vercel secrets; never send it in chat. Keep `SPORTS_PROVIDER=propline`, a deliberately selected `PROPLINE_BOOKMAKER`, and a bounded league list/budget per [PROPLINE.md](PROPLINE.md). The app does not purchase a plan or change cloud settings automatically.
4. After an actual quote/result acceptance check, set `EXTENDED_MARKETS=1` and redeploy. Real expanded bets require client `marketVersion:1`; older clients get an explicit refresh error instead of betting with an old label. Accepted idempotent retries bypass the new-entry switch.
5. To stop new entries, return the switch to 0. Retain this compatible evaluator and the original result source until accepted contracts settle/void. Do not roll back to the pre-expansion evaluator with expanded contracts outstanding. No database reset/import/schema migration is required.

The match sheet uses native dialog focus/Escape, category buttons, grouped paired odds, clear same-game replacement feedback and a persistent slip action. It preserves selection/focus in place; only “Ver boletim” opens confirmation. The Unslop refinement preserves the established identity and directs attention to readable market rows rather than new decoration (Damir Sokolovsky, https://heydamir.design/unslop, CC BY 4.0).

## Proof and remaining acceptance

In a real league, **Ver ligações → Mercados** shows the bookmaker, the timestamp/leagues of the last odds batch, fresh supported quote counts by category, and whether player quotes were absent, lacked confirmed identities, were stale or had unsupported conditions. It uses the response already fetched: no extra provider request or key disclosure. Counts describe that batch, not guaranteed coverage of every configured league or all future fixtures. The request-usage line helps distinguish a budget pause from absent player coverage. A throttled manual refresh explicitly reports the12-minute interval instead of claiming new data arrived.

Focused engine/feed/parser tests cover identities, scorer/DNP/unknown distinctions, match/team stat orientation, missing versus zero counts, AET exclusion, late enrichment, fixed deadlines, corrections, source withdrawal, quote activation and mixed-market payouts. Real HTTP tests exercise reservation, idempotent replay, same-game rejection, late scorer/stat delivery, DNP refund, old-client refresh and switch-off replay. PostgreSQL tests exercise concurrent mixed-market replay and duplicate late results. Browser workflows cover market categories, stat selections, focus, replacement, mixed slips, unavailable categories and 320/390/1440px containment; captures: `shots/markets-mobile.png`, `shots/markets-desktop.png`.

Live configured-source quote → acceptance → final settlement, physical phone/Safari feel and production activation remain unverified. No production data, existing service, credentials or provider plan was changed.

Final release verification on 2026-11-16: `npm run check` passes syntax and 155 backend/CLI/HTTP cases; `npm run test:browser` passes 49 workflows with zero runtime errors. A pre-release regression verifies stat-only and player result expiry on state reads, including repeated reads refunding once; the engine owns the shared expiry predicate. `tests/postgres.test.js` previously passed two cases against an owned disposable local database, including concurrent mixed scorer/stat parlay replay and duplicate late settlement paying once. Logs: `/tmp/betclica-expanded-release-final-{check,browser}.log`, `/tmp/betclica-expanded-stats-postgres.log`. Mobile/desktop captures were inspected. These are isolated tests, not authenticated bookmaker acceptance.
