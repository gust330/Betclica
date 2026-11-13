# Betclica

Betclica is a private sports league for friends, with virtual euro wallets, match predictions, shared pools, rankings and chat. It runs as a small Node.js app locally or as a Vercel app backed by Postgres. No deposits, withdrawals or real-money prizes.

**Status:** early, privately developed project. Vercel support is in the code; a public deployment and live provider accounts have not been verified. No licence file is currently included, so the project is not offered under an open-source licence.

## Try it locally

Requires Node.js 22.13 or newer.

```sh
git clone <repository-url>
cd Betclica
npm ci
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) and choose **Experimentar a demonstração**. The demo uses sample fixtures. Real leagues need sign-in and a supported sports data feed.

## What’s different

Betclica is built around a private friend group rather than a public sportsbook: members share a virtual bankroll, place individual picks, challenge one another or enter group pools, then follow profit rankings and discuss tickets in the same app. The local version uses SQLite; Vercel uses managed Postgres so accounts and balances persist across function instances. It is a small self-hostable app, not a real-money betting service or high-volume sportsbook.

## Features

- Football, basketball and tennis markets when the configured provider supports them.
- Singles and accumulators, friend challenges, single-match pools and matchday pools.
- Virtual EUR wallets, exact-cent settlement, profit rankings, rewards, seasons and group chat.
- Email-code or Google sign-in integrations and private, invite-based leagues.
- Mobile layout with a horizontal dock, portrait and landscape support, and reduced-motion settings.

Live sports coverage depends on provider credentials and supported score data. The built-in Odds API adapter covers selected football and basketball leagues; tennis and some cup competitions require a compatible normalized feed. See [coverage and account setup](docs/SETUP.md).

## Status and licence

This is an early, privately developed project. Vercel support is implemented, but a public deployment and live provider accounts have not been verified. There is no licence file; the project is not offered under an open-source licence.

## Vercel setup

The frontend is served from `public/`; `api/handler.js` handles requests, and managed Postgres stores cloud data. To configure secrets, create the database, and safely import existing SQLite data, follow the [Vercel deployment guide](docs/VERCEL.md). Keep a backup and use the documented dry run before importing.

## Documentation and verification

```sh
npm run check
npm run test:browser
```

Browser checks require `/usr/bin/google-chrome`. Postgres integration checks are separate; they require a disposable local test database. See [verification notes](docs/VERIFICATION.md).
