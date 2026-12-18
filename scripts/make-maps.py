#!/usr/bin/env python3
"""
Rebuild the scene pictures for the 3D studio shelves.

Usage:  python3 scripts/make-maps.py <folder-with-source-pngs> [slug ...]

Source files (transparent PNG):
  <slug>.png        one piece photographed twice side by side: LEFT = front, RIGHT = turned 90 degrees
  form-<id>.png     commission wall: one bisque form, single view
  tile-<id>.png     commission wall: one glaze test tile, single view

Writes into client/public/scene/:
  pieces/<slug>.front.webp   front view, cut out, bottom-aligned on a shared canvas (max 1024 px tall)
  pieces/<slug>.side.webp    turned view on the same canvas, so the piece does not jump when it turns
  pieces/<slug>.gloss.webp   small grey mask: white = glazed (gets the moving highlight), black = bare clay
  pieces/<slug>.thumb.webp   320 px thumbnail for the bag, status page and admin
  commission/<name>.webp (+ .gloss.webp for tiles)
  manifest.json              size and visible box of every picture (the 3D scene reads it)
Run with only --manifest to rebuild manifest.json from the pictures already in client/public/scene/.
Requires Pillow and numpy.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "client" / "public" / "scene"
MAX_H = 1024
THUMB_H = 320
GLOSS_H = 256


def bbox(alpha: np.ndarray, thr: int = 16):
    ys, xs = np.where(alpha > thr)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def bleed(img: Image.Image) -> Image.Image:
    """Spread edge colours into the transparent area so texture filtering never shows a halo."""
    arr = np.asarray(img).astype(np.float32)
    a = arr[..., 3:4] / 255.0
    prem = Image.fromarray(np.clip(arr[..., :3] * a, 0, 255).astype(np.uint8))
    am = Image.fromarray((a[..., 0] * 255).astype(np.uint8))
    out = arr.copy()
    for r in (4, 16, 48):
        pb = np.asarray(prem.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)
        ab = np.asarray(am.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[..., None] / 255.0
        fill = pb / np.maximum(ab, 1e-4)
        hole = (out[..., 3:4] < 8) & (ab > 0.02)
        out[..., :3] = np.where(hole & (out[..., 3:4] < 8), fill, out[..., :3])
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA")


def split_two_views(img: Image.Image):
    a = np.asarray(img)[..., 3]
    cols = (a > 40).sum(axis=0)
    w = a.shape[1]
    lo, hi = int(w * 0.3), int(w * 0.7)
    best, run, start, best_mid = 0, 0, 0, w // 2
    for x in range(lo, hi):
        if cols[x] == 0:
            if run == 0:
                start = x
            run += 1
            if run > best:
                best, best_mid = run, start + run // 2
        else:
            run = 0
    left = img.crop((0, 0, best_mid, img.height))
    right = img.crop((best_mid, 0, img.width, img.height))
    return left, right


def crop_tight(img: Image.Image) -> Image.Image:
    x0, y0, x1, y1 = bbox(np.asarray(img)[..., 3])
    return img.crop((x0, y0, x1, y1))


def on_canvas(views, pad=0.035):
    w = max(v.width for v in views)
    h = max(v.height for v in views)
    pw, ph = int(w * pad) + 4, int(h * pad) + 4
    W, H = w + 2 * pw, h + 2 * ph
    out = []
    for v in views:
        c = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        c.paste(v, ((W - v.width) // 2, H - ph - v.height), v)
        out.append(c)
    return out


def fit_h(img: Image.Image, h: int) -> Image.Image:
    if img.height <= h:
        return img
    return img.resize((round(img.width * h / img.height), h), Image.LANCZOS)


def gloss_mask(img: Image.Image, foot: float = 0.1) -> Image.Image:
    g = fit_h(img, GLOSS_H)
    a = g.getchannel("A").filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(2))
    arr = np.asarray(a).astype(np.float32) / 255.0
    ys, _ = np.where(arr > 0.1)
    if len(ys):
        top, bot = ys.min(), ys.max()
        hgt = max(bot - top, 1)
        rel = (np.arange(arr.shape[0]) - top) / hgt  # 0 = rim, 1 = foot
        fade = np.clip((1 - foot - rel) / 0.05, 0, 1)
        arr *= fade[:, None]
    # brighter glaze shines a little more than shadowed areas
    lum = np.asarray(g.convert("L")).astype(np.float32) / 255.0
    arr *= 0.6 + 0.4 * lum
    return Image.fromarray(np.clip(arr * 255, 0, 255).astype(np.uint8), "L")


def save_webp(img: Image.Image, path: Path, q=88):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "WEBP", quality=q, method=6)


def do_piece(src: Path):
    slug = src.stem
    img = Image.open(src).convert("RGBA")
    left, right = split_two_views(img)
    front, side = on_canvas([crop_tight(left), crop_tight(right)])
    front, side = fit_h(bleed(front), MAX_H), fit_h(bleed(side), MAX_H)
    d = OUT / "pieces"
    save_webp(front, d / f"{slug}.front.webp")
    save_webp(side, d / f"{slug}.side.webp")
    save_webp(gloss_mask(front), d / f"{slug}.gloss.webp", q=80)
    save_webp(fit_h(front, THUMB_H), d / f"{slug}.thumb.webp", q=82)
    print(f"piece  {slug:28s} {front.size}")


def do_single(src: Path):
    name = src.stem
    img = Image.open(src).convert("RGBA")
    (one,) = on_canvas([crop_tight(img)])
    one = fit_h(bleed(one), 768)
    d = OUT / "commission"
    save_webp(one, d / f"{name}.webp")
    if name.startswith("tile-"):
        save_webp(gloss_mask(one, foot=0.0), d / f"{name}.gloss.webp", q=80)
    print(f"single {name:28s} {one.size}")


def box_of(path: Path):
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im)[..., 3]
    x0, y0, x1, y1 = bbox(a, 40)
    W, H = im.size
    return {"w": W, "h": H, "box": [round(x0 / W, 4), round(y0 / H, 4), round(x1 / W, 4), round(y1 / H, 4)]}
def write_manifest():
    import json
    out = {"pieces": {}, "commission": {}}
    for f in sorted((OUT / "pieces").glob("*.front.webp")):
        slug = f.name[: -len(".front.webp")]
        side = OUT / "pieces" / f"{slug}.side.webp"
        out["pieces"][slug] = {"front": box_of(f), "side": box_of(side) if side.exists() else None}
    for f in sorted((OUT / "commission").glob("*.webp")):
        if f.name.endswith(".gloss.webp"):
            continue
        out["commission"][f.stem] = box_of(f)
    (OUT / "manifest.json").write_text(json.dumps(out, separators=(",", ":")))
    print("manifest", len(out["pieces"]), "pieces,", len(out["commission"]), "commission pictures")
def main():
    if sys.argv[1:] == ["--manifest"]:
        write_manifest()
        return
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    folder = Path(sys.argv[1])
    only = set(sys.argv[2:])
    for src in sorted(folder.glob("*.png")):
        if only and src.stem not in only:
            continue
        if src.stem.startswith(("form-", "tile-")):
            do_single(src)
        else:
            do_piece(src)
    write_manifest()


if __name__ == "__main__":
    main()
