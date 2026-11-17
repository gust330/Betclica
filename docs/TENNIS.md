# Tennis removed — 2026-11-16

The user removed tennis from Betclica. The native adapter, parser, preflight checks, demo fixtures, betting controls and activation settings are deleted. Former `KALSHI_TENNIS` / `KALSHI_DAILY_BUDGET` settings have no effect. There are no tennis discovery, quote, preflight or result requests, including for accepted historical tickets.

Existing records remain available for history and accounting. No new entry is allowed, including from stale browser tabs. Unresolved real selections retain the existing 48-hour settlement deadline and void/refund exactly once; mixed tickets retain their supported legs. This requires no data deletion, account reset or database migration.

See [HANDOFF.md](HANDOFF.md) for current verification/publication status and [SETUP.md](SETUP.md) for football/basketball setup. The previous native-tennis implementation is preserved in Git history.
