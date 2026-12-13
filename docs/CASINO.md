# Casino virtual Betclica

The casino is a second environment in the existing application, selected with **Desporto / Casino**. It uses the selected group's virtual-EUR wallet and season. All net results enter the same ranking, with a Casino breakdown; there is no separate deposit, token balance, redemption or real-money wagering.

## Games and public mathematics

The user initially selected **no house edge**, then explicitly requested an actual Crash multiplier starting at zero, accepting that cashout below 1× returns less than the stake. The eight instant-game tables and Crash targets at or above 1× retain 100% mathematical return before final rounding down to cents. Exiting Crash below 1× is a voluntary partial return and does not have 100% expected return. Cent rounding can further reduce actual return on small stakes. A fair table does not guarantee session profit.

| Game | Random experiment | Return including original stake |
| --- | --- | --- |
| Crash v3 | Actual payout starts at 0×. Each cent `n=101..10000` survives an unbiased step with probability `(n-1)/n`; first failure is the hidden crash | Cashout pays the server's current multiplier. Below 1× it returns less than the stake; first possible crash is 1.01×. Targets ≥1× retain exactly `100/n` survival and 100% return before cent rounding. Optional auto target and mandatory 100× cashout. |
| Plinko | Eight independent fair bits | Nine destinations: `8.10,3,1.50,0.75,0.34,0.75,1.50,3,8.10` times stake; binomial weights sum to an expected 1×. |
| Solaris v4 | 6 × 5 grid with up to 5 cascades of 8 or more identical symbols | Add the awards, then apply one multiplier to the whole round. Maximum 300×. |
| Three Stars slots (legacy v1) | Three independent uniform symbols from five | Triples pay `5,10,15,25,40`× by symbol; exactly one pair pays 0.5×; otherwise zero. `(95 + 60×0.5)/125 = 1`. |
| Roulette | Uniform integer 0–36 | Exact number pays 37×; colour/parity pays 37/18× on its 18 non-zero numbers. This differs from house-edge roulette payouts. |
| Dice 100 | Uniform integer 0–9999, shown with two decimals | Strictly below threshold wins `100/threshold`×; thresholds 10,25,50,75,90. |
| Coin | One fair bit | Correct side pays 2×. |
| Wheel | Twelve equally likely sectors | `0,2,0,1,0,3,0,1,0,4,0,1`×; sum is 12. |
| Keno 20 | Five distinct uniform draws from 1–20; player chooses three numbers | Two matches pay 4×; three pay 54×; otherwise zero. `(2040×4 + 136×54)/15504 = 1`. |
| Three Dice | Three independent uniform six-sided dice | Low sum 3–10 or high 11–18 pays 2×; any triple pays 36×. Triples count toward low/high too. |

Stake is integer cents from 1 to 10,000,000. The server computes `floor(stake * numerator / denominator)` with `BigInt`, once. Client-supplied outcomes or payouts are never trusted. No balance, player identity, win/loss history, device speed or animation enters the draw.

## Commit/reveal protocol, version 1

1. `casinoPrepare`, through the authenticated idempotent command route, creates 32 cryptographically secure random bytes encoded as 64 hex characters. The commitment is SHA-256 of that UTF-8 hex string. The round has a unique UUID, actor, group, season and ten-minute expiry. A still-unused commitment is reused rather than silently replaced.
2. The commitment is returned without the secret and is inspectable before playing. Only after receiving it, the browser generates a fresh 32-byte client seed with `crypto.getRandomValues`. A play binds the original round, commitment, game, validated settings and stake.
3. Random words come from `HMAC-SHA256(serverSeedHexString, "betclica-casino:v1:" + roundId + ":" + clientSeedHex + ":" + cursor)`. The cursor starts at zero. Each digest is read as eight unsigned 32-bit big-endian words. For a range `n`, words at or above `floor(2^32/n)*n` are discarded; the accepted word modulo `n` is uniform.
4. For instant games and legacy v1 Crash, the server resolves the public game math, debits the stake, credits the return and stores the revealed proof in one existing database transaction. A future commitment is prepared for the next round; its seed stays private. SQLite uses its serial transaction queue and Postgres uses the existing `FOR UPDATE` lock.
5. The browser verifies the commitment, submitted inputs, draw and exact cent payout before revealing the result. The receipt can be independently recalculated in the UI or downloaded as JSON and checked with:

