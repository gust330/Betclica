# Remaining launch checks

The production URL is https://betclica.vercel.app/ . Its health/bootstrap endpoints responded successfully on 2026-11-14; Google and sports configuration were present, email was disabled. Those flags do not prove a real login or correct live settlement. Read [READINESS.md](READINESS.md) for the current evidence and remaining implementation gaps.

Readiness application release `1c764c8` is deployed from the reviewed `polish/public-readiness` branch through production `main`. Live client hashes, health/access boundaries and headers were verified. Production Google/feed are configured; email and native tennis are disabled, and the operator has now selected `gustvo.dev@gmail.com` as the public support contact (configured in `vercel.json` and verified in live bootstrap/privacy dialog after deployment). Keep this checklist for the final acceptance stage; no credentials should be sent in chat or committed.

## 1. Verify production configuration

Existing Google, football/basketball and database configuration is already present: preserve it and validate behavior below instead of repeating setup. The public support contact is configured as `gustvo.dev@gmail.com` in the version-controlled Vercel function environment. To change it, update `vercel.json` and redeploy (or deliberately move it to Project Settings and remove the file value). It is a public contact, not a secret. The remaining source action is obtaining written permission covering Kalshi third-party data use before enabling the agreed native tennis coverage. Its published Developer Agreement limits use to a member's own trading and requires prior written authorization for sharing API content. **Keep `KALSHI_TENNIS=0` until this is resolved**; merely reviewing terms or toggling configuration does not establish permitted use. [TENNIS.md](TENNIS.md#data-use-permission-is-a-release-blocker) includes the official sources and a request the operator can send. No new Kalshi key is needed.

In the existing Vercel project's **Settings → Environment Variables**, check Production:

