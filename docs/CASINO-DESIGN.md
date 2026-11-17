# Casino surface direction

## Overview

Mode: Operate with an experience-led game canvas. This is an ordinary extension of the incumbent [design system](DESIGN.md), not a replacement identity. Retain the shared Betclica header, group context, wallet, ranking, navigation and mobile dock. Portuguese (Portugal), virtual EUR and the no-house-edge decision come from [PRODUCT.md](../PRODUCT.md).

The implemented surface has a searchable nine-game catalogue and an inline game view. Covers use original SVG game geometry: curves, pegs, reels, wheels, coins, number grids and dice. They are functional catalogue entries, with visible names and descriptions. There is no borrowed commercial artwork or generic icon-card substitute.

Implementation ownership: `public/style.css` owns the shared visual primitives and shell; `public/app.js` owns the Desporto / Casino environment switch and shared rendering/dialog infrastructure; `public/casino.css` owns the scoped casino presentation; `public/casino-ui.js` owns catalogue state, game forms, result presentation, recovery and proof interactions. `public/casino-motion.js` owns the outcome-bound reveal timelines. `public/casino-rules.js` supplies game names, categories, accents and v1 tables; `public/crash-rules.js` owns live Crash v2 mathematics/time. This document describes those sources; it does not introduce another token system.

## Colors

Shared colors remain the incumbent CSS custom properties, including the olive charcoal background (`--bg: oklch(17% .008 130)`), off-white text (`--ink: oklch(96% .006 110)`) and acid lime action color (`--lime: oklch(91% .18 125)`). Casino forms reuse the shared primary and secondary buttons, inputs and focus styles.

The casino stylesheet adds local values rather than replacing the global palette:

| Local role | Implemented value and use |
| --- | --- |
| Stage / wheel center | `--casino-surface: #191c16`; stage base and wheel center |
| Cover surface | `#191e16`, with a thin olive border (`#333a2a`) |
| Control panel | `#20251b`; opaque surface behind entry and balance |
| Selected category | Off-white (`#e9eddc`) with dark text (`#15190f`) |
| Selected environment | Lime (`#bbf64d`) with dark text (`#10140b`) |

The scoped `--casino-ink` accent is lime (`#bbf64d`) for Crash, coral (`#ff9b83`) for Plinko and Três Dados, gold (`#eed184`) for Três Estrelas and Cara ou Coroa, mint (`#91dcc1`) for Roleta, blue (`#9bbefa`) for Dados 100 and Keno 20, and rose (`#eab3dd`) for Roda da Sorte. It colors the illustration, entry arrow, stage result amount and selected Plinko destination. It identifies the game, not whether the player made a profit. Receipt profit emphasis uses the shared positive style only when return exceeds entry.

Roleta preserves result semantics: zero is green (`#2d694d`), the public red-number set is red (`#9c393b`) and the remaining numbers are dark (`#181d16`). Both wheel games retain a light pointer and a marked selected sector. Their resting rotation places the actual result under the pointer.

## Typography

Manrope remains the UI family. Barlow Condensed extends from sports headings to the casino heading, game titles, cover names and large SVG figures. No additional typeface is introduced.

The catalogue headline uses a responsive size (`clamp(40px, 4vw, 64px)`), tight line height (`1.02`) and tracking (`-.02em`); at widths up to 700px it is 44px. Game titles are 40px, becoming 36px on mobile. Cover names are 32px, becoming 27px. Result amounts use the UI family at 32px, becoming 30px, with tabular numerals. Body descriptions, labels, rules and receipt details remain compact; the catalogue introduction is limited to 46ch and longer explanatory copy to 65–70ch where specified.

## Layout

The environment switch sits immediately below the shared header and appears only in the Jogos view. It is a labeled button group with Desporto / Casino and `aria-pressed` selection; desktop adds “A mesma liga. A mesma carteira.” At widths up to 700px the buttons share the available width and the supporting sentence is hidden.

