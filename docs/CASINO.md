# Casino virtual Betclica

The casino is a second environment in the existing application, selected with **Desporto / Casino**. It uses the selected group's virtual-EUR wallet and season. All net results enter the same ranking, with a Casino breakdown; there is no separate deposit, token balance, redemption or real-money wagering.

## Games and public mathematics

The user selected **no house edge**. The tables below have 100% mathematical return before the final payout is rounded down to integer cents. Cent rounding can reduce the realised expected return, particularly on very small stakes. A fair table does not guarantee a profitable session.

| Game | Random experiment | Return including original stake |
| --- | --- | --- |
| Crash | Uniform integer `r` in `[0,999999]`; crash point `floor(100000000/(r+1))` hundredths | Fixed target chosen before play; pays target if reached, otherwise zero. Supported targets exactly divide the sampling domain, so no target has an undisclosed edge. Automatic cashout; timing confers no advantage. |
| Plinko | Eight independent fair bits | Nine destinations: `8.10,3,1.50,0.75,0.34,0.75,1.50,3,8.10` times stake; binomial weights sum to an expected 1×. |
| Three Stars slots | Three independent uniform symbols from five | Triples pay `5,10,15,25,40`× by symbol; exactly one pair pays 0.5×; otherwise zero. `(95 + 60×0.5)/125 = 1`. |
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
4. The server resolves the public game math, debits the stake, credits the return and stores the revealed proof in one existing database transaction. A future commitment is prepared for the next round; its seed stays private. SQLite uses its serial transaction queue and Postgres uses the existing `FOR UPDATE` lock.
5. The browser verifies the commitment, submitted inputs, draw and exact cent payout before revealing the result. The receipt can be independently recalculated in the UI or downloaded as JSON and checked with:

```sh
node scripts/verify-casino.mjs round.json
```

This follows the standard server/client seed, nonce and HMAC/cursor architecture described in the [primary implementation reference](https://stake.us/provably-fair/implementation), read on 2026-11-17. The games and unbiased integer mapping are original Betclica code, with no third-party game feed or copied commercial assets. It is not a claim of laboratory certification. A proof checks consistency of the committed inputs, result and rules; it cannot independently certify service availability or the operator's deployment.

`public/casino-rules.js` is the public versioned mapping; `public/casino-verify.js` reproduces proofs using Web Crypto. `src/casino.js` is the server-only entropy/commitment layer. Future rule changes must preserve old version verification rather than silently changing the meaning of existing receipts.

## Accounting, privacy and recovery

Casino play uses the existing group/member/active-season checks and operation IDs. Repeated accepted commands return the original receipt; a new command cannot consume an already-used commitment. No provider API quota is consumed by the casino. Stake and payout entries remain visible in the shared wallet's own ledger, and sports correction replay preserves casino deltas. Unsafe balances are rejected before drawing, regardless of win/loss.

Only the actor receives their round history or seeds. Unplayed, unexpired server seeds never appear in snapshots, exports, prepared-command results or another player's view. `GET /api/casino/round?group=...&id=...` retrieves an owned current/archived receipt after membership checks; it does not poll a sports feed. Unplayed commitments expire without reserving money.

Interrupted play payloads persist locally so recovery cannot silently change the stake or draw. An exact settled receipt is recovered without a second wager. Old-season recovery reads the archived round and leaves the current bankroll untouched. Definitively rejected entries can be prepared again. Seasonal archives retain receipts; account exports include the actor's full rounds. Removed accounts keep anonymous shared accounting under the existing policy.

No autoplay, fabricated near-misses, loss-adaptive odds or manual timing advantages. Partial returns are labelled as partial returns, not wins. Reduced motion reveals results immediately; animated Plinko follows the actual eight drawn directions. Financial settlement never waits for a visual effect.