| Variable | Required setting |
| --- | --- |
| `DATABASE_URL` | Existing Supabase pooled Postgres connection string |
| `DATABASE_SSL_CA` | Complete provider root CA PEM, including BEGIN/END lines |
| `AUTH_SECRET` | Existing stable secret of at least32 characters; preserve it across deployments |
| `CRON_SECRET` | Separate random secret, at least32 characters |
| `PUBLIC_ORIGIN` | `https://betclica.vercel.app` if explicitly set; never localhost in Production |
| `SPORTS_PROVIDER` | `propline` for the implemented PropLine adapter |
| `PROPLINE_API_KEY` | Your private PropLine key |
| `PROPLINE_SPORTS` | `soccer_portugal_primeira_liga,soccer_uefa_champions_league,basketball_nba` as an initial selection |
| `PROPLINE_BOOKMAKER` | `betclic_pt`, only if your account supplies this bookmaker |
| `PROPLINE_DAILY_BUDGET` | `900`, or a smaller deliberate budget |
| `KALSHI_TENNIS` | Keep `0` until written authorization covers third-party display/caching/derived odds/results; then enable `1` for acceptance. See [permission blocker](TENNIS.md#data-use-permission-is-a-release-blocker) |
| `KALSHI_DAILY_BUDGET` | `5000` internal cap; preserve the result reserve and obey public-source backoff |
| `SUPPORT_EMAIL` | `gustvo.dev@gmail.com`, selected by the operator and set in `vercel.json` for this deployment |

Leave `SPORTS_FEED_URL` unset when using PropLine: a custom feed takes precedence. Keep an existing `ODDS_API_KEY` while any accepted Odds API tickets remain pending. Do not raise budgets to work around missing coverage. Preview deployments need a separate database and no production scheduler. See [PROPLINE.md](PROPLINE.md) for provider boundaries.

Changing environment variables requires a redeploy. Reload open tabs after deploying the matching client/server; command confirmations now include the displayed season. An old tab is refused safely and must refresh. The readiness changes currently need no new database schema migration, account reset or data import.

## 2. Complete account acceptance

Google is the currently enabled method. In your Google OAuth web client's authorized redirect URIs, include exactly:

```
https://betclica.vercel.app/auth/google/callback
```

Confirm Vercel has both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. If Google's consent app is restricted to test users, add the two acceptance accounts or complete the appropriate publishing setup in your Google account.

Optional email login requires `RESEND_API_KEY` and a verified `EMAIL_FROM`. If email is intentionally disabled, the app displays that fact. To enable it, configure the sender first, redeploy, request a code from the UI and check actual delivery/expiry/single use.

With two separate browser profiles/phones:

1. Sign in with account A. Create a private league and note its initial virtual bankroll.
2. Generate an invite. Sign in as B, open the invite, explicitly confirm joining, and verify the same initial bankroll. Joining again must not grant extra money.
3. Send a message, reply, react, share a ticket and reload both clients. Verify persistence and separation from another private league.
4. Log out and sign in again. After a redeploy, confirm the same account, balance and chat remain.

For an expendable acceptance account, open the profile and **Descarregar os meus dados**. Verify its downloaded JSON contains its complete own history and no other member's email or private picks. Test **Transferir anfitrião** in league rules, then **Eliminar acesso e perfil** with the exact confirmation `ELIMINAR`. The old sessions must stop working, authored chat must become removed placeholders and anonymous accounting must remain consistent for the other member. Test the behavior on a separate preview first; removal is irreversible. See [PRIVACY.md](PRIVACY.md).

## 3. Accept real fixtures, quotes and results

Using a real league, open **Ver ligações → Atualizar dados** as the host, allow the next UI poll, then:

1. Match one upcoming fixture in each configured competition against the provider dashboard: exact participants, start time, bookmaker and quote timestamp.
2. Compare the displayed decimal odds to the provider's American prices. A missing bookmaker/unsupported league must yield no selectable quote. A refresh must not make an old timestamp fresh.
3. Place a small virtual single and accumulator. Confirm one reservation per ticket and review the accepted odds/selection.
4. Observe a completed match through settlement, then compare wallet return, profit ranking and ledger. Verify a cancellation refunds and a postponed/incomplete result stays pending until the stated48-hour void deadline.
5. Before accepting cup extra-time/shootout games, verify that the90-minute score, event IDs and participant IDs match the independent regulation source. The safe failure is a pending result followed by the existing deadline policy, not settlement from the overall qualifier/winner.
6. Check provider quota usage after a day. Failed quotes, missing finals, backoff and exhausted budgets must remain visible without incorrect payouts.

**Native tennis is implemented; written data-use authorization and deployed acceptance remain.** Only after authorization covers this app, use `KALSHI_TENNIS=1` alongside PropLine; no Kalshi key is needed. Check an upcoming ATP and WTA fixture against native participants/start/YES offers, then a virtual single, mixed accumulator, challenge and pool entry. Changed offers must require review; started/illiquid/unavailable matches must reserve nothing. Keep an accepted ticket until both contracts finalize, comparing its wallet/ledger with the native winner. Check a real withdrawal/walkover/cancellation when available: retirement can follow the contract winner, while scalar/fair-price outcomes refund under Betclica policy. Missing/provisional/contradictory results stay pending until the frozen48-hour deadline. Read the rule notice before confirming. In **Ver ligações**, check the UTC budget/backoff. Public ATP/WTA schema/discovery/preflight and normal finalized pairs were checked on2026-11-14; this does not prove your deployment or a future event. See [TENNIS.md](TENNIS.md).

## 4. Schedule refreshes deliberately

The repository's Vercel Hobby cron runs daily. Active use triggers a refresh at most every12 minutes; quotes expire after15 minutes. Daily cron alone cannot keep unattended odds fresh.

For frequent unattended refresh, configure a scheduler calling `GET https://betclica.vercel.app/api/cron` every12 minutes with `Authorization: Bearer CRON_SECRET`, or deliberately choose a Vercel plan/schedule supporting that frequency (`*/12 * * * *`). Store the bearer value in the scheduler's secret store. Do not place it in the URL or logs.

Verify an unauthenticated request returns401, an authorized run succeeds, and the next UI poll shows fresh data. Do not enable a second preview scheduler on the production database/key. No paid plan is purchased by the app.

## 5. Rehearse recovery

Follow [RECOVERY.md](RECOVERY.md): take a private backup, preserve `AUTH_SECRET` separately, restore first into an empty separate database with a dry run, and verify account/balance/history data. Keep the source intact. Configure provider-side backup retention and a private off-machine copy; the app script does not schedule or retain backups automatically.

## 6. Use actual phones before wider invitations

Operator update2026-11-14: **iPhone has not been tested**. Android and two-account acceptance results have not been supplied. Chrome emulation remains separate evidence; do not mark these gates passed.

On iPhone/Safari and Android/Chrome, check portrait and landscape:

1. All four dock destinations and every fixture's market/details button are reachable.
2. Open the keyboard in chat and stake entry. The composer, confirmation button and dock remain usable; inputs do not unexpectedly zoom.
3. Scroll older messages/tickets/wallet entries; react while reading history. Confirm the scroll position and unsent draft remain usable.
4. Test long names, a week of fixtures, an ended season, an empty league, slow/offline connections, an interrupted confirmation and reduced motion.
5. Increase text size and use VoiceOver/TalkBack for navigation, a dialog and a form. Record any remaining issue before inviting a larger group.

## 7. Public-service decisions still required

Before opening beyond the intended private friend groups, monitor the configured support inbox, verify the app's data-use notice against the services you actually configured, choose real backup retention and maintain the private removal register described in [PRIVACY.md](PRIVACY.md). Reconcile later removals before exposing an older recovered snapshot. Account download, host handover and identity/chat removal are implemented; shared accounting and some shared text intentionally remain. Confirm the provider's permitted public-display/use terms for your account. These operational decisions are not established by a green test suite. No deposits, withdrawals, real-money rewards or redeemable prizes belong in this product.