```sh
node scripts/verify-casino.mjs round.json
```

This follows the standard server/client seed, nonce and HMAC/cursor architecture described in the [primary implementation reference](https://stake.us/provably-fair/implementation), read on 2026-11-17. The games and unbiased integer mapping are original Betclica code, with no third-party game feed or copied commercial assets. It is not a claim of laboratory certification. A proof checks consistency of the committed inputs, result and rules; it cannot independently certify service availability or the operator's deployment.

`public/casino-rules.js` is the public versioned mapping; `public/casino-verify.js` reproduces proofs using Web Crypto. `src/casino.js` is the server-only entropy/commitment layer. Future rule changes must preserve old version verification rather than silently changing the meaning of existing receipts.

## Solaris, version 4

New slot commands send `game: "slots"` and `rulesVersion: 4`. The draw uses the `betclica-casino:v4:` HMAC domain. A missing version on an instant game continues to select v1 for older clients. Existing receipts retain their original game and algorithm.

[The shared resolver](../public/solaris.js) draws the number of paying cascades first, then a single multiplier for nonempty wins and one uniformly selected symbol per cascade. The grid visualises this drawn sequence. The cells are dependent. Each clear removes 8–11 matching pieces. Survivors keep their order in each column. Each refill caps the count of every other symbol at seven. The last grid has no paying match. The browser independently reproduces all grids and verifies the payout before playback.

The expected cascade count is 0.625. The expected multiplier conditional on at least one clear is 1.6. The mean award per clear is 1×. Their product is 1 before the final cent rounding. The largest possible return is 5 × 2.4 × 25 = 300 times the stake. All amounts use virtual euros.

## Zero-based Crash, version 3

After a specific clarification, the user selected an actual 0.00× payout start. New clients explicitly send `rulesVersion:3` with `casinoCrashStart`; the receipt and HMAC domain are v3. The clock is `floor(100*(exp(elapsedMs/6000)-1))` hundredths, capped at 10000, with integer-time boundary correction. Entry is reserved before a 1200ms launch allowance; manual requests before the scheduled launch reject without another debit. The multiplier then rises from zero. A 0.50× exit returns half the stake before rounding; exiting at zero returns zero. The live cashout amount, on-stage message and rules disclose this partial-return region.

The committed survival ladder and its first possible failure at 1.01× are unchanged. Thus there is no crash risk before 1×, and early sub-1× exits deliberately sacrifice part of the stake. Targets at/above 1× keep the original 100% theoretical return before cent rounding. Automatic presets remain above 1×. A crash before cashout pays zero and loses exactly that round's stake; the rest of the wallet is untouched.

New v3 clients, older live v2 clients and legacy v1 proofs can coexist. Missing `rulesVersion` negotiates v2 for old tabs; v2 keeps its old 1× clock/pre-launch refund. The verifier binds an explicitly requested version and reproduces all three receipt versions. Running rounds are never reinterpreted when the app updates.

The graph starts at its actual origin and keeps the recorded endpoint on settlement. Both live versions animate only through the last server-confirmed running time, using a monotonic browser clock for interpolation without predicting beyond that horizon. Lightweight private reads run 250ms after each response; they skip the full dashboard snapshot while running and never call a sports provider. Delayed or lost replies hold the last confirmed value and show a waiting status rather than inventing higher multipliers. Running snapshots cap their confirmed time before the actual crash/automatic deadline if response construction crosses it; they never expose a future deadline or seed.

Pressing cashout pins the requested amount and disables repeated presses; the graph keeps following confirmed running updates while the request is pending. The server still decides payment under the money lock; the last confirmed display is not a reserved payout. Sending only a browser-reported win/loss or multiplier would permit forged payouts, so manual confirmation still has network/processing latency. For an open round, the server timestamps the complete command on receipt, before waiting for authentication, rate checks or the wallet lock. Arrival at or after the real crash loses. A transaction that finds an already settled round returns its immutable receipt. Automatic targets avoid manual request latency. Failed/lost replies recover the authoritative receipt; accepted commands cannot credit twice.

After a successful live cashout receipt verifies, its revealed committed point drives the remainder of the curve entirely locally. The payout is already final: a gold marker shows the accepted exit, the running number continues, and the endpoint compares the exit with the actual crash (or 100× safety cap). This continuation makes no round requests or wallet commands, cannot cash out again and never changes the proof or return. It follows the original deterministic clock from the confirmed exit, resuming elapsed time across view remounts; it is a presentation of the settled round, not a new wager or promise of missed profit. “Ver desfecho” reveals the endpoint immediately. Reduced motion retains the progressing number and fixed return with a stationary curve until the endpoint. A paid round's final crash colors only the graph coral and keeps its confirmed return visible; an actual losing round retains explicit full-stake-loss copy.

## Live transport and recovery

New clients open a same-origin, session-authenticated WebSocket at `/api/casino/live?group=...&id=...`, bound to one owned Crash round. Confirmed updates arrive from server reads every 150ms after the preceding read; this is a per-connection database read loop, not an in-memory global game clock. Hidden points and seeds remain private until settlement. A healthy channel suppresses live HTTP polling. Stale/unavailable channels retain the existing HTTP path and bounded reconnects. A settled push can advance the verified animation during a pending cashout. The command acknowledgement or a fresh HTTP round read supplies the wallet state.

Manual cashout prepares its durable operation envelope while the round runs and sends before pending DOM work. Warm dispatch needs no command hash or full workspace render. Socket messages use the same application authentication, owner, season, rate-limit and atomic operation handling as HTTP. A missing acknowledgement falls back to HTTP with the exact saved operation; it never creates another round or selects a client payout. Adopted unresolved operations survive scope cleanup; disposed asynchronous preparations cannot write or delete metadata after remount. Verified cashout still continues locally to the actual endpoint, and the next entry clears the previous result/continuation so its graph resets green at zero.

`CRASH_REALTIME=0` advertises HTTP-only mode and refuses new channel upgrades; existing money/proof rules and automatic targets are identical. Default is enabled. Connection lifetime is bounded to 45 seconds for the configured 60-second function; reconnect reauthenticates and reads current database state. Native Vercel endpoint/region acceptance remains deployment work. See [latency analysis and metrics](CRASH-LATENCY.md) and [deployment handoff](CRASH-DEPLOYMENT-HANDOFF.md).

## Interactive Crash, version 2 (older rounds)

The user explicitly replaced fixed-target-only Crash with a live enter/watch/cash-out flow. The [primary game rules](https://stake.com/casino/games/crash), read 2026-11-17, describe entry before a rising multiplier, manual cashout before the crash and an optional Auto Cashout target. Betclica implements that interaction with its own no-house-edge mathematics, original graphics and private per-player rounds; it does not add a global multiplayer round service, third-party feed or autoplay.

`casinoCrashStart` consumes the prepared commitment and fresh client seed, draws the hidden crash using the `betclica-casino:v2:` HMAC domain and reserves the entry under the existing money lock. The entire 9900-step ladder is consumed even after its first failure, so early failure does not shorten the draw's work and hint at the future outcome. The response conceals the server seed, outcome, crash deadline and future payout. The round begins after 1200ms, allowing its response to arrive. The multiplier clock is `floor(100*exp(elapsedMs/6000))` in hundredths, with explicit integer-millisecond boundary correction, capped at 10000. The current UI applies the bounded confirmed-time interpolation described above to these older live rounds too.

`casinoCrashCashout` resolves an open round under the same transaction lock using the complete request’s server arrival time. Client timestamps, requested multipliers and animation frames do not determine payment. A manual request before the scheduled start returns 1×. At the crash boundary a manual cashout loses; an automatic target strictly below the first failed multiplier cent succeeds at its own scheduled time. The mandatory 100× cap pays if reached. Manual cashout ends that player's round immediately; the proof can then reveal the otherwise private crash point. Network travel and the buffered display can affect the multiplier relative to the screen. An independently reproducible proof verifies the draw, time-rule consistency and payout; it cannot certify when a user physically pressed a button.

No function or database transaction waits for a whole round. Authenticated reads, maintenance and rollover settle due auto-cashouts/losses from their recorded deadline, even after a disconnect; only a short state transaction runs. Running stakes count as reserved assets, not realised losses. Corrections preserve both the live reservation and settled result; rollover waits for live reservations to finish. Only one live round is accepted per actor/group. Accepted command replay, simultaneous cashouts and repeated reads cannot credit twice. Reload resumes the original round, including when its start response was lost. `GET /api/casino/round?live=1&group=...&id=...` omits the full state while running; it never requests a sports source.

Old v1 receipts and accepted old-tab fixed-target commands retain their original inverse-integer rule and HMAC domain. The browser and standalone verifier support both versions. `public/crash-rules.js` owns the v2 settings, draw, clock and settlement rules.

## Game presentation

Eight instant games now animate the process before showing the result: real Plinko path/bounces, Solaris cascades, roulette wheel and counter-rotating ball, a slowing payout wheel, two-sided 3D coin, rolling Dice 100 marker/number, tumbling pip dice and sequential Keno numbers. Keno presentation permutes only the actual five-number set using the round ID; this changes presentation order, never the result or probability. No fabricated near misses are used. Solaris uses a 1.26 second initial drop and 1.14 seconds per cascade in `frontend/solaris.jsx`. The other instant games use `public/casino-motion.js`. They use transform/opacity for travel; functional pip/number updates are bounded. The live Crash graph/clock represents the actual estimated time instead of replaying a settled outcome.

Re-renders resume the elapsed timeline; skipped reveals cannot wager again. “Revelar agora” skips presentation, and reduced motion reveals instant results directly with a gentle status fade. Changing that preference during a reveal ends its travel. Live Crash timing and cashout remain identical under reduced motion, with a stationary graph and current multiplier. The mobile cashout action stays above the shared dock. Solaris has optional sound effects, off by default.

## Accounting, privacy and recovery

Casino play uses the existing group/member/active-season checks and operation IDs. Repeated accepted commands return the original receipt; a new command cannot consume an already-used commitment. No provider API quota is consumed by the casino. Stake and payout entries remain visible in the shared wallet's own ledger, and sports correction replay preserves casino deltas. Unsafe balances are rejected before drawing, regardless of win/loss.

Only the actor receives their round history or seeds. Unplayed, unexpired server seeds never appear in snapshots, exports, prepared-command results or another player's view. `GET /api/casino/round?group=...&id=...` retrieves an owned current/archived receipt after membership checks; it does not poll a sports feed. Unplayed commitments expire without reserving money.

Interrupted play payloads persist locally so recovery cannot silently change the stake or draw. An exact settled receipt is recovered without a second wager. Old-season recovery reads the archived round and leaves the current bankroll untouched. Definitively rejected entries can be prepared again. Seasonal archives retain receipts; account exports include the actor's full rounds. Removed accounts keep anonymous shared accounting under the existing policy.

No autoplay, fabricated near-misses or loss-adaptive odds. Manual Crash timing chooses a return/risk point; it cannot predict the crash or improve the fair table's expected return. Partial returns are labelled as partial returns, not wins. Financial settlement never waits for a presentation animation.
