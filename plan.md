# Juniper Clay — Ceramic Artist Shop · 3D Studio Shelves

Marketplace template IM-03 (category Portfolio). One business scene: Ana Ruiz, a ceramicist in Santa Fe, NM, sells
small batches and one-of-one pieces from her studio shelves and takes commissions. Copied by potters, glass
artists, woodworkers and other makers who sell from their studio.

## Implementation approach

- Stack: the web-db-user starter (React 19 + Vite + Tailwind 4 / Express + tRPC / Drizzle MySQL / Manus OAuth).
- Home `/` is a three.js showroom (effect family A). The scene is a plain imperative three.js module
  (`client/src/scene/`) loaded with dynamic `import()` after first paint. React owns every piece of UI (pill nav,
  hover label, focus arrows, panel / bottom sheet, bag) and talks to the scene through a small API
  (`goTo(section)`, `focus(slug)`, `unfocus()`, `step(±1)`, `selectCommission(kind,id)`) and callbacks
  (`onHover`, `onFocus`, `onSection`, `onReady`, `onFail`).
- Immediate paint: a poster WebP of the first wall (desktop / mobile crop) sits under the canvas; the canvas fades in
  on its first rendered frame. `?still`, `prefers-reduced-motion`, Save-Data, no WebGL2, lost context or any scene
  error switch to the Still shop: the same walls drawn with CSS shelves and the same cutout photos, same nav, same
  panel and bag. `<noscript>` holds a static version with mailto ordering.
- Scene budget: pixel ratio = min(devicePixelRatio, 2) (the canvas never renders below its CSS size × DPR),
  textures ≤ 2048 (pieces 1024 px tall WebP), shadow map 2048 desktop / 1024 phone, render-on-demand (frames only
  while something moves), paused when the tab is hidden or the canvas is off screen.
- Data: products and the scene layout are code-defined in `shared/brand.config.ts`; live stock, price overrides
  and visibility live in a `pieces` table seeded from the config. Orders, commissions and restock signups are DB
  tables. Every submission returns a private token → `/r/:token` status page; owner gets a Manus notification.
- Bag lives in localStorage (React context). Checkout `/bag` → ship or studio pickup → contact → order saved
  (stock reserved in a transaction) → `/r/:token`.
- `/admin` behind Manus login; only `role = admin` users (the project owner, via the platform owner id) get in.

## Scene design (family A · Showroom wall)

- One long concrete-plaster studio wall split into five bays by shallow pilasters: New work (kiln shelf on kiln
  posts on a low concrete plinth, three one-of-ones), Mugs (two cast-concrete floating shelves), Bowls (two
  shelves), Vases (stepped concrete plinths), Commission (glaze test tiles hanging on nails + bisque forms on a
  shelf).
- Light: one warm low directional "afternoon window" light from the left raking across the wall, cool hemisphere
  fill; soft PCF shadows. Each piece casts its real silhouette through a light-facing shadow proxy that shares the
  cutout alpha. A soft contact shadow decal sits under every piece.
- Pieces: two cutout photos per piece (front + turned 90°), mapped on a gently bent plane (cylinder arc) with a
  custom shader: photo colour + a view-dependent specular streak masked by a gloss map, so glaze highlights slide as
  the camera moves; matte pieces get almost none.
- Camera: pill nav moves between bays with an eased arc (~1.0 s, yaw ≤ 12°). Drag / wheel / swipe slides along the
  bay; pushing past the edge moves to the next bay. Pointer parallax drifts the camera a few cm so highlights move.
- Hover: piece rocks slightly on its foot and lifts; name + price label under it. Click / tap: piece flies to the
  centre (left of the panel on desktop, above the sheet on phones), the wall dims behind a veil, the piece turns
  slowly (flip to the side photo and back), arrows step to the neighbour, panel holds glaze swatches (siblings of
  the same form), size, quantity, Add to bag / Join restock list.
- Commission bay: tapping a test tile swings it on its nail and picks the glaze; tapping a bisque form lifts it and
  picks the form; the commission sheet mirrors the choices.
- Headline painted on the wall above the kiln shelf in Instrument Serif, lit by the same raking light.

## Project structure