The selector and main region stay connected through renders. An inert, aria-hidden presentation copy clips a lime selection window and its dark labels together; pointer changes retarget one 180ms `--ease-in-out` transition. Incoming content uses a 180ms opacity/8px directional transition with shared `--ease`. Keyboard changes are immediate and preserve selector focus; reduced motion uses a 120ms fade. A live cashout always uses fade-only content changes so a transformed ancestor cannot move its fixed phone button. Rapid changes cancel/retarget a single content animation, without delaying game state or replacing the wallet.

The catalogue uses six grid tracks with a 16px gap. Ordinary covers span two tracks; the first visible result spans four tracks and two rows, with a minimum height of 440px. In the initial unfiltered order this gives Crash the large playfield, with Plinko and Três Estrelas alongside it. Filtering can promote a different first result. At widths up to 700px the grid becomes two equal columns with a 12px gap; the first result spans both, with a 310px minimum height. Categories wrap and search moves beneath them as space narrows.

The game view places the stage beside a 280px controls column with a 24px gap. The controls column becomes 250px at widths up to 1100px and 310px from 1500px. At widths up to 700px, stage and controls stack with a 16px gap. Stage minimum height is 410px, 500px from 1500px, and 290px on mobile; content may make it taller. Stage padding is 36px 20px on desktop and 20px 12px on mobile. The panel uses 22px padding, adjusted to 18px at the intermediate breakpoint and 20px on mobile.

The shared shell still owns its separate responsive rules: the league rail disappears at 1050px, and phone navigation activates at 720px or on short landscape screens up to 1024px wide and 600px high. Casino's 700px composition breakpoint does not replace those shell rules. Dock geometry and safe-area clearance remain in `public/style.css`.

Receipts use four desktop columns for game/date, entry, return and verification. On mobile they become two columns, with return aligned right and the verification button below it. Rules and recent rounds remain below the stage/form rather than inside a modal.

## Elevation & Depth

Casino content uses opaque dark layers, thin olive borders and restrained radial accent washes. The cover wash mixes the game accent at 10%; the stage wash uses 9%. Casino covers, stages and controls introduce no box shadow. Existing glass remains confined to the shared navigation/drawer language, away from dense game figures. Desktop hover lifts a cover by 3px and changes its border to the game accent.

## Shapes

Casino covers and controls use 16px corners; the stage uses 20px. The environment container is 14px with 9px button corners. Category pills use 22px corners. Shared form fields and action buttons retain their existing 12px corners. The Keno selection grid uses 6px corners and Plinko return cells use 5px. These are observed component values, not a new global radius scale.

## Components

**Catalogue.** Categories are named toggle buttons; search is a visible labeled search field. Search is case- and accent-insensitive, and rerendering restores its focus and caret. Covers are buttons with SVG artwork hidden from assistive technology; the visible name and description identify the destination. Empty search results show a message.

**Game navigation.** Opening a cover saves catalogue scroll, prepares the round and focuses the game heading after rendering. “Todos os jogos” returns focus to the originating cover (or the catalogue heading) and restores the saved scroll position. `public/casino-ui.js` owns this behavior; shared app navigation and environment selection remain in `public/app.js`.

**Entry and settings.** The visible entry label is “Entrada em euros virtuais”. The field uses decimal input mode and preserves the typed value. Presets are 1, 2, 5 and 10 virtual euros; the primary action includes the entry amount. Game choices use native selects, with a five-column checkbox grid for Keno. Preparation, play, reveal, live Crash and an uncertain prior round disable new entries. A pending round exposes its entry and an explicit recovery action instead of inviting another submission. An ended or closed season disables new play; accepted live stakes can still cash out.

**Live Crash.** Entry uses an optional automatic target select; the default is manual with a disclosed 100× safety cap. A 1200ms start allowance precedes the live exponential clock/graph. “Levantar agora” is a single native button with a stable accessible name, immediate pending feedback and current estimated return. On desktop it sits in the stage below the multiplier; phone/short-landscape layouts fix it above `--dock-clearance`, at least 58px high, without covering the dock. Server-confirmed payment follows the request; latency is explained beside the controls. The live multiplier output does not announce every frame. Rerendering/reload preserves the recorded round rather than beginning a new draw.

