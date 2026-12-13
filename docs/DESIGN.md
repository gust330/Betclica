# Betclica · Interface

## Direção visual de dezembro de 2026

O [guia interativo](http://127.0.0.1:4173/design-system.html) partilha os componentes e as cores com a aplicação. O endereço usa a porta local predefinida depois de executar `npm start`.

- Na galeria local de referências (`refs/index.html`, apenas no espaço de trabalho), a referência 01 orienta o contraste e os títulos, a 03 a perspetiva do campo e a 04 o relevo do seletor. A 09 orienta a navegação de três colunas e a 14 a comparação entre equipas. As fotografias de referência do [MJPro](https://mjpro.ai/) orientaram a luz e o grão. A aplicação usa imagens próprias em WebP. As capturas e os originais ficam fora da publicação.
- O símbolo inclinado em [mark.svg](../public/assets/mark.svg) acompanha o nome em Barlow Condensed 800. Os textos, os nomes das equipas e os valores usam Manrope com algarismos tabulares. As fontes são locais e as licenças estão em `public/assets`.
- [theme.css](../frontend/theme.css) define as cores por função, as fontes, os espaçamentos e os controlos. A base é carvão. A seleção usa lima, o lucro usa verde e as perdas usam coral. Os valores assinados e os estados escritos complementam a cor.
- Os componentes de [frontend/components/ui](../frontend/components/ui) adaptam o botão e o avatar de Basecn, a etiqueta de ReUI e o campo de shadcn/ui. Os registos estão em [components.json](../components.json). Os estilos usam CSS local.

A entrada usa duas imagens lado a lado, com a luz dos projetores e a chuva no Desporto e uma roleta em tons de âmbar no Casino. No telemóvel os dois ambientes aparecem um sobre o outro. O menu lateral repete a arte de cada ambiente.

A mesa de Solaris usa Cinzel, uma moldura dourada e oito símbolos modelados em [Blender](../art/solaris/README.md). O cenário é independente dos símbolos. As animações seguem as [regras do servidor](CASINO.md#solaris-version-4) e respeitam a preferência de movimento reduzido.

## Fluxos

Ao entrar numa liga, escolhe Desporto ou Casino. No computador, o menu fica à esquerda e o boletim à direita. No telemóvel, o boletim aparece acima da navegação quando há seleções. Os detalhes abrem num painel lateral no computador e num painel inferior no telemóvel.

| Ecrã | Implementação | Comportamento |
| --- | --- | --- |
| Entrada e liga | [entry.jsx](../frontend/entry.jsx), [shell.jsx](../frontend/shell.jsx) | Autenticação, convite, escolha de ambiente e navegação |
| Desporto | [sports.jsx](../frontend/sports.jsx) | Destaque, data de Lisboa, pesquisa, cartões e lista |
| Apostas | [activity.jsx](../frontend/activity.jsx) | Filtros de modalidade e estado, bilhetes, desafios e potes |
| Casino | [casino.jsx](../frontend/casino.jsx) | Capas, categorias, mesa de jogo, retornos e provas |
| Liga e conversa | [community.jsx](../frontend/community.jsx) | Pódio geral, lucro por modo, mensagens, respostas e boletins partilhados |
| Painéis | [panels.jsx](../frontend/panels.jsx) | Entrada, retorno potencial, movimentos da carteira e arquivo |

O controlador em `public/app.js` gere a sessão e envia os comandos existentes. As definições de conta, os mercados detalhados, os controlos de ronda e as animações continuam a usar módulos JavaScript próprios. As decisões sobre saldos, regras, resultados e permissões pertencem ao servidor.

Ao alterar o frontend, verificar a navegação por teclado, movimento reduzido, nomes longos, ecrãs de 320 px, mudanças de liga, recuperação de rondas e preservação do rascunho. Usar `npm run check`, `npm run test:browser` e `npm run test:crash-browser`.

---

## Histórico do projeto

> Original design-stage decisions. Later the user created GitHub/Vercel production; the delivery-status paragraphs below are historical. Current evidence and remaining work are in [READINESS.md](READINESS.md). The interface described above supersedes the earlier visual direction. The virtual-EUR rules still apply.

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
