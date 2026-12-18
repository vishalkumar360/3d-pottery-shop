# Customize this template

Juniper Clay is a sample ceramic studio (Ana Ruiz, Santa Fe, NM). Almost everything you would change lives in one file, `shared/brand.config.ts`. The 3D shelves, the still shop, the bag, the status pages and the owner dashboard all read from it.

## 1. Quick swap

| What to change | File | Field |
| --- | --- | --- |
| Studio name, maker, city, headline | `shared/brand.config.ts` | `brand.name`, `brand.maker`, `brand.role`, `brand.city`, `brand.headline`, `brand.headlineLines` |
| Order code prefix (`JC-1051`) | `shared/brand.config.ts` | `brand.orderPrefix` |
| Phone, WhatsApp, email, Instagram | `shared/brand.config.ts` | `contact` |
| Studio address, pickup days and hours | `shared/brand.config.ts` | `studio.address`, `studio.cityLine`, `studio.pickupWindows`, `studio.hoursLine` |
| Shipping price and free-shipping line | `shared/brand.config.ts` | `shipping.flatCents`, `shipping.freeOverCents`, `shipping.serviceLine` |
| Venmo / Zelle / pay-at-pickup text | `shared/brand.config.ts` | `payment.methods`, `payment.commissionTerms` |
| Glazes (names, swatches, shine) | `shared/brand.config.ts` | `glazes` |
| Pieces (name, price, sizes, stock, height, text) | `shared/brand.config.ts` | `pieces` |
| Commission forms, glazes, quantities, lead time | `shared/brand.config.ts` | `commission` |
| Which piece sits on which shelf | `shared/brand.config.ts` | `scene.sections[].rows.desktop` / `.mobile` |
| Wall, floor, shelf and light colours of the 3D room | `shared/brand.config.ts` | `scene.colors` |
| Site colours and fonts | `shared/brand.config.ts` | `theme.colors`, `theme.fonts` |
| Search title and description | `shared/brand.config.ts` | `seo` (also `<title>` and meta tags in `client/index.html`) |
| Logo and favicon | `client/public/brand/`, `client/public/favicon.svg` | see §2 |
| Piece photos and their maps | `client/public/scene/` | see §5 |
| Effect strength or off | `shared/brand.config.ts` | `scene.effect` |
| Sample orders, commissions, restock list | `server/seed.ts` | see §7 |

## 2. Replace the logo

The mark is a dipped glaze test tile; the wordmark is the studio name set in Instrument Serif and turned into paths.

- Quickest: replace `client/public/brand/logo.svg` (wordmark + mark), `client/public/brand/mark.svg` (mark only) and `client/public/favicon.svg` with your own SVGs. Also replace `client/public/favicon-32.png`, `client/public/apple-touch-icon.png` and `client/public/brand/mark-512.png`.
- Or redraw them: `python3 scripts/make-logo.py "Your Studio" path/to/InstrumentSerif-Regular.ttf` (needs `fonttools`). Edit the colour constants at the top of the script to match `theme.colors`.
- The Manus project icon is `logoUrl` in `app.config.ts`: a public HTTPS link to a PNG of the mark. Ask Manus to upload the new PNG and put its link there.

## 3. Colours and fonts

`theme.colors` in `shared/brand.config.ts` becomes CSS variables (`--jc-clay`, `--jc-iron`, …) on page load (`client/src/lib/theme.ts`), and Tailwind classes such as `bg-iron` and `text-cobalt` use them (`client/src/index.css`). The palette is clay `#C9A88A`, ash `#E9E6E1`, celadon `#9DB8A6`, iron `#3A3532` (text) and cobalt `#2E4A7D` (main buttons).

Fonts: `theme.fonts.display` (headlines, prices) and `theme.fonts.ui` (everything else). If you change them, also change the Google Fonts link in `client/index.html` (it is copied in `theme.fonts.googleHref` for reference). The 3D room has its own colours in `scene.colors`, so the walls can stay neutral while the brand colours change.

## 4. Business info and lists

- `pieces`: one entry per object on the shelves (about 18 works well). `form` groups the same shape in different glazes; the panel shows them as glaze choices. `kind` is `one-of-one` or `small-batch`. `sizes` adds size buttons with their own prices. `seedStock` is only the starting stock; after the first start, stock, price and "on shelf" are edited in `/admin`. `heightIn` is the real height in inches and sets the size on the shelf. `section` picks the wall: `new`, `mugs`, `bowls`, `vases`.
- `scene.sections`: the five walls in pill-nav order (`label` on desktop, `short` on phones) and, for each wall, the rows of slugs left to right, with a separate layout for phones. Every slug in `pieces` should appear once in each layout.
- `commission`: the forms on the commission wall (with "from" prices), the glaze test tiles, `minQty`, `maxQty`, `leadWeeks` (earliest needed-by date) and the "use" choices.
- `contact`, `studio`, `shipping`, `payment`, `faqs`, `seo`: plain text and numbers. Contact buttons are links only (`wa.me`, `tel:`, `sms:`, `mailto:`).

## 5. Replace scene pictures and rebuild their maps

All pictures of the scene live in `client/public/scene/`:

- `pieces/<slug>.front.webp`, `.side.webp` (the same piece turned 90°, shown while it turns), `.gloss.webp` (grey mask: white = shiny glaze that catches the moving highlight, black = bare clay) and `.thumb.webp` (bag, status page, admin).
- `commission/form-<id>.webp` (bisque forms) and `commission/tile-<id>.webp` + `.gloss.webp` (glaze test tiles).
- `manifest.json` (size and visible box of every picture) and `poster-desktop.webp` / `poster-mobile.webp` (shown while the 3D loads).

To replace a piece photo:

1. Photograph the piece on a plain background twice, front and turned a quarter turn, and place the two views side by side in one PNG with a transparent background (LEFT = front, RIGHT = turned). Name it `<slug>.png`. Single views for the commission wall are `form-<id>.png` and `tile-<id>.png`.
2. Run `python3 scripts/make-maps.py <folder-with-pngs> [slug ...]` (needs Pillow and numpy). It cuts out each view, aligns both on one canvas so the piece does not jump while it turns, writes the gloss mask from colour and brightness, the thumbnail, and updates `manifest.json`. `python3 scripts/make-maps.py --manifest` only rebuilds the manifest.
3. Open the `.gloss.webp` next to the photo and check that the white parts are the glazed parts. Paint it by hand in any editor if needed.
4. Start the site and run `python3 scripts/make-poster.py http://localhost:3000/` to re-shoot the two loading posters (needs Playwright with Chromium).

## 6. Turn the effect off or tone it down

`scene.effect` in `shared/brand.config.ts`:

- `enabled: false` always shows the still shop (same shelves as flat cut-outs, same panel, bag and commission form).
- `glazeHighlight` (0–1) is how strongly the glaze shine moves with the camera.
- `pointerDrift` (metres) is how far the camera follows the pointer; `0` turns it off.
- `turnSeconds` is the slow turn of a piece brought forward; `0` stops the turn.
- `moveSeconds` is the camera move between walls.
- `shadows: false` turns off real shadows (faster on old phones).

The still shop also appears on its own with `?still` in the address, with JavaScript off (a simple list of pieces and contact links), with reduced motion or Save-Data turned on, without WebGL2, or after any 3D error (`client/src/lib/effect.ts`). Keep it: it is what those visitors use to buy.

## 7. Edit or clear the sample data

`server/seed.ts` adds 10 sample orders (every status), 5 commissions (requested, quoted, accepted, in studio, declined) and 8 restock sign-ups, but only into tables that are empty when the server starts, so it never overwrites real data. Piece stock rows are created from `seedStock` for any piece that has no row yet.

To start clean: set `SAMPLE_DATA = false` at the top of `server/seed.ts`, save, then ask Manus to delete all rows from the `orders`, `commissions` and `restock` tables. Do it in that order, or the sample data comes back on the next start. To change the examples, edit the lists in `seedOrders`, `seedCommissions` and `seedRestock` and clear the table so it seeds again. The database is shared by the preview and the live site.

## 8. Owner dashboard and login

`/admin` is the studio dashboard: Orders (confirm, mark paid, ready, shipped with tracking, notes, cancel with stock back), Commissions (send a quote with price, ready-by date and message; then move it through making, ready and done), Restock list (per piece, email the list through your mail app, mark notified) and Pieces (stock, price, on shelf / hidden).

It uses Manus login. Only a user whose role is `admin` gets in; the project owner becomes admin when they sign in. Anyone else sees "This dashboard is for the studio owner". If the owner sees that message, ask Manus to set their row in the `users` table to `role = admin`. Customers never need an account: each order, commission or restock sign-up gets a private status link `/r/<token>`, and each new one sends a Manus notification to the owner.

## 9. Optional integrations (ask Manus)

- Card payments: "Add Stripe checkout to the bag page so customers can pay by card." Today orders end as saved requests paid by Venmo, Zelle or at pickup.
- Email or text updates: "Email the customer when the order status changes" (needs an email provider key). Today the status page is the update and contact buttons are links.
- Custom domain: "Connect my domain shop.example.com to this site."

## 10. File map

```
shared/brand.config.ts           every brand, business and scene value
client/public/brand/             logo.svg, mark.svg, mark-512.png
client/public/scene/             piece photos, gloss masks, thumbnails, commission wall, manifest, posters
client/src/scene/                3D room: studio.ts (renderer, camera, input), layout.ts, pieceMaterial.ts, textures.ts
client/src/components/shop/      SceneShop (3D), StillShop (fallback), PiecePanel, PillNav, CommissionForm, Header
client/src/pages/                Home, Bag (/bag), Status (/r/:token), Admin (/admin), NotFound
client/src/lib/                  bag.ts (bag in the browser), catalog.ts, effect.ts (fallback rules), theme.ts
server/routers.ts, server/shop.ts  shop, status and admin API; stock, orders, commissions, restock, notifications
server/seed.ts                   sample data (SAMPLE_DATA switch)
drizzle/schema.ts                tables: users, pieces, orders, commissions, restock
scripts/make-maps.py             cut-outs, gloss masks, thumbnails, manifest
scripts/make-poster.py           loading posters from the live scene
scripts/make-logo.py             logo and favicon SVGs
```
