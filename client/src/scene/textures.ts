/** Small procedural textures drawn once on a canvas. All faint: they never compete with the pieces. */
import * as THREE from "three";

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!] as const;
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Soft cloudy variation made from a few blurred random layers. */
function clouds(ctx: CanvasRenderingContext2D, size: number, r: () => number, strength: number, blobs: number, scale: number) {
  for (let i = 0; i < blobs; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = (0.08 + r() * 0.25) * size * scale;
    const light = r() > 0.5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const a = strength * (0.4 + r() * 0.6);
    g.addColorStop(0, light ? `rgba(255,255,255,${a})` : `rgba(60,50,40,${a})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function speckle(ctx: CanvasRenderingContext2D, size: number, r: () => number, count: number, color: string, maxR: number) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    ctx.beginPath();
    ctx.arc(r() * size, r() * size, 0.4 + r() * maxR, 0, Math.PI * 2);
    ctx.fill();
  }
}

function toTexture(c: HTMLCanvasElement, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Board-formed concrete: faint cloudy tone, pores, form-tie holes on a 0.6 m grid (texture = 2.4 m). */
export function concreteTexture(base: string, size = 1024, ties = true, seed = 7) {
  const [c, ctx] = canvas(size);
  const r = rand(seed);
  const [R, G, B] = hexToRgb(base);
  ctx.fillStyle = `rgb(${R},${G},${B})`;
  ctx.fillRect(0, 0, size, size);
  clouds(ctx, size, r, 0.045, 60, 1);
  clouds(ctx, size, r, 0.03, 160, 0.35);
  // pores
  speckle(ctx, size, r, 2200, "rgba(70,60,52,0.10)", 1.1);
  speckle(ctx, size, r, 900, "rgba(255,255,255,0.12)", 0.9);
  if (ties) {
    // formwork joints and tie holes
    ctx.strokeStyle = "rgba(80,70,60,0.05)";
    ctx.lineWidth = 1.5;
    for (let k = 0; k <= 2; k++) {
      const y = (k * size) / 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    const step = size / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = step * (i + 0.5) + (j ? step * 0.08 : 0);
      const y = (size / 2) * (j + 0.5);
      const g = ctx.createRadialGradient(x, y - 1, 0, x, y, 9);
      g.addColorStop(0, "rgba(60,52,46,0.13)");
      g.addColorStop(0.55, "rgba(60,52,46,0.06)");
      g.addColorStop(1, "rgba(60,52,46,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return toTexture(c);
}

/** Kiln shelf: refractory beige with kiln wash, a few old glaze drips and scorch. */
export function kilnTexture(base: string, size = 512) {
  const [c, ctx] = canvas(size);
  const r = rand(19);
  const [R, G, B] = hexToRgb(base);
  ctx.fillStyle = `rgb(${R},${G},${B})`;
  ctx.fillRect(0, 0, size, size);
  clouds(ctx, size, r, 0.08, 50, 0.8);
  speckle(ctx, size, r, 1800, "rgba(255,250,240,0.35)", 1.2);
  speckle(ctx, size, r, 900, "rgba(110,80,55,0.25)", 0.9);
  const drips = ["rgba(120,150,125,0.55)", "rgba(95,70,50,0.5)", "rgba(46,74,125,0.35)"];
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = drips[i % drips.length];
    ctx.beginPath();
    ctx.ellipse(r() * size, r() * size, 3 + r() * 7, 2 + r() * 5, r() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c);
}

/** Plain oiled wood (board and batten for the commission wall). */
export function woodTexture(base: string, size = 512) {
  const [c, ctx] = canvas(size);
  const r = rand(31);
  const [R, G, B] = hexToRgb(base);
  ctx.fillStyle = `rgb(${R},${G},${B})`;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    const y = r() * size;
    const a = 0.03 + r() * 0.08;
    ctx.strokeStyle = r() > 0.5 ? `rgba(90,60,35,${a})` : `rgba(255,235,210,${a})`;
    ctx.lineWidth = 0.6 + r() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 3 + (r() - 0.5) * 2);
    ctx.stroke();
  }
  return toTexture(c);
}

/** Radial soft blot used as the contact shadow under each piece (white = shadow). */
export function contactTexture(size = 128) {
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.65)");
  g.addColorStop(0.7, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  return t;
}

/** Vertical wash for the walls: a little brighter low on the left where the window light lands. */
export function washTexture(size = 256) {
  const [c, ctx] = canvas(size);
  const g = ctx.createLinearGradient(0, size, size, 0);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(200,200,200,1)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return toTexture(c, 1, false);
}

/**
 * Window light for the afternoon sun: four panes with soft mullions, fading at the edges.
 * Used as the sun's light map, so white = sunlight, black = no direct sun.
 */
export function windowCookie(size = 512) {
  const [c, ctx] = canvas(size);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  ctx.filter = `blur(${Math.round(size * 0.014)}px)`;
  ctx.fillStyle = "#fff";
  const m = size * 0.12;
  const W = size - 2 * m;
  const H = size - 2 * m;
  const bar = size * 0.022;
  const cols = 2;
  const rows = 2;
  const pw = (W - bar * (cols - 1)) / cols;
  const ph = (H - bar * (rows - 1)) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) ctx.fillRect(m + i * (pw + bar), m + j * (ph + bar), pw, ph);
  ctx.filter = "none";
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size * 0.7);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.6)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
