# Account data and removal

This describes actual application behavior, not a legal certification. The operator must supply a monitored `SUPPORT_EMAIL`, decide backup retention, and handle requests about other shared content before wider public use.

## User controls

- **Dados e privacidade** is available before sign-in and from the profile. It explains stored identity, sessions, confirmation metadata, email/Google services, Google Fonts requests, private-group visibility and retained records. The operator's configured contact is public; it is not an API key or email delivery credential.
- **Descarregar os meus dados** downloads authenticated JSON: account identity, every current membership, own wallets/tickets/ledger, related challenges, own pool entries and payouts, own archived records, authored messages, reactions, voting eligibility, awards, audit entries and boost usage. No other member's email, Google identity, private pool picks, invite token, auth secret/session/code, provider key or provider budget is exported. Keep downloaded files private.
- **Transferir anfitrião**, in league rules, hands the role to another active member and rotates the invite. It changes no balance or ticket. The existing request replay envelope makes retrying a lost response safe.
- **Eliminar acesso e perfil** requires the exact confirmation `ELIMINAR`. Every shared league must first have another active host. A solo host's league closes and its invitation expires. Demo accounts cannot be removed because they are shared examples.

## What removal changes

The state transaction replaces the account's identity with `Conta eliminada`, a neutral avatar and a deletion timestamp. It removes email, Google subject and other profile fields. Authored messages become `Mensagem removida.` with no receipt/reply/reactions; that account's reactions are removed from other messages. Archived ranking identity and cached message-command responses are scrubbed. SQL sessions and pending email codes for the account are then revoked.

The durable tombstone is the access barrier. Fresh authorization/mutation checks reject deleted accounts even if a cleanup fails, a session was created late, or a request was authenticated before deletion and reaches the state lock afterward. A failed cleanup returns an error; expired auth rows are pruned by maintenance. Signing in again with the same email creates a new account ID, never access to the removed account's wallets.

## What remains, and why

Participant IDs, virtual wallets, stakes, accepted selections, payouts, results and historical electorate/vote evidence remain. Removing these would change other members' winnings or prevent correct result disputes. Pending virtual entries continue to settle into the anonymous wallet; the removed account cannot return to that wallet. Current rankings and new host/voter choices exclude removed accounts. Season rollover waits for *all* outstanding liabilities, including anonymous wallets, before retiring old membership/wallets into the archive.

Shared league/pool titles, proposal reasons, other members' authored mentions, downloaded copies and earlier backups may retain text. There is no automatic financial-history retention deadline in this version. The user dialog states these limits; it does not claim every copy or all personal mentions are erased. The operator handles additional shared-content requests deliberately without deleting accounting evidence.

## Backup and recovery obligations

1. Set a deliberate retention period in the actual backup storage/provider; app code does not enforce the provider's retention.
2. Keep a private register of removal request IDs/timestamps from the app's `audit` entries (`kind: account-removal`), without recording the erased email/name. Preserve it separately from snapshots used for rollback.
3. Prefer a snapshot taken after the latest removal. Do not expose a recovery made from an earlier snapshot until later removal requests and host handovers have been reconciled and verified offline. Restoring an older backup can restore an earlier identity/session; the generic restore script cannot know about requests made after its snapshot.
4. After any recovery, check removed identities remain neutral, old sessions are denied, affected chat is scrubbed and retained wallets still reconcile. See [RECOVERY.md](RECOVERY.md).

No production account, message or backup is removed by automated tests. Boundary checks use temporary SQLite and disposable localhost Postgres; browser removal uses a dedicated fixture account.
