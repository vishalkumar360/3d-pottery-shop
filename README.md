# Juniper Clay — Ceramic Artist Shop · 3D Studio Shelves

A shop for a small ceramic studio. The home page is a calm 3D studio: concrete shelves in raking afternoon light, about 18 pieces on a kiln shelf, floating shelves and plinths, and a commission wall. Tap a piece and it comes forward and turns slowly, with a panel for glaze, size, quantity and Add to bag (or Join restock list when sold out). Checkout saves an order (ship or studio pickup, paid by Venmo, Zelle or at pickup) and opens a private status page. Commission requests get a quote reply on their status page. The owner works from `/admin`.

To change the studio, the pieces, the pictures, the colours or the effect, read **[CUSTOMIZE.md](CUSTOMIZE.md)**. Almost everything lives in `shared/brand.config.ts`.

- `pnpm dev` starts the site on port 3000; `pnpm build` and `pnpm start` build and serve it.
- `?still` in the address shows the shop without the 3D layer.
