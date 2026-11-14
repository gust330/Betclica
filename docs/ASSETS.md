# Artwork

`public/assets/night-pitch.webp` — original artwork generated with the built-in ImageGen tool on 2026-11-12, then encoded as WebP (185 KB) for the match feature background. No stock photo attribution is claimed. Text, odds, and interaction controls are HTML. The original club-initial placeholders were replaced by the sourced identity assets below on 2026-11-14.

## Team crests — 2026-11-14

- `public/assets/teams/` contains 242 locally served WebP club images (1,271,650 bytes of image content), bounded to 128×128 without cropping or stretching. The feature uses 56px desktop/40px phone artwork; fixture rows use 28px. Images share fixed boxes and leave team names visible.
- The catalogue covers the seven supported domestic football leagues, Champions League/Europa League/Conference League, NBA and EuroLeague. ESPN's public team catalogues provide stable IDs, names and football/NBA image URLs, for example [Liga Portugal](https://site.api.espn.com/apis/site/v2/sports/soccer/por.1/teams?limit=1000) and [NBA](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams?limit=1000). The [official EuroLeague team gallery](https://www.euroleaguebasketball.net/en/euroleague/teams/) supplies its 20 club crests, since ESPN omits that league's image metadata.
- `public/team-logo-data.js` retains every actual image source URL and the source league identities; `scripts/euroleague-logo-sources.json` records the official EuroLeague gallery mapping and retrieval date. These third-party marks identify the teams; no ownership, endorsement or separate trademark licence is claimed.
- `public/team-logos.js` resolves verified ESPN provider IDs first, then sport-specific exact normalized name aliases, including stored labels such as SL Benfica, SC Braga and LA Lakers. It does not guess from ambiguous cities or team initials. Football and basketball identities remain separate, including Real Madrid.
- Tennis players and unrecognized or failed images use the existing sport icon, never invented crests or initial-letter substitutes. Decorative images have empty alt text because the adjacent team name supplies the accessible identity. Featured crests load eagerly; fixture crests load lazily.
- All images ship with the app. Viewing games makes no additional request to a sports/image provider, needs no extra API key, and keeps the existing same-origin image CSP.
- Refresh known teams with `npm run assets:teams` (Node 22 and the authoring machine's ImageMagick `magick` command). This authoring step reads bounded public catalogues and image hosts, optimizes images, and atomically publishes the catalogue only after every image succeeds. The app/build needs no ImageMagick runtime. Review the official EuroLeague gallery mapping when its clubs or sponsorship names change. Public catalogue compatibility is not guaranteed; failures leave the existing catalogue usable.

Final prompt:

> Use case: photorealistic-natural. Asset type: wide sports editorial banner background for a private Portuguese sports app. A cinematic aerial close view of an empty football pitch at night, lush dark emerald grass with crisp white center circle and halfway line, stadium floodlights casting a soft lime green glow through subtle haze. Real photographic texture, premium sports magazine photography. Wide landscape composition 3:2 with darker negative space in the left half for HTML text, pitch circle on right. Deep charcoal and emerald, restrained electric lime. No people, no logos, no text, no lettering, no watermarks. This is background artwork, not a UI mockup.

Original generated file: `/home/gustavo/.codex-plus2/generated_images/01a1d110-20e0-7231-922f-141247a50565/exec-ee163ced-5741-4030-b28a-a2bbfb38bc47.png`.

UI icons use one set of simple inline SVG paths. The Betclica B mark is an original code-native SVG, not a registered trademark. Manrope and Barlow Condensed load from Google Fonts with sans-serif fallbacks; offline font appearance has not been validated.
