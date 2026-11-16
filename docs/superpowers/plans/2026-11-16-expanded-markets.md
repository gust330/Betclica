# Expanded match markets — proposal, 2026-11-16

Status: researched against `7e717cd`; the user subsequently approved implementation of the grouped match sheet, free sources only, and commit/push/deployment with new expanded-market entries disabled. The implementation covers score-derived families, anytime/2+ scorers and match/team corners, shots and shots-on-target totals, with late-detail settlement and mixed-market accumulators. The free ESPN identity/participation and match-stat paths were verified on historical event 733620. See [MARKETS.md](../../MARKETS.md) for current behavior, source limits and staged activation, and the shared project vault for actual publication evidence. No provider-plan purchase or secret retrieval is required for the compatibility release. Cards, unsupported player statistics and arbitrary same-game pricing remain excluded; current bookmaker coverage and live acceptance remain pending. The proposal below preserves the original research/options, not additional implementation claims; the user's free-only choice supersedes its conditional paid route.

## Outcome

Make each match a readable market board: result, goals/points, player events and match statistics, with the existing virtual-EUR slip and accounting. Keep the game list compact. Open the board from the match or its more-markets control. Show only markets with a real current quote and a supported result path.

## Verified starting point

- `public/markets.js` already labels and evaluates whole-game totals and spreads. `src/engine.js` locks prices and market metadata, reserves integer cents and settles singles/accumulators. Five existing `tests/markets.test.js` cases passed on 2026-11-16, including total-line refunds and locked spread settlement.
- `public/app.js::showEvent` renders non-winner markets as a single “Totais e handicaps” list. The metadata is sufficient for grouped total/spread rows; the flat list is the immediate discovery/readability problem.
- `src/feed.js::normalizeFeed` accepts only `total` and `spread` metadata beyond home/draw/away. Both provider adapters request/filter these families. `src/propline.js` explicitly rejects team totals, partial periods and other market keys.
- The current result model is winner plus home/away score. `settle` short-circuits repeated results once scores exist; `syncFeed` omits already-final events. `expireUnresolved` is event-oriented. These assumptions must change for player results that arrive after the final score.
- Accumulators permit one selection per event. That restriction prevents multiplying correlated same-game prices and stays in force. The existing equal-stake challenge and pool contracts remain winner-based unless a separate product decision changes them.

## Visual direction

Product: Portuguese private sports predictions among friends, with virtual euros.

Character: focused, sporting, sociable.

World: the existing smoked-charcoal scoreboard, off-white type, Manrope interface and Barlow Condensed team names.

Moments: real club crests and the two-team match header; an intentional lime selected price, with quiet unselected odds.

Signature: every price sits in a consistent score-cell; the selected cell carries a small check as well as color.

Audit scope: the existing brand is established; refine only the market sheet. Current shortcomings are an undifferentiated extra-market list, unclear totals context, and a jump to the slip after every selection. Preserve the surrounding app. Apply Unslop's grouping/readability guidance rather than redesigning the shell; guidance by Damir Sokolovsky, https://heydamir.design/unslop (CC BY 4.0).

### Match sheet

```text
Liga Portugal · data / hora de Lisboa                 Fechar
[crest] FC Porto             vs              SL Benfica [crest]
90 minutos + compensação · não inclui prolongamento

Resultado     Golos     Jogadores     Estatísticas

Total de golos                     Menos       Mais
1,5                                [odd]      [odd]
2,5                                [odd]      [odd]
3,5                                [odd]      [odd]

Ambas marcam                       [Sim odd]   [Não odd]

Boletim · 1 seleção                       Ver boletim
```

The drawing describes structure; actual odds and players must come from the selected source, not the diagram. On mobile use the existing native bottom dialog, 44px targets, 16px form text, clear 12–14px labels and safe-area-aware slip action. On desktop use the same board in a wider dialog: category navigation and market groups on the left, selected ticket summary on the right where space allows. No dependency or new application shell is needed.