New v3 play starts the real payout at 0.00×. The button is focusable but `aria-disabled` during launch and sends no cashout until the round begins; the server rejects early requests too. Below 1×, the current amount and status explicitly explain the partial return. The graph begins at its origin, freezes when a server result arrives for verification and retains the actual terminal endpoint. A confirmed crash uses the existing coral token, a 240ms ring impact and “Quebrou · perdeste a entrada”; reduced motion drops the ring travel. V2 recovery still uses that receipt's original clock.

**Result.** The stage uses a polite live status region. Copy distinguishes return above entry, entry returned, partial return and zero return. It shows total return, the actual outcome, original entry and multiplier. Amounts update directly without animated count-ups. Plinko displays all nine return multipliers from left to right and highlights the actual destination; these come from the public table, not illustration-only labels.

**Rules and proof.** Native details reveal game probabilities/returns and the next commitment. Gameplay stays inline. Fairness explanation and individual proof inspection use the shared native dialog, inheriting its focus containment, Escape and opener restoration. A proof can be recalculated in the browser or downloaded as JSON. Recent settled rounds expose entry, total return and “Verificar”; private history remains scoped by the application.

**Motion.** Instant results settle and verify before their visual lead-up; final stage copy, Plinko destination emphasis and the new recent receipt wait until presentation ends. Plinko uses its eight actual directions with gravity-like segments/peg contact (2000ms, linear); slot strips stop independently at the three actual symbols (1400/1700/2000ms); roulette wheel and counter-rotating ball decelerate over 2600ms; the payout wheel takes 2200ms. A two-sided coin flips/lifts over 1700ms using the standard `.77,0,.175,1` moving curve. Dice 100 cycles numbers and moves its marker for 1500ms; pip dice tumble and stop at 1100/1400/1700ms. Keno reveals only the actual five-number set at spaced intervals over 2100ms, in a presentation order derived from the round ID. Travel uses WAAPI transforms, bounded status changes use opacity, and shared `--ease` supplies the stopping curve.

These longer timelines represent deliberate game processes, independently of whether entry used touch or keyboard; navigation/shortcut motion is unchanged. “Revelar agora” skips them without another command. Reduced motion shows the instant result with a 160ms status fade and no travel, including when toggled during a reveal. Rerenders remount at the elapsed timeline time. Live Crash stays on its server-derived clock under every motion preference; reduced motion keeps a stationary graph and current multiplier. No financial amount count-ups, endless idle animations or autoplay are added. Cover hover remains 180ms on fine pointers.

**Focus and targets.** Shared controls use the global visible focus ring; casino covers, category buttons and environment buttons use a pale lime 2px outline with 4px offset. Keno checkboxes expose focus on the visible cell. Primary/secondary actions are at least 44px high and shared fields 48px. Current exceptions include 40px stake presets and mobile category buttons, a 42px desktop environment tab and a 36px commitment summary; the extension does not establish blanket 44px compliance.

## Do's and Don'ts

- **Do** extend the existing charcoal/lime shell, fonts and shared financial context. Keep game accents scoped to casino content.
- **Do** derive diagrams, pointer positions, destinations and payout labels from the actual public tables and recorded outcome.
- **Do** preserve the approved claim exactly in substance: no house edge, 100% theoretical return before final rounding down to cents. A fair table does not guarantee session profit; partial return is not a win.
- **Do** retain the virtual-money boundary and the distinction between reproducible proof and laboratory certification.
- **Don't** add autoplay, countdown pressure, reflex-dependent cash-out, manufactured near misses, endless celebrations or financial number count-ups.
- **Don't** replace inline gameplay with a modal or add a separate casino identity/token layer.

Documentation evidence checked on 2026-11-17: the implementation files above and existing catalogue/game screenshots at desktop and mobile sizes in `.impeccable/review/{desktop,mobile,game-desktop,game-mobile}.png`. Screenshots establish rendered composition, not runtime behavior. The independent finish review closed its four material findings (entry label, wheel outcome orientation/colors, Plinko multipliers, and navigation focus/scroll); that verdict covered the fix list, not certification of the whole system.
