# Connecting Betclica

For Vercel hosting, start with [the deployment guide](VERCEL.md). The application and cloud adaptation are implemented locally. External credentials and provider coverage are operational prerequisites, not generated test results. No real email or paid API calls were made during implementation.

## Start locally

Node >=22.13. Run `npm ci` first. Copy `.env.example` to `.env`, edit only your local copy, and run `npm start` in `/home/gustavo/Documents/Projects/Betclica`. The start script loads `.env`. Open `http://127.0.0.1:4173`. The first page offers configured login methods and an explicit demo entry. Never enable `BETCLICA_AUTO_DEMO` on a shared server; it exists only for compatibility and tests do not rely on it.

SQLite is stored in `data/bancada.sqlite`; its internal name is retained for migration compatibility. Existing demo wallets/tickets are preserved. The database now also persists hashed session tokens and hashed, expiring email challenges. Local signing material is generated at `data/auth-secret` with mode 0600. Back up the complete data directory while the server is stopped, including the SQLite database and signing material; never publish it. Run one Node server per database. Wallet mutations now reload state inside a transaction. Keep SQLite local and single-process; cloud functions require Postgres.

## Accounts

**Google:** create an OAuth web client in Google Cloud, configure consent and permitted accounts, and register the exact redirect `${PUBLIC_ORIGIN}/auth/google/callback`. Supply `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The server uses authorization code + PKCE, state and nonce; validates the signed ID token against Google's keys, issuer, audience, expiry and verified email. An existing non-Gmail/non-hosted Google email account must use email login to avoid unsafe automatic linking.

**Email:** configure a verified Resend sender, then set `RESEND_API_KEY` and `EMAIL_FROM`. The app sends a six-digit one-use code, valid 10 minutes, with five attempts, resend throttling, and IP limits. It never displays or logs a real code. Delivery failures show an error instead of claiming success.

Sessions survive restart, expire after 30 days (demo: one day), rotate on login, and are revoked by logout. Demo identity switching is unavailable to real sessions and in production. Neither Google nor Resend credentialed acceptance has been run in this workspace.

Official documentation consulted: [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) and [Resend email API](https://resend.com/docs/api-reference/emails/send-email).

## Sports data and free-tier limits

For the current zero-price provider shortlist, live reachability evidence and remaining acceptance work, see [free sports data research](SPORTS-DATA.md). PropLine is now supported through a separate adapter; see [PropLine configuration and provider combinations](PROPLINE.md). Live key/coverage acceptance remains pending.

Set `ODDS_API_KEY` for the built-in [The Odds API v4](https://the-odds-api.com/liveapi/guides/v4/) adapter. Choose only entries in `ODDS_LEAGUES` in `src/feed.js`: Portuguese, English, Spanish, German, Italian and French league football, NBA and EuroLeague. Coverage still depends on your provider subscription; a league is not made available unless its scores endpoint succeeds. Football cup results are excluded from this older Odds API adapter. PropLine now supports the UEFA competitions with independent90-minute verification; see [the competition list and configuration](PROPLINE.md). Tennis odds alone do not prove automatic score coverage; the built-in adapter deliberately excludes tennis.

Calls stay on the server and use the supported `x-api-key` header. Current fixtures, bookmaker odds, totals/half-point handicaps and final scores are normalized before becoming selectable. Prices older than 15 minutes disable entry. Duplicate selections from the same event are not allowed in accumulators. Quarter-point Asian lines are excluded. Provider changes to already-settled scores are surfaced for independent correction votes rather than silently rewriting balances.

The default budget is **450 estimated monthly credits**, not a claim about your subscription. 60% is allocated to new odds; the remainder is reserved for accepted-bet results. Results polling occurs after a match has been underway for two hours and at most once per league per hour. A small free allowance cannot sustain all leagues at frequent intervals for a whole month: new odds eventually pause and stale markets close. Increasing the configured allowance can incur your provider's plan costs; the app does not purchase a plan.

**Settlement timeout:** after 48 hours from the scheduled start recorded when its first entry is accepted without a result, a real event is voided. This is shown before confirming a ticket and prevents wallet funds being stranded by outages or quota exhaustion. Void accumulator legs become 1.00; challenges refund; pool rules handle void fixtures. Scores arriving after automatic void require independent correction governance. Non-void corrections require a score when totals/handicaps depend on it. A correction can make cash negative if earlier winnings were already spent; the debt remains visible and blocks spending.

## Tennis / other supported competitions through a normalized feed

Set a trusted `SPORTS_FEED_URL` (HTTPS) and optional bearer `SPORTS_FEED_TOKEN`. This takes precedence over The Odds API. The endpoint must return the full active catalogue plus results for outstanding matches, including cancellations/retirements as `void`. It must guarantee regulation-time football scores. A provider cannot be considered accepted until real payloads and settlement cases are checked.

```json
{
  "coverage": ["football", "basketball", "tennis"],
  "events": [{
    "id": "provider:stable-event-id",
    "sport": "tennis",
    "league": "ATP",
    "home": "Player A",
    "away": "Player B",
    "start": 1800000000000,
    "updated": 1799999700000,
    "outcomes": {"home": 1.85, "away": 2.1},
    "marketInfo": {}
  }],
  "results": [{"event": "provider:completed-event-id", "winner": "home", "home": 2, "away": 0}]
}
```

Timestamps are integer UTC epoch milliseconds. IDs use letters/digits/colon/underscore/dot/hyphen. Coverage contains only sports for which the endpoint supplies automatic results. Winner is `home`, `away`, `draw` (football only), or `void`. Tennis supports match winner only; retirement/walkover uses `void`. For basketball/football totals and handicaps, an additional outcome key such as `total:over:2.5` has corresponding `marketInfo` `{ "kind": "total", "side": "over", "point": 2.5 }`; a spread uses `{ "kind": "spread", "side": "home", "point": -1.5 }`. Lines must be multiples of 0.5; exact-line pushes refund. Scores must agree with the winner.

This is an integration contract, not a claim that a free tennis service is connected. The provider, credentials and coverage must be supplied/validated before real tennis betting is available.

## Hosting

[Vercel deployment and SQLite import](VERCEL.md) is the supported cloud path. The deployed entry point is `api/handler.js`; `src/server.js` remains the standalone local launcher. Production requires a stable `AUTH_SECRET`, managed Postgres `DATABASE_URL`, HTTPS origin and protected `CRON_SECRET`. Demo login is disabled automatically on Vercel.

The user has authorized migration and deployment, but the Vercel plugin/account connection and cloud database are still missing. No public deployment, real Google/email/provider acceptance, or physical-phone acceptance has been completed.

## Command confirmations and season changes

The web client sends the current `/api/state` group's `season` on every `/api/command`, plus an `operation` with a UUIDv4 `id` and integer millisecond `createdAt`. Reuse the complete original payload/envelope after an interrupted response. The server binds the actor and full payload, retains accepted confirmations for24 hours and never runs an accepted operation twice. Conflicting IDs/payloads are refused.

For a new operation, membership and the displayed season are checked against locked current state. A missing/invalid season returns400; a changed season returns409 `season_changed`, with no new entry/debit. An already accepted operation may return its original result after rollover alongside current state. The UI clears stale caches and distinguishes that old confirmation. Do not automatically resubmit an old request into a new season.

Deploy the matching client/server together and reload open tabs after this protocol update. Old tabs receive an instruction to refresh. No account reset or database migration is needed.

## Native tennis alongside football/basketball

Optional `KALSHI_TENNIS=1` adds public ATP/WTA singles without another key. `KALSHI_DAILY_BUDGET=5000` is an internal cap with a40% result reserve, not a provider limit entitlement. Review [native rules, diagnostics and evidence](TENNIS.md) and complete [launch acceptance](LAUNCH.md) before enabling it for friends. The published Kalshi Developer Agreement limits self-service usage to a member's own trading; this app needs written authorization covering its third-party data use. Keep the native switch off until that permission is established. PropLine/Odds API remain the football/basketball source; their tennis endpoints are not used.
