# Betclica — private virtual sportsbook

> Original design-stage decisions. Later the user created GitHub/Vercel production; the delivery-status paragraphs below are historical. Current evidence and remaining work are in [READINESS.md](READINESS.md). The approved visual identity and virtual-EUR rules still apply.

Software / product UI. Name chosen by the user. Portuguese (Portugal), EUR virtual currency, dark charcoal and lime. References are the four screenshots supplied in the conversation, never embedded as the app itself.

## Agreed product
Private groups with separate wallets and host-defined seasons. Sportsbook singles/accumulators, equal-stake challenges, proportional single-event pools, equal-entry matchday pools. Main ranking is net profit across all modes, with breakdown. Real fixtures only where automatic settlement is available. Pre-match entry. Group chat, receipt sharing, replies, reactions. Prestige rewards and equal sportsbook promotions. Late joiners receive the initial bankroll. Host defines rescue rules. Mid-season changes require more than half of eligible voters within 48h.

## Implementation sequence
1. Build an executable local application with Node 22's HTTP/SQLite and browser-native modules: no dependency install, no unrelated checkout changes. Persist mutations atomically, validate all stakes and outcomes on the server, test payout and accounting rules before UI integration.
2. Create the reference-led responsive app: sport/date filters, paired club panels with floating match capsule, wallet, separate odds cells, avatar ranking rows, glass bottom navigation, expandable betting drawer, chat and season settings. Demo data is explicitly labeled and isolated from live-provider data.
3. Add server-only provider ingestion and automated winner settlement; unavailable coverage remains disabled. Auth/provider credentials are not invented; production account connection is a separate operational requirement. Demo profiles are explicitly simulation, never presented as authenticated friends.
4. Run money/security boundary tests, HTTP tests and browser checks, inspect screenshots at 390 and 1440 plus narrow/tablet overflow. Document exact limitations.

## Rules selected for the first local build
Integer cents; decimal odds locked at placement; payout includes original stake; rounding once at payout. One selection per event in accumulators. Void legs price at 1.00. Challenges refund both on draws unless a precise opposing outcome was agreed; unaccepted invitations reserve creator funds and refund on expiry/cancellation. Pools with no winner refund; proportional pennies distributed deterministically. Matchday tickets: one correct pick per event, ties share prize, void events excluded; all-void tickets refund. Season finalization waits for outstanding liabilities. Outstanding stakes count as assets for profit. Rescue grants excluded from profit. Boosts increase profit only, capped stake, same terms for everyone. Settlement disputes with no independent electorate remain pending; no host override.

## Visual system
Smoked olive charcoal, warm off-white, restrained acid lime. Manrope for UI; Barlow Condensed for sports headings. 8px rhythm, 24–32px card radius, 44px minimum targets, 4.5:1 body text contrast. Header identity/wallet from reference 2; sport pills/date strip/stacked fixtures from reference 1; two team panels and overlapping capsule from reference 3; rank/avatar/profit zones from reference 4. Per the user's 2026-11-14 request, verified local club logos replace team initials in featured games, fixtures and event-detail cards. Team names remain visible; unavailable artwork and individual tennis players use the existing sport icon. Source provenance and refresh instructions are in [ASSETS.md](ASSETS.md).

Glass belongs to navigation and drawers, not behind dense figures. Press feedback 120ms; small state changes 160–180ms ease-out; drawer 260ms cubic-bezier(.32,.72,0,1); no financial number count-up. Reduced motion removes translation; reduced transparency gives opaque surfaces. Native dialogs provide focus containment and Escape behavior. No autoplay, decorative 3D or scroll-jacking.

The mobile motion refinement retains navigation nodes, moves the dock's lime selection window with its dark labels, and adds symmetric native-dialog exits. Keyboard actions remain immediate; reduced motion retains gentle opacity feedback. Implementation decisions and acceptance limits are in [MOTION.md](MOTION.md).

## Delivery boundaries
Local development authorized. No commit, push, publication or service restart authorized. Sample identities and fixtures are demonstration data. Real-user authentication, email delivery, deployment, and credentialed sports-feed acceptance must be documented truthfully if unavailable.

## Full implementation follow-through
The full plan was implemented using the existing stack; see `docs/superpowers/plans/2026-11-12-full-app.md` and `docs/VERIFICATION.md`. Accounts/invitations/seasons, archives/prestige, full markets, promotions/corrections and provider orchestration now exist. Operational credentials and real coverage acceptance remain external prerequisites. The settlement policy defaults to voiding unresolved real matches48h after the original accepted schedule; result-polling has a reserved budget and price/result coverage fails closed. No production publication was requested.

## Casino extension — 2026-11-17

Casino extends this identity with the same shared group, wallet, ranking and navigation. The inline catalogue/game views keep Manrope, Barlow Condensed and the charcoal/lime shell; scoped coral, gold, mint, blue and rose identify games. Original SVG game diagrams, opaque bordered stages and explicit entry/return copy carry the extension. The implemented local values, responsive composition, focus/scroll ownership and result/proof interactions are recorded in [CASINO-DESIGN.md](CASINO-DESIGN.md); `public/style.css` remains the shared primitive source. The approved payout constraint is no house edge and 100% theoretical return before rounding down to cents, with virtual money only. This addition preserves the historical decisions and delivery notes above.
