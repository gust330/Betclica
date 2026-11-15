# Betclica motion — 2026-11-14

This is a refinement of the existing charcoal/lime product UI. Native CSS transitions and browser APIs supply the motion; there is no new dependency. The bottom dock is the focal interaction. Functional content is available immediately.

## Findings and changes

Audit baseline: `573c5e55cee93c5c2f75c88998a92b93c90a15e5`.

| Priority | Location | Previous behavior | Implemented behavior |
| --- | --- | --- | --- |
| High | `public/app.js`, `render` | Every render destroyed the dock and sidebar navigation. | `renderShell` retains both navigation trees through navigation, commands, filtering and background refreshes. It updates current destinations without remounting their buttons. |
| Medium | `public/style.css`, mobile navigation | The active lime tile teleported between buttons. | A clipped, noninteractive presentation copy moves the lime surface and dark labels together. There remain exactly four accessible destination buttons. Rapid selection retargets a CSS transition. |
| Medium | `public/app.js`, pointer events | Native `:active` alone did not reliably acknowledge the tested touch-down. | Primary pointer-down sets a pressed state; pointer-up, cancellation, keyboard use, blur and document hiding release it. Actions still execute on click. |
| Medium | `public/style.css`, native dialog; `public/app.js`, `modal` and close handler | Entry-only keyframes; closing removed the content immediately. | Native starting styles and discrete `display`/`overlay` transitions give sheets matching entry/exit paths. Close semantics and focus restoration remain immediate; content is cleared after the exit, with rapid-reopen protection. |
| Medium | `public/style.css`, reduced motion; browser checks | Reduced motion disabled all feedback. Tests used settled DOM clicks and left reduced motion enabled. | Reduced motion keeps short fades and removes travel/scaling. Tests use actual touch input, intermediate animation frames, cancellation and rapid reopen, and restore their media setting. |

## Motion opportunities implemented

| Surface | Purpose / frequency | Recipe |
| --- | --- | --- |
| Dock marker | State indication; frequent pointer navigation | `clip-path`, 180ms, `cubic-bezier(.77,0,.175,1)`. Dark labels and lime background share the same clipping window. No page choreography or interaction delay. |
| Buttons throughout the app | Feedback; frequent pointer use | `transform: scale(.97)`, 120ms, existing `cubic-bezier(.23,1,.32,1)`. The existing floating-slip anchor is preserved. |
| Dialogs and bottom sheets | Spatial consistency; occasional | Opacity uses the existing strong ease-out; transform uses `cubic-bezier(.32,.72,0,1)`, 260ms. Phone sheets travel from `translateY(100%)`; desktop dialogs from `translateY(20px) scale(.98)`. Exits follow the entry path. |
| Different content within an open sheet | Preventing a jarring change; occasional | A 160ms opacity entrance when the sheet title changes; same-title form updates remain immediate. |
| New slip preview | State indication; occasional | Opacity and a 12px independent translation, 160ms strong ease-out, without changing document layout. Existing previews retain their button identity during updates. |

Keyboard and assistive clicks use immediate state changes. Reduced motion makes the dock immediate and sheets/toasts use a 120ms fade without translation; normal and reduced-motion slip presses preserve desktop centering and phone positioning. Hover motion remains behind the existing hover/fine-pointer media query.

## Deliberately rejected

- Whole-screen transitions on every destination change: core navigation should remain immediate.
- Odds, balance or profit count-ups: these are financial values to read and act on.
- Staggered fixtures, ranking rows or chat refreshes: repeated functional data must stay steady.
- Animated keyboard activation: focus and keyboard actions should respond immediately.

## Date navigation — 2026-11-15

The fixture calendar uses a charcoal rail with weekday labels, day numbers, availability dots and a light circular selection. Previous/next controls follow available days; the rail scrolls on narrow screens. Date clicks keep the calendar and results containers connected, preserving focus and allowing the 180ms selection transform to retarget during rapid input. Results use a 160ms opacity/8px directional transition through the native Web Animations API, with existing easing tokens. Keyboard activation is immediate; reduced motion keeps only the result fade.

`public/dates.js` explicitly sorts fixture timestamps and distinct Lisbon date keys, rather than inheriting provider arrival order. Games, challenge choices and pool choices use the chronological upcoming schedule. An expired selection returns to all games. `tests/helpers/date-selector.mjs` checks touch/intermediate frames, rapid changes, date ordering, previous/next boundaries, resized highlight alignment, keyboard focus, reduced motion and kickoff expiry. Captures are `shots/date-selector-mobile.png` and `shots/date-selector-desktop.png`.

## Verification and limits

Final local checks on 2026-11-14: JavaScript syntax and 126 backend/CLI tests passed; 42 Chrome browser workflows passed with zero runtime errors. The final browser run includes normal/reduced-motion slip anchoring, and the independent diff review found no remaining actionable issue. Mobile/desktop and intermediate-frame captures were inspected. The mechanical design detector reported two accent-border warnings already present at the baseline; neither belongs to this motion change.

Hook triage: both borders mark quoted chat text (`.friends-card>p`, `.reply-preview`, `.reply-quote`), rather than decorative card accents. Their design is retained. The Impeccable CLI recorded a `side-tab` exception scoped to `public/style.css` in `.impeccable/config.json`; the follow-up configured detector returned no findings. No whole-file or project-wide rule ignore was added.

Run `npm run check` and `npm run test:browser`. The browser suite uses its own disposable SQLite database and Chrome process; it does not use production data or call credentialed providers. `tests/helpers/motion.mjs` adds touch-down/cancel, intermediate dock/sheet frames, persistent navigation identity, rapid retarget/reopen, keyboard focus, reduced-motion fades, and phone/desktop slip-anchor checks.

The helper writes `shots/motion-mobile.png`, `shots/motion-desktop.png`, `shots/motion-dock-midpoint.png` and `shots/motion-sheet-midpoint.png`. Screenshots and animation-state checks establish the tested Chrome behavior, not physical-device feel or a frame-budget measurement. Browsers without starting-style/discrete-transition support retain usable immediate dialogs. Physical iPhone/Android and Safari acceptance remain open. The user approved commit and production redeployment after verification; the exact release outcome belongs in the shared project vault, with deployed public asset hashes checked against the committed source.
