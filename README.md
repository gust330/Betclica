# Betclica

Betclica is a private sports league for friends, with virtual euro wallets, match predictions, shared pools, rankings and chat. It runs as a small Node.js app locally or as a Vercel app backed by Postgres. No deposits, withdrawals or real-money prizes.

**Status:** early, privately developed project. The deployed health endpoint is verified; live sign-in and sports-provider acceptance remain pending. No licence file is currently included, so the project is not offered under an open-source licence.

## Try it locally

Use Node.js 22.x, version 22.13 or later.

```sh
git clone https://github.com/gust330/Betclica.git
cd Betclica
npm ci
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) and choose **Experimentar a demonstração**. The demo uses sample fixtures. Real leagues need sign-in and a supported sports data feed.

## Frontend

Open the [interactive design system](http://127.0.0.1:4173/design-system.html) after starting the server. See the [visual guidelines](docs/DESIGN.md) and [editable Blender scene](art/solaris/README.md). To try the first redesigned game in a local demo, open [Solaris](http://127.0.0.1:4173/#solaris) and choose **Experimentar Solaris**.

React 19 renders all primary screens, the wallet, the slip and season archives. Browser modules manage the game engines, account forms, market details, native dialogs and network state. The startup and browser test scripts run the esbuild bundle automatically. For development, run `npm run dev` and `npm run dev:ui` in separate terminals, then refresh the page after editing. Generated assets in `public/build/` are ignored by Git.

## What’s different

Betclica is built around a private friend group rather than a public sportsbook: each member receives a virtual bankroll, place individual picks, challenge one another or enter group pools, then follow profit rankings and discuss tickets in the same app. The local version uses SQLite; Vercel uses managed Postgres so accounts and balances persist across function instances. It is a small self-hostable app, not a real-money betting service or high-volume sportsbook.

## Features

- Football and basketball markets when the configured provider supports them.
- Nine verifiable luck games in a separate casino environment, sharing each group's virtual wallet and profit ranking. Public payout tables, zero-based live Crash and downloadable round proofs: [casino rules](docs/CASINO.md).
- Singles and accumulators, friend challenges, single-match pools and matchday pools.
- Virtual EUR wallets, exact-cent settlement, profit rankings, rewards, seasons and group chat.
- Email-code or Google sign-in integrations and private, invite-based leagues.
- Account data download, host handover and identity/chat removal that preserves anonymous shared accounting.
- Mobile layout with a horizontal dock, portrait and landscape support, and reduced-motion settings.

Live sports coverage depends on provider credentials and supported score data. The PropLine and The Odds API adapters cover selected football and basketball leagues; PropLine also supports the UEFA club competitions with verified90-minute settlement. A compatible normalized feed is another option. See [coverage and account setup](docs/SETUP.md).

## Status and licence

This is an early, privately developed project. The deployed health endpoint is verified, while credentialed sign-in and sports-feed acceptance remain pending. There is no licence file; the project is not offered under an open-source licence.

See [PropLine setup, quotas and combining providers](docs/PROPLINE.md).

Ongoing launch work and verified gaps are tracked in the [readiness matrix](docs/READINESS.md). The [launch checklist](docs/LAUNCH.md) collects credential, account, real-result and phone acceptance steps. [Backup and recovery](docs/RECOVERY.md) includes a dry run and refusal to overwrite an occupied database.

## Vercel setup

The frontend is served from `public/`; `api/handler.js` handles HTTP requests, `api/crash-live.js` handles authenticated Crash WebSockets, and managed Postgres stores cloud data. To configure secrets, create the database, and safely import existing SQLite data, follow the [Vercel deployment guide](docs/VERCEL.md). Keep a backup and use the documented dry run before importing.

## Documentation and verification

```sh
npm run check
npm run test:browser
npm run test:crash-browser
```

The focused Crash browser suite checks socket updates/cashout, lost-ack HTTP recovery, unavailable sockets, delayed updates and the next-round green reset. Browser checks use Google Chrome in the default macOS or Linux location. Set `CHROME_PATH` to override the executable. Postgres integration checks are separate; they require a disposable local test database. See [verification notes](docs/VERIFICATION.md).

[Account data and removal](docs/PRIVACY.md) explains what is removed, what accounting remains and why older backups need removal reconciliation.