- Categories are native buttons with `aria-pressed` and a named results region, rather than a hand-built ARIA tabs widget. Keyboard focus stays on the category or odds control; Escape remains native.
- Group paired O/U outcomes by family, subject, period and line. Sort numeric lines numerically. Keep missing sides visibly unavailable; never invent the opposite quote.
- Player rows show verified player name, club and the actual proposition: “Marca a qualquer momento”, “2+ golos”, or “Remates enquadrados · Mais de 1,5”. Do not present every player statistic as a goal market.
- A tap toggles the selection in place. A persistent “Ver boletim” control opens confirmation. Explain replacing another selection from the same game. Keep price changes visible and require reconfirmation.
- Hide empty categories or show one short reason inside the board; never fill a production board with sample player odds. Provide sample data only in the existing explicit local demo.
- Reuse existing motion tokens: at most a 160ms content fade for pointer changes, immediate keyboard response and reduced-motion treatment. Financial values do not count up.

## Market families and result requirements

| Family | Quote required | Result required | Proposed route |
| --- | --- | --- | --- |
| Winner, totals, spreads | Existing provider quote | Verified final score under frozen sport/period rules | Reuse existing engine and adapters |
| Both teams to score | Explicit Yes/No prices | Both regulation scores greater than zero | Score-derived evaluator |
| Team total | Explicit home/away team and line | That team's regulation score | Score-derived evaluator |
| Double chance / draw no bet | Explicit proposition prices | Regulation winner; draw-no-bet refunds on a draw | Score-derived evaluator |
| Correct score | Explicit score-pair prices | Exact regulation score | Score-derived evaluator |
| Anytime / 2+ scorer | Exact event/player/selection identity and quote | Verified regulation goals plus participation, or exact provider grade | New frozen player contract and result path |
| First scorer | Exact player/selection quote | Explicit first-goal grade/timeline under own-goal rules | Grade/timeline route; not inferred from total goals |
| Player shots, assists, cards; match corners/cards | Exact statistic, subject, period and quote | Corresponding complete final statistic/grade | Same contract path, with a finite supported-stat allowlist |

Start with existing whole/half lines. Quarter Asian lines require split-stake accounting and half-win/half-loss support; reject them until that accounting is implemented and tested. Basketball uses points and explicit overtime semantics; do not reuse football goal rules. Tennis expansion is separate from this proposal and does not remove its existing data-permission gate.

## Data route: what is verified and what is not

Primary sources were read on 2026-11-16:

1. https://prop-line.com/docs documents bulk/per-event player odds, `anytime_goal_scorer`, `first_goal_scorer`, BTTS, double chance, draw-no-bet, correct score and player/match statistics. Bulk odds accepts props, so polling every match separately is unnecessary for full-slate ingestion. Bookmaker and competition coverage remains conditional.
2. https://prop-line.com/pricing lists 1,000 requests/day on Free, with odds and game scores. Hobby is advertised from $9/month, 5,000 requests/day and resolved prop outcomes. These are published plan claims, not purchased entitlement or observed Betclic PT coverage.
3. `/stats` is documented as free raw box-score data. However, direct inspection of https://api.prop-line.com/openapi.json found `PlayerStatOut` has only `player_name`, `team_abbr`, `stat_type`, `stat_value`. `EventStatsOut` has no explicit regulation-period or participation field. Quote `OutcomeOut` does have nullable `player_id`/`outcome_id`; `ResolvedOutcomeOut` adds `resolution`, `actual_value`, `resolved_at`, `redacted` and nullable `player_id`/`outcome_id`.
4. Consequently, free raw stats alone are **not yet a proven safe scorer-settlement source**. A missing player row cannot mean zero goals or did-not-play, and a name-only join cannot be promoted to a stable identity. Extra time also cannot be silently counted as regulation. No authenticated quote/stat pair was retrieved and no private key was accessed.
5. PropLine's paid `/results` documents `won`, `lost`, `push`, `void` (player scratched). It is the simpler candidate for scorer/stat settlement if exact IDs, period/rules, redaction, event identity and Betclic PT coverage pass live acceptance. Paying is not proof of coverage; do not buy or enable automatically.
6. https://prop-line.com/terms permits surfacing individual odds/results in a product, while prohibiting substantial data redistribution or a mirror/resale service. Keep display scoped to the product and retain only accepted-contract evidence; confirm use/plan requirements before public expansion.
7. https://the-odds-api.com/sports-odds-data/betting-markets.html lists soccer scorer, shots, cards, BTTS and correct-score markets. The current Betclica adapter requests only main markets. An odds catalogue alone supplies neither player settlement nor a reason to switch existing accepted tickets to another provider.

