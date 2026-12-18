/**
 * Turns the shelf arrangement in shared/brand.config.ts into positions on each wall.
 * Units are metres in the wall's own frame: x along the wall, y up from the floor, z out from the wall.
 */
import { commission, glazeById, pieceBySlug, scene, type SectionId } from "@shared/brand.config";

/** Scene metres per real inch. Pieces keep their true proportions to each other. */
export const S = 0.07;

export type Pic = { w: number; h: number; box: [number, number, number, number] };
export type Manifest = {
  pieces: Record<string, { front: Pic; side: Pic | null }>;
  commission: Record<string, Pic>;
};

export type ItemKind = "piece" | "form" | "tile";
export type Item = {
  /** piece slug, form id or glaze id */
  id: string;
  kind: ItemKind;
  /** Foot centre (piece / form) or nail (tile). */
  x: number;
  y: number;
  z: number;
  bodyW: number;
  bodyH: number;
  pic: Pic;
  src: string;
  side?: string;
  gloss?: string;
  glossAmt: number;
};

export type Fixture =
  | { kind: "slab"; x: number; y: number; w: number; d: number; t: number }
  | { kind: "post"; x: number; z: number; y0: number; y1: number; r: number }
  | { kind: "shelf"; x: number; y: number; w: number; d: number; t: number }
  | { kind: "plinth"; x: number; z: number; w: number; d: number; h: number }
  | { kind: "board"; x: number; y: number; w: number; d: number; t: number }
  | { kind: "batten"; x: number; y: number; w: number }
  | { kind: "nail"; x: number; y: number };

export type Bay = {
  id: SectionId;
  index: number;
  items: Item[];
  fixtures: Fixture[];
  /** x0, x1, y0, y1 of everything the camera should frame. */
  bounds: [number, number, number, number];
  /** Where the painted headline sits (new-work wall only). */
  headline?: { x: number; y: number; align: "right" | "center" };
};

const bodyAspect = (p: Pic) => ((p.box[2] - p.box[0]) * p.w) / ((p.box[3] - p.box[1]) * p.h);

function pieceItem(slug: string, m: Manifest, hidden?: Set<string>): Item | null {
  if (hidden?.has(slug)) return null;
  const p = pieceBySlug(slug);
  const pic = m.pieces[slug]?.front;
  if (!p || !pic) return null;
  const bodyH = p.heightIn * S;
  return {
    id: slug,
    kind: "piece",
    x: 0,
    y: 0,
    z: 0,
    bodyH,
    bodyW: bodyH * bodyAspect(pic),
    pic,
    src: p.photo.front,
    side: p.photo.side,
    gloss: p.photo.gloss,
    glossAmt: glazeById(p.glaze).gloss,
  };
}

function formItem(id: string, m: Manifest): Item | null {
  const f = commission.forms.find(x => x.id === id);
  const name = f?.image.split("/").pop()!.replace(".webp", "");
  const pic = name ? m.commission[name] : undefined;
  if (!f || !pic) return null;
  const bodyH = f.heightIn * S;
  return { id, kind: "form", x: 0, y: 0, z: 0, bodyH, bodyW: bodyH * bodyAspect(pic), pic, src: f.image, glossAmt: 0.08 };
}

function tileItem(id: string, m: Manifest): Item | null {
  const t = commission.glazes.find(x => x.id === id);
  const name = t?.image.split("/").pop()!.replace(".webp", "");
  const pic = name ? m.commission[name] : undefined;
  if (!t || !pic) return null;
  const bodyH = commission.tileHeightIn * S;
  return {
    id,
    kind: "tile",
    x: 0,
    y: 0,
    z: 0,
    bodyH,
    bodyW: bodyH * bodyAspect(pic),
    pic,
    src: t.image,
    gloss: t.gloss,
    glossAmt: glazeById(t.id).gloss,
  };
}