- `shared/brand.config.ts` — every brand / business / scene value (one file).
- `client/public/scene/` — piece photos (`pieces/<slug>.front.webp|side.webp|gloss.webp|thumb.webp`), commission
  forms and tiles (`commission/`), `manifest.json`, posters. `scripts/make-maps.py` rebuilds cutouts + gloss maps from
  source PNGs; `scripts/make-poster.py` re-shoots the loading posters; `scripts/make-logo.py` draws the logo SVGs.
- `client/src/scene/` — `studio.ts` (renderer, room, fixtures, camera, input, render-on-demand loop), `layout.ts`
  (walls and shelf positions), `pieceMaterial.ts` (bent-plane piece shader with moving glaze highlight),
  `textures.ts` (procedural concrete, contact shadow).
- `client/src/pages/` — `Home.tsx` (scene or still shop), `Bag.tsx` (checkout), `Status.tsx` (`/r/:token`),
  `Admin.tsx`, `NotFound.tsx`; `client/src/components/shop/` — `SceneShop.tsx`, `StillShop.tsx`, `PiecePanel.tsx`,
  `PillNav.tsx`, `CommissionForm.tsx`, `Header.tsx`, `ui.tsx`; `client/src/lib/` — `bag.ts`, `catalog.ts`,
  `effect.ts` (when to fall back to the still shop), `theme.ts` (brand colours → CSS variables).
- `server/` — `routers.ts` (shop, status, admin routers), `shop.ts` (orders, stock, commissions, restock, owner
  notifications), `seed.ts` sample data.
- `drizzle/schema.ts` — pieces, orders, commissions, restock.

## Design

Three directions considered:
1. Raking-light concrete studio, gallery calm (p≈0.07) — chosen.
2. Japanese mingei shop with paper screens and indigo noren (p≈0.04).
3. 1970s Southwest craft-fair print with sun-faded two-colour type (p≈0.03).

- **Design Movement**: Contemporary craft-gallery minimalism (Kinfolk-era studio photography, Tadao Ando concrete
  calm) applied to a working pottery studio.
- **Core Principles**: one wall, one light, one piece in focus; material over decoration; type is large and
  rare; UI feels like a studio tag or a frosted sheet over the wall.
- **Color Philosophy**: Ash #E9E6E1 is the wall and the page; Iron #3A3532 carries all text; Clay #C9A88A is the
  warm light and bare clay; Celadon #9DB8A6 marks "available / added"; Cobalt #2E4A7D is the single action colour
  (Add to bag, Send request). Glazes in the photos supply the only saturated colour.
- **Layout Paradigm**: full-bleed scene, chrome at the edges only: wordmark top-left, bag top-right, pill nav
  bottom-centre, panel docked right (desktop) or a bottom sheet (phone). Inner pages are a single calm column on
  ash with a narrow summary rail.
- **Signature Elements**: long raking shadows of pots on plaster; kiln shelf with posts; glaze test tiles on
  nails; a small hand-tied paper tag for prices.
- **Interaction Philosophy**: the shelf tells you what to do — pieces rock when touched, come forward when
  chosen, tiles swing when picked; the button changes state rather than a message appearing.
- **Animation**: camera arcs 1.0 s easeInOutCubic; focus fly 0.6 s easeOutCubic; turn 1.8 s per flip with 3 s
  holds; hover rock 0.5 s damped; panel slides 0.35 s; no bounce, no overshoot beyond 2%.
- **Typography System**: Instrument Serif for the headline, piece names and big numbers (40–96 px); Inter for UI
  (18 px desktop / 16 px phone minimum, 500–600 weight for labels).
- **Brand Essence**: Small-batch stoneware from one Santa Fe studio, for people who buy a mug to keep for twenty
  years. Unhurried, exact, warm.
- **Brand Voice**: short, first person plural-free, plain studio talk. "Three left from the October firing." /
  "Back in the next firing — want a note?"
- **Wordmark & Logo**: lowercase "juniper clay" in a high-contrast serif with the j's dot replaced by a small
  thrown-pot silhouette; the mark is that pot in a circle of thrown rings.
- **Signature Brand Color**: Kiln-shelf clay #C9A88A.