Recommendation: extend the existing PropLine adapter for score-derived market families; keep scorer/stat expansion behind a verified quote-and-result capability. For a strict-free deployment, investigate an ID-based participation/regulation feed or an explicit schema improvement from the provider. For paid-acceptable deployment, validate Hobby `/results` first; prefer its exact graded outcome over building a second statistics reconciliation service. Neither route may fabricate odds or silently substitute a different bookmaker.

## Technical ownership and invariants

1. Extend the existing `outcomes` / `marketInfo` representation. Keep legacy home/draw/away and total/spread tickets valid. Add a finite market-kind vocabulary in the shared `public/markets.js`; validation at ingestion must create canonical server-owned metadata. Keep opaque provider outcome IDs as identities, not player display names. Include statistic, subject ID, line, period, bookmaker, rules version and quote timestamp in a frozen accepted contract. Deep-copy the contract at placement.
2. `src/propline.js` owns provider field translation and capabilities. Validate nullable IDs, explicit sides, period/team scope, suspended/withdrawn quotes and per-market timestamps. Refreshing a player market must not freshen an older winner/total quote. Preserve the selected bookmaker and accepted event orientation.
3. Extend the existing shared feed lease and persisted budgets. Fetch results for all pending contracts before discovery/new prices, even after their match winner is final. Use bulk quotes where coverage is broad; bounded cached event requests where appropriate. Reserve quota before network access and honor backoff. A larger menu must not spend the result reserve on new odds.
4. `public/markets.js::legOutcome` remains the pure evaluator. Score-derived kinds use final scores; player/stat kinds use only their frozen result contract. Missing/redacted/ambiguous results return pending, never lose or zero. Explicit cancellations and qualifying DNP grades void the selection according to the accepted rules.
5. Extend `src/engine.js::settle` / `resultFor` to retain market-level grades independently of the winner/score. A second delivery may add player results without paying already-settled tickets twice. Keep the original 48h deadline frozen at first entry; expire unresolved player legs individually rather than voiding an already-known match winner. Preserve the current rule that a known losing accumulator leg can settle the ticket immediately.
6. Extend group correction/recalculation and season archives to carry the same market evidence. A score correction must not erase an unrelated verified player grade. Never accept a new player/stat result from a client or host without the existing independent correction policy and required identity/evidence.
7. Placement still rechecks active account, group, season, balance, event start, quote status/age and current price inside the money transaction. Any needed provider preflight occurs outside that transaction under the established shared-cache/lease pattern. Idempotent accepted retries must not consume new quota or use today's changed market definition.
8. One selection per event remains enforced in both UI and server. A “Criar aposta” / same-game builder needs a separate correlation-aware source quote and is not equivalent to multiplying three displayed prices.

## Implementation sequence and proof

1. Confirm scope/data preference and the match-sheet direction. Keep this proposal and sources as the baseline.
2. Extend shared market validation, labels and score evaluators; adapt real provider quote ingestion for score-derived families. Test actual before/after mappings, pushes, unknown metadata, duplicate identities and home/away reversals. Keep absent markets absent.
3. Add frozen scorer/stat contracts, provider grades and pending-after-final lifecycle, including the fixed deadline, corrections, archives and replay. Test a score arriving before a player result, DNP versus missing data, own goals, extra time, source changes, redacted grades, duplicate delivery and invalid/overdrawn requests consuming no quota.
4. Implement the approved board using existing native controls and slip. Cover real DOM interactions for totals/scorers, category selection, long player names, mobile containment, keyboard focus, unavailable sides, changed odds and slip replacement. Demo-only fixtures are labeled and isolated.
5. Run `npm run check`, focused HTTP lifecycle tests and `npm run test:browser`. Exercise PostgreSQL concurrency/replay tests when the new contract write path is introduced. Inspect one batched mobile/desktop render and one confirmation pass if needed.
6. Before enabling player markets, verify an actual configured-source quote → accepted virtual ticket → final win/loss/push/DNP/void chain with correct IDs and rules. Document any missing coverage honestly. No fabricated live acceptance or secret retrieval. Publication requires the user's release instruction.

Completion requires both a usable market board and real support for the requested market families. A nicer totals list, a static mockup, or a green synthetic scorer test does not establish live scorer availability.