/** Spread items along a row, centred on cx. Returns the row width. */
function spread(items: Item[], cx: number, gap: number) {
  const total = items.reduce((s, it) => s + it.bodyW, 0) + gap * Math.max(0, items.length - 1);
  let x = cx - total / 2;
  for (const it of items) {
    it.x = x + it.bodyW / 2;
    x += it.bodyW + gap;
  }
  return total;
}

export function buildBays(m: Manifest, mobile: boolean, hidden?: Set<string>): Bay[] {
  return scene.sections.map((sec, index) => {
    const rows = (mobile ? sec.rows.mobile : sec.rows.desktop) as string[][];
    const items: Item[] = [];
    const fixtures: Fixture[] = [];
    const gap = mobile ? 0.12 : 0.2;
    const margin = mobile ? 0.14 : 0.26;
    let headline: Bay["headline"];

    if (sec.fixture === "kiln") {
      // Kiln shelves on round kiln posts, stacked on a low concrete plinth.
      const d = 0.44;
      const t = 0.03;
      const cx = mobile ? 0 : 0.95;
      const tiers = rows.map(r => r.map(s => pieceItem(s, m, hidden)).filter(Boolean) as Item[]);
      let width = 0;
      for (const tier of tiers) width = Math.max(width, tier.reduce((s, it) => s + it.bodyW, 0) + gap * Math.max(0, tier.length - 1) + 2 * margin);
      width = Math.max(width, mobile ? 1.0 : 1.9);
      const baseH = mobile ? 0.3 : 0.46;
      fixtures.push({ kind: "plinth", x: cx, z: d / 2 + 0.03, w: width + 0.14, d: d + 0.1, h: baseH });
      let below = baseH;
      let y = baseH + 0.14 + t;
      tiers.forEach(tier => {
        const top = y;
        const postH = top - t - below;
        for (const px of [-width / 2 + 0.1, width / 2 - 0.1]) {
          for (const pz of [0.09, d - 0.09]) fixtures.push({ kind: "post", x: cx + px, z: pz, y0: below, y1: below + postH, r: 0.036 });
        }
        fixtures.push({ kind: "slab", x: cx, y: top, w: width, d, t });
        spread(tier, cx, gap);
        for (const it of tier) {
          it.y = top;
          it.z = d * 0.5;
          items.push(it);
        }
        const tall = tier.reduce((s, it) => Math.max(s, it.bodyH), 0.12);
        below = top;
        y = top + tall + (mobile ? 0.15 : 0.2);
      });
      const top = items.reduce((s, it) => Math.max(s, it.y + it.bodyH), 0);
      headline = mobile ? { x: cx, y: top + 0.22, align: "center" } : { x: cx - width / 2 - 0.34, y: 1.36, align: "right" };
    }
    if (sec.fixture === "shelves") {
      const d = 0.34;
      const t = 0.06;
      const shelves = rows.map(r => r.map(s => pieceItem(s, m, hidden)).filter(Boolean) as Item[]);
      let width = 0;
      for (const sh of shelves) width = Math.max(width, sh.reduce((s, it) => s + it.bodyW, 0) + gap * 1.6 * Math.max(0, sh.length - 1) + 2 * margin);
      width = Math.max(width, mobile ? 1.0 : 2.3);
      let y = mobile ? 0.5 : 0.78;
      for (const sh of shelves) {
        fixtures.push({ kind: "shelf", x: 0, y, w: width, d, t });
        spread(sh, 0, gap * 1.6);
        for (const it of sh) {
          it.y = y;
          it.z = d * 0.52;
          items.push(it);
        }
        const tall = sh.reduce((s, it) => Math.max(s, it.bodyH), 0.15);
        y += tall + (mobile ? 0.2 : 0.26) + t;
      }
    }

    if (sec.fixture === "plinths") {
      const jitter = [0, 0.09, -0.05, 0.06, -0.02];
      rows.forEach((r, ri) => {
        const row = r.map(s => pieceItem(s, m, hidden)).filter(Boolean) as Item[];
        const front = ri > 0;
        const z = front ? 0.74 : 0.22;
        const targetTop = mobile ? (front ? 0.92 : 1.62) : 1.3;
        const widths = row.map(it => Math.max(0.3, it.bodyW + 0.12));
        const pg = mobile ? (front ? 0.38 : 0.06) : 0.08;
        const total = widths.reduce((s, w) => s + w, 0) + pg * Math.max(0, row.length - 1);
        let x = -total / 2;
        row.forEach((it, i) => {
          const w = widths[i];
          const h = Math.min(1.12, Math.max(0.3, targetTop - it.bodyH + jitter[(i + ri) % jitter.length]));
          fixtures.push({ kind: "plinth", x: x + w / 2, z, w, d: 0.4, h });
          it.x = x + w / 2;
          it.y = h;
          it.z = z;
          items.push(it);
          x += w + pg;
        });
      });
    }

    if (sec.fixture === "commission") {
      // Glaze test tiles on a batten, bisque forms on wooden boards.
      const tiles = commission.glazes.map(g => tileItem(g.id, m)).filter(Boolean) as Item[];
      const boards = rows.map(r => r.map(id => formItem(id, m)).filter(Boolean) as Item[]);
      const d = 0.3;
      const t = 0.04;
      const cx = 0;
      let y = mobile ? 0.5 : 0.86;
      let width = 0;
      for (const b of boards) width = Math.max(width, b.reduce((s, it) => s + it.bodyW, 0) + gap * Math.max(0, b.length - 1) + 2 * margin);
      for (const b of boards) {
        fixtures.push({ kind: "board", x: cx, y, w: width, d, t });
        spread(b, cx, gap);
        for (const it of b) {
          it.y = y;
          it.z = d * 0.5;
          items.push(it);
        }
        const tall = b.reduce((s, it) => Math.max(s, it.bodyH), 0.15);
        y += tall + (mobile ? 0.2 : 0.24) + t;
      }
      const ty = y + 0.08 + tiles[0]?.bodyH * 0.1;
      const tileGap = mobile ? 0.07 : 0.16;
      const tw = spread(tiles, cx, tileGap);
      fixtures.push({ kind: "batten", x: cx, y: ty, w: tw + 0.3 });
      for (const it of tiles) {
        it.y = ty;
        it.z = 0.035;
        fixtures.push({ kind: "nail", x: it.x, y: ty });
        items.push(it);
      }
    }

    // Bounds of everything on this wall.
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const grow = (a: number, b: number, c: number, e: number) => {
      x0 = Math.min(x0, a); x1 = Math.max(x1, b); y0 = Math.min(y0, c); y1 = Math.max(y1, e);
    };
    for (const it of items) {
      if (it.kind === "tile") grow(it.x - it.bodyW / 2, it.x + it.bodyW / 2, it.y - it.bodyH, it.y + 0.04);
      else grow(it.x - it.bodyW / 2, it.x + it.bodyW / 2, it.y, it.y + it.bodyH);
    }
    for (const f of fixtures) {
      if (f.kind === "slab" || f.kind === "shelf" || f.kind === "board") grow(f.x - f.w / 2, f.x + f.w / 2, f.y - f.t, f.y);
      if (f.kind === "plinth") grow(f.x - f.w / 2, f.x + f.w / 2, 0, f.h);
      if (f.kind === "post") grow(f.x, f.x, f.y0, f.y1);
    }
    if (headline) {
      if (headline.align === "right") grow(headline.x - 1.75, headline.x, headline.y - 0.2, headline.y + 0.55);
      else grow(headline.x - 0.6, headline.x + 0.6, headline.y, headline.y + 0.5);
    }
    return { id: sec.id, index, items, fixtures, bounds: [x0, x1, y0, y1], headline };
  });
}
