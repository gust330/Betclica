# Betclica on Vercel

The code supports Vercel Functions and managed Postgres. The React frontend is built as static files. Virtual EUR rules are enforced by the server. The user has deployed https://betclica.vercel.app with Supabase Postgres. This guide also covers a fresh installation; credentialed sign-in/provider acceptance is tracked separately in [READINESS.md](READINESS.md).

## Architecture

- Vercel serves `public/` and routes `/api/*`, `/auth/*` and `/healthz` to `api/handler.js`.
- Functions use pooled Postgres (`DATABASE_URL`); they never create a SQLite file, HTTP listener or background interval. Wallet changes lock and reload durable state in a transaction. Sessions, login codes and rate limits are shared across instances.
- Feed workers use database leases, reserve estimated provider credits before requests and bound each batch to the function duration. Active state requests schedule refresh with Vercel `waitUntil`; results appear on a subsequent poll. No WebSocket server is required for the existing polling chat.
- The first version stores application state in one locked row. This suits a small private group; split state by league before materially increasing concurrent usage. It is not a high-volume sportsbook architecture.

Vercel storage is supplied through a [managed database integration](https://vercel.com/docs/storage), for example Neon Postgres. Google, Resend and sports data remain external integrations with their own credentials and plans.

## Connect and configure

1. Install/connect the **Vercel plugin** from the suggestion in Codex. Its account connection is a user action; a suggestion alone does not install it. The plugin is global and can be reused for future apps.
2. Create a Vercel project named `betclica`, with this directory as the project root. Keep the repository's `vercel.json`: framework **Other**, Node **22.x**, install `npm ci`, build `npm run check:syntax && npm run build`, static output `public`. Deployment is authorized; no Git initialization or push is needed for a direct upload.
3. In the project's Storage/Marketplace, connect a Postgres database in a nearby region and copy its **pooled** connection string to a sensitive `DATABASE_URL` variable. Use a separate database for previews; preview logins and bets must never change production wallets.
4. Set these sensitive production variables:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Managed pooled Postgres URL with provider-required TLS |
   | `DATABASE_SSL_CA` | If the provider requires its own CA: paste its downloaded PEM certificate, including BEGIN/END lines. Literal `\n` is also accepted. |
   | `AUTH_SECRET` | Random stable secret, at least 32 characters; preserve the existing local secret if migrating accounts/data |
   | `CRON_SECRET` | Separate random secret, at least 32 characters |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Existing Google OAuth web client, if used |
   | `RESEND_API_KEY`, `EMAIL_FROM` | Verified email sender, if used |
   | Sports variables | See `.env.example` and [coverage limits](SETUP.md) |

   Vercel supplies its HTTPS deployment domains automatically. **Do not upload the local `.env` or its localhost `PUBLIC_ORIGIN`.** Leave `PUBLIC_ORIGIN` unset initially. If using a custom production domain later, set its exact HTTPS origin in Production only. Preview variables must use the preview database/domain. Do not enable demo mode in production.
5. On this workstation, put the database URL and stable secret in ignored `.env` without printing or committing them. Run:

   ```sh
   npm ci
   npm run db:migrate
   ```

   This creates prefixed tables and an empty real-user state. Re-running preserves existing data. It does not send email or fetch sports data. Schema changes are explicit; cold function starts do not run DDL.

If migration reports `SELF_SIGNED_CERT_IN_CHAIN`, download the root CA certificate from your provider's authenticated dashboard. For Supabase this is in Database settings / SSL Configuration. Set `DATABASE_SSL_CA` to the certificate contents in both local `.env` and Vercel Production variables. Local multiline PEM values must be surrounded by double quotes. Redeploy after changing Vercel variables. This retains certificate and hostname verification; do not disable TLS verification. The Supabase REST URL and API keys are unrelated to this database connection.

## Preserve the existing data

Do this **before opening the cloud app to friends**. Keep the current local application and database as the fallback until cloud verification succeeds.

1. Stop accepting local changes during cutover. Back up `data/bancada.sqlite` consistently and keep `data/auth-secret` private. The importer reads a consistent, read-only SQLite snapshot; it never modifies its source. For a running database with WAL, use a proper SQLite backup instead of copying only the main file.
2. Preserve the old signing secret as cloud `AUTH_SECRET`. Never paste it into chat or logs. Cookies belong to a domain: moving from localhost to Vercel requires a fresh login even when the session rows are imported.
3. With the destination `DATABASE_URL` in `.env`, inspect the import without writing:

   ```sh
   npm run db:import -- data/bancada.sqlite
   ```

4. Check the reported counts, then commit the same snapshot:

   ```sh
   npm run db:import -- data/bancada.sqlite --apply
   ```

   The import transaction preserves accounts, group wallets, bets, pools, challenges, rankings/history, rewards, chat, feed usage and unexpired sessions. Demo data is preserved but demo login stays disabled on Vercel. Old pending email codes/OAuth handshakes and rate-limit rows are not copied; users start a new login. The destination must have no application or authentication activity. An occupied destination or repeated import is refused; no reset/merge option is provided.

5. Preserve the backup after cutover. Configure managed database backups/retention in the provider; choose a plan deliberately. The importer is not an ongoing backup service.

## Deploy and verify

Deploy this directory through the connected Vercel plugin. `.vercelignore` excludes local databases, backups, secrets, screenshots and development directories. No populated environment files should be uploaded. If deploying from Git later, `.gitignore` also excludes those files.

Verify the deployed URL, rather than treating a build as runtime proof:

1. `/healthz` returns HTTP 200 with service `Betclica`.
2. `/api/bootstrap` reports production true and demo false. With no login credentials configured, the UI must honestly show unavailable methods.
3. Configure Google's exact redirect `https://YOUR-DOMAIN/auth/google/callback` and Resend's verified sender. Test two real accounts, a private group/invite, chat and a later login/redeploy. Compare imported balances and history to the source backup.
4. A request to `/api/cron` without the bearer secret returns 401. An authorized run checks pending results/refunds and refreshes configured data. Provider failure returns 503; the app does not expose credentials or raw database errors.
5. Accept real fixture IDs, odds timestamps and score semantics before betting. Then verify one ticket through settlement. Tennis/cup and free-data limitations in [SETUP.md](SETUP.md) still apply; a PropLine key cannot be used as `ODDS_API_KEY`.
6. Test portrait/landscape on actual phones, including the keyboard and dock. Chrome desktop emulation is not iPhone/Safari proof.

## Refresh scheduling and limits

The included daily cron runs in the `03:00–03:59 UTC` window on Vercel Hobby; minute-level timing is not guaranteed. Hobby cron only permits daily jobs, so this alone cannot keep odds current every 15 minutes. Active users trigger a refresh at most every 12 minutes; prices expire after 15 minutes and old markets refuse new bets. Without users or a frequent scheduler, results/refunds wait for the next invocation.

For unattended updates, use either a plan allowing frequent cron (change `schedule` to `*/12 * * * *`), or an external scheduler calling `GET https://YOUR-DOMAIN/api/cron` every 12 minutes with `Authorization: Bearer CRON_SECRET`. Keep that secret in the scheduler's secret store. Retries/concurrent calls are lease-protected. Cloud previews must not schedule against production data. Do not increase provider budgets or buy plans implicitly.

Official limits and behavior: [Vercel cron pricing](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing), [cron security](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs), [function continuation](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package), [request headers](https://vercel.com/docs/headers/request-headers).

## Local verification

```sh
npm run check
npm run test:browser
```

`npm run test:postgres` additionally requires a **disposable local Postgres database** in `TEST_DATABASE_URL`, on localhost with a database name ending in `_test`. It replaces only its `betclica_*` test tables. It checks concurrent wallet changes, transaction rollback, one-use login codes, atomic rate limits, leases, cold application instances, function route aliases and SQLite import refusal/preservation. Never point it at user data.

It also tests consistent backups and exact recovery into an empty target. Operator commands `npm run db:backup` and `npm run db:restore -- FILE` are described in [RECOVERY.md](RECOVERY.md); restore is a dry run until `--apply` is explicit. Keep `AUTH_SECRET` separately and rehearse recovery before wider use.

The public deployment health has been checked. Live sign-in, provider settlement and physical-phone acceptance remain separate checks; see [the launch checklist](LAUNCH.md).
