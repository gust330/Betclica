# Back up and recover Betclica

These commands back up the app's Postgres tables, not the provider's whole database. They preserve accounts, virtual wallets, tickets, social pools, seasons, chat, feed budgets, replay protection and authentication rows. In-flight job leases are excluded so a dead worker cannot block recovery. No external provider is contacted.

The snapshot uses one consistent read-only transaction. It contains personal data and authentication material: keep it private, encrypted at rest, outside Git and outside the web server. The default `data/backups/` directory is ignored by Git/Vercel; files are created with owner-only permissions and never overwrite an existing path. Its checksum detects accidental damage; it is not a signature against malicious changes.

## Take a backup

1. In the ignored local `.env`, configure the production `DATABASE_URL` and its `DATABASE_SSL_CA` as already used for migration. Do not print or share them.
2. From the repository, run:

   ```sh
   npm run db:backup
   ```

   Or choose a private destination:

   ```sh
   npm run db:backup -- /private/path/betclica-backup.json
   ```

3. Securely preserve the production `AUTH_SECRET` separately. It is an environment secret, so it is absent from the database backup. Without the same secret, existing sessions and pending email codes will not validate after recovery.
4. Copy the backup to your encrypted backup storage. Choose a retention schedule and enable the database provider's managed recovery features separately. This script does not schedule backups or purchase retention.

## Restore into a separate empty database

1. Keep the source app/database intact. Provision a new Postgres database. Do not point these steps at production or a populated preview.
2. Change only the local ignored `.env` to the **new destination's** `DATABASE_URL` and matching `DATABASE_SSL_CA`. Keep the source credentials securely available for rollback.
3. Initialize the destination:

   ```sh
   npm run db:migrate
   ```

4. Check the backup and destination without changing data:

   ```sh
   npm run db:restore -- /private/path/betclica-backup.json
   ```

   Expect `applied:false` and matching account/group/session counts. `DESTINATION_NOT_EMPTY` means the target has application/authentication/job activity. There is deliberately no force-overwrite option.

5. Apply that same backup:

   ```sh
   npm run db:restore -- /private/path/betclica-backup.json --apply
   ```

   Restore holds short exclusive table locks and commits all tables together. A failed validation/insert rolls the transaction back. It preserves data as of the snapshot, including original session/code expiry; it does not extend expiry or recover later writes.

6. On a separate preview configured with the recovered database, the original `AUTH_SECRET`, and no production scheduler, verify login, group membership, balances, pending/settled tickets, older history and chat. Reconcile account-removal requests and host handovers made **after** the snapshot before exposing the recovery; an older backup can restore an old identity/session. Preserve the private removal register separately and follow [PRIVACY.md](PRIVACY.md). Keep provider budgets intact; do not run multiple independent copies polling the same provider key.
7. For an actual cutover, prevent new writes, take a final source backup and repeat into a fresh empty destination. After verification, switch Vercel Production database variables and redeploy. Check `/healthz`, sign in again if the domain changed, and verify balances. Retain the original database and snapshot until acceptance is complete.

Do not restore an old snapshot over an active database. That would lose later bets/chat and reuse provider credits; the script refuses this operation.

## Verification boundary

`npm run test:postgres` includes a real disposable-Postgres recovery test: exact state/auth preservation, file permissions, dry run, existing-file/occupied-target refusal, and corrupted-backup refusal. These checks do not establish your cloud provider's retention or disaster-recovery service. Run a separate recovery rehearsal before opening beyond a small friend group.
