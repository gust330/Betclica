# Motion review — Betclica

Read-only review of the new local app, 2026-11-12. No Git commit exists. Sources: `public/style.css`, `public/app.js`.

| Before | After / current decision | Why |
| --- | --- | --- |
| Reference screenshots have no inspectable timing | 120ms press, 160ms color, 260ms drawer with cubic-bezier(.32,.72,0,1) | Fast feedback and clear spatial origin; screenshots do not prove original motion |
| Financial figures could count up | Amounts update immediately | Keep accounting readable and avoid showing intermediate money |
| Gesture-driven sheet could require custom physics | Native accessible dialog with an opening transition | No drag gesture is offered; no unnecessary gesture library |
| Large translucent areas can become unreadable | Glass only on floating navigation; odds remain solid; reduced-transparency fallback | Material communicates hierarchy without weakening betting figures |

Reduced motion disables translation, scaling and animation. No loops, parallax, layout animation or animated blur. No high-confidence corrective animation plan selected. Keyboard-triggered dialog entry still follows the standard open transition; review keyboard-specific motion suppression in a later polish pass. Slow-motion inspection, physical-device gestures and frame-budget measurement remain unverified. No animation library dependency was added.
