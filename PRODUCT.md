# Betclica

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users and purpose

Friends in private invited groups play with virtual euros, share a group season and compare net profit. No deposits, withdrawals or redeemable prizes. Each group has its own wallet and host-defined season.

## Capabilities and constraints

Existing sports singles, parlays, friend challenges, pools, group chat, account removal, archives and rankings remain supported. The user requested a new casino environment with a clear switcher, a broad selection of simple luck games, shared group money and ranking, and outcomes that are not rigged. Crash, slots and Plinko are named examples. The current stack is Node 22, browser-native modules, SQLite locally and transactional Postgres in production.

Server validation and integer-cent accounting are authoritative. Accepted commands are idempotent and scoped to actor, group and season. Private histories stay private. Casino randomness must be cryptographic, committed before client entropy and reproducible from a revealed proof. No player balance, history or identity may adapt outcomes. No autoplay or payment integration is requested.

## Existing brand commitments

Portuguese (Portugal), Betclica identity, charcoal/lime UI and existing local assets. The casino extends the existing app rather than replacing sports.

## Casino payout decision

The user chose no house edge: public tables with 100% theoretical return before cent rounding. Results must not adapt to player balance or history. Changes remain local until publication is requested.
