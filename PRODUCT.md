# Betclica

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users and purpose

Friends in private invited groups play with virtual euros, share a group season and compare net profit. No deposits, withdrawals or redeemable prizes. Each group has its own wallet and host-defined season.

## Capabilities and constraints

Existing sports singles, parlays, friend challenges, pools, group chat, account removal, archives and rankings remain supported. The user requested a new casino environment with a clear switcher, a broad selection of simple luck games, shared group money and ranking, and outcomes that are not rigged. Crash, slots and Plinko are named examples. The current stack is Node 22, React 19 with esbuild and browser-native modules, SQLite locally and transactional Postgres in production.

Server validation and integer-cent accounting are authoritative. Accepted commands are idempotent and scoped to actor, group and season. Private histories stay private. Casino randomness must be cryptographic, committed before client entropy and reproducible from a revealed proof. No player balance, history or identity may adapt outcomes. No autoplay or payment integration is requested.

## Existing brand commitments

Portuguese (Portugal), Betclica identity, charcoal/lime UI and existing local assets. The casino extends the existing app rather than replacing sports.

## Casino payout decision

The user chose no house edge: public tables with 100% theoretical return before cent rounding. Results must not adapt to player balance or history. Changes remain local until publication is requested.

## Live Crash and game motion

The user subsequently requested realistic lead-up animations in every game and interactive Crash entry/cashout. Crash v2 uses a hidden committed draw, server-authoritative time, manual cashout, optional automatic target and a mandatory 100× cap. The no-house-edge policy remains; processing/network latency is disclosed. Other games reveal their actual settled outcome through per-game timelines, with a skip action and reduced-motion alternatives. No new publication is implied by this implementation request.

## Zero-based Crash and environment transitions

The user explicitly chose an actual payout multiplier starting at 0.00×, after clarification that cashing out below 1.00× returns less than the stake. New Crash v3 rounds use that clock and show the reduced cashout amount; such early exits are voluntary partial returns, not 100% theoretical-return bets. Instant-game tables and Crash targets from 1× retain their prior fair mathematics before cent rounding. A crash before cashout loses the round's entire stake, not the rest of the group wallet. Old v1/v2 receipts and running rounds keep their original rules. Desporto / Casino transitions use a sliding selector and short content fade, with immediate keyboard and reduced-motion alternatives. These new changes remain local until publication is requested.
