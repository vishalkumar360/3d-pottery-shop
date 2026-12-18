/**
 * The studio: a shallow polygon of concrete walls, one wall per section, lit by one warm raking light.
 * Vanilla three.js, loaded lazily by the home page. Renders only when something moves.
 */
import * as THREE from "three";
import { commission, glazeById, scene as cfg, type GlazeId } from "@shared/brand.config";
import { buildBays, type Bay, type Item, type ItemKind, type Manifest } from "./layout";
import { piecePlane, pieceMaterial, sharedLight, type PieceUniforms } from "./pieceMaterial";
import { concreteTexture, contactTexture, kilnTexture, windowCookie, woodTexture } from "./textures";

export type Insets = { top: number; right: number; bottom: number; left: number };
export type FocusArea = { x: number; y: number; w: number; h: number };

export type StudioEvents = {
  ready(): void;
  fail(reason: string): void;
  progress(s: number): void;
  section(i: number): void;
  hover(id: string | null, kind: ItemKind | null): void;
  select(id: string, kind: ItemKind): void;
  background(): void;
  swipe(dir: 1 | -1): void;
};

export type StudioOptions = {
  canvas: HTMLCanvasElement;
  mobile: boolean;
  startSection: number;
  insets: (bay: number) => Insets;
  labelEl: HTMLElement | null;
  headlineEl: HTMLElement | null;
  /** Piece slugs hidden in /admin; they are left off the shelves. */
  hidden?: Set<string>;
  on: StudioEvents;
};

export type Studio = {
  goTo(i: number): void;
  focus(slug: string | null, area?: FocusArea): void;
  setCommission(form: string | null, glaze: string | null): void;
  refit(): void;
  dispose(): void;
};

type ItemState = {
  key: string;
  item: Item;
  bay: Bay;
  group: THREE.Group;
  mesh: THREE.Mesh;
  u: PieceUniforms;
  contact: THREE.Mesh | null;
  contactMat: THREE.MeshBasicMaterial | null;
  alpha: { data: Uint8ClampedArray; w: number; h: number } | null;
  hover: number;
  hoverTarget: number;
  wobbleT: number;
  wobbleAmp: number;
  lift: number;
  liftTarget: number;
  tint: number;
  tintTarget: number;
  sideLoaded: boolean;
};

const DTHETA = THREE.MathUtils.degToRad(16);
const PANEL_W = 4.6;
const RADIUS = PANEL_W / (2 * Math.tan(DTHETA / 2));
const WALL_H = 3.6;
const FOCUS_DIST = 2.0;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export async function createStudio(opts: StudioOptions): Promise<Studio> {
  const { canvas, mobile, on } = opts;
  const N = cfg.sections.length;
  const fx = cfg.effect;
  const manifest: Manifest = await fetch(cfg.manifest).then(r => {
    if (!r.ok) throw new Error("manifest");
    return r.json();
  });
  const bays = buildBays(manifest, mobile, opts.hidden);

  // ── Renderer ───────────────────────────────────────────────────────────
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = fx.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const maxTex = mobile ? 1536 : 2048;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(cfg.colors.wall);
  scene.fog = new THREE.Fog(cfg.colors.wall, 10, 26);

  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
  const keepTex = (t: THREE.Texture) => keep(t);

  const camera = new THREE.PerspectiveCamera(mobile ? 44 : 30, 1, 0.05, 80);
  scene.add(camera);

  // ── Light: one warm raking light through a window from the left, cool sky fill ─────────
  const hemi = new THREE.HemisphereLight(cfg.colors.fill, "#CFC4B8", 2.35);
  scene.add(hemi);
  const sun = new THREE.SpotLight(cfg.colors.light, 3.9, 0, 0.16, 0.25, 0);
  sun.map = keepTex(windowCookie(mobile ? 256 : 512));
  sun.castShadow = fx.shadows;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 18;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.015;
  sun.shadow.radius = mobile ? 3 : 4;
  scene.add(sun, sun.target);
  const lightLocal = new THREE.Vector3(-0.82, 0.5, 0.5).normalize();
  const light = sharedLight("#FFF4E6", fx.glazeHighlight);

  // ── Materials ─────────────────────────────────────────────────────────
  const wallTex = keep(concreteTexture(cfg.colors.wall, mobile ? 1024 : 2048));
  wallTex.repeat.set(PANEL_W / 2.4, WALL_H / 2.4);
  const wallMat = keep(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.96, metalness: 0 }));
  const floorTex = keep(concreteTexture(cfg.colors.floor, 1024, false, 3));
  floorTex.repeat.set(14, 14);
  const floorMat = keep(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0 }));
  const shelfTex = keep(concreteTexture(cfg.colors.concrete, 512, false, 11));
  const shelfMat = keep(new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.9 }));
  const kilnMat = keep(new THREE.MeshStandardMaterial({ map: keep(kilnTexture(cfg.colors.kilnShelf)), roughness: 0.95 }));
  const postMat = keep(new THREE.MeshStandardMaterial({ color: "#E3DCD1", roughness: 0.95 }));
  const woodMat = keep(new THREE.MeshStandardMaterial({ map: keep(woodTexture(cfg.colors.wood)), roughness: 0.75 }));
  const nailMat = keep(new THREE.MeshStandardMaterial({ color: "#4a4440", roughness: 0.4, metalness: 0.6 }));
  const gapMat = keep(new THREE.MeshBasicMaterial({ color: "#9A928A" }));
  const contactTex = keep(contactTexture());

  // ── Room ──────────────────────────────────────────────────────────────
  const thetaOf = (i: number) => (i - (N - 1) / 2) * DTHETA;
  const wallGeo = keep(new THREE.PlaneGeometry(PANEL_W + 0.02, WALL_H));
  const gapGeo = keep(new THREE.PlaneGeometry(PANEL_W + 0.02, 0.022));
  for (let i = -2; i <= N + 1; i++) {
    const th = thetaOf(i);
    const w = new THREE.Mesh(wallGeo, wallMat);
    w.position.set(RADIUS * Math.sin(th), WALL_H / 2, -RADIUS * Math.cos(th));
    w.rotation.y = -th;
    w.receiveShadow = true;
    scene.add(w);
    const g = new THREE.Mesh(gapGeo, gapMat);
    g.position.set((RADIUS - 0.002) * Math.sin(th), 0.011, -(RADIUS - 0.002) * Math.cos(th));
    g.rotation.y = -th;
    scene.add(g);
  }
  const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(RADIUS + 3, 96)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // ── Texture loading ───────────────────────────────────────────────────
  const loader = new THREE.TextureLoader();
  const texCache = new Map<string, Promise<THREE.Texture>>();
  const loadTex = (url: string, color = true) => {
    let p = texCache.get(url);
    if (!p) {
      p = new Promise<THREE.Texture>((res, rej) =>
        loader.load(
          url,
          t => {
            const img = t.image as HTMLImageElement;
            if (img && Math.max(img.width, img.height) > maxTex) {
              const k = maxTex / Math.max(img.width, img.height);
              const c = document.createElement("canvas");
              c.width = Math.round(img.width * k);
              c.height = Math.round(img.height * k);
              c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
              t.image = c as unknown as HTMLImageElement;
            }
            t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            t.anisotropy = 4;
            t.needsUpdate = true;
            disposables.push(t);
            res(t);
          },
          undefined,
          () => rej(new Error(`texture ${url}`)),
        ),
      );
      texCache.set(url, p);
    }
    return p;
  };

  // ── Bays, fixtures, items ─────────────────────────────────────────────
  const groups: THREE.Group[] = [];
  const states: ItemState[] = [];
  const byKey = new Map<string, ItemState>();
  const box = (w: number, h: number, d: number) => keep(new THREE.BoxGeometry(w, h, d));

  for (const bay of bays) {
    const g = new THREE.Group();
    const th = thetaOf(bay.index);
    g.position.set(RADIUS * Math.sin(th), 0, -RADIUS * Math.cos(th));
    g.rotation.y = -th;
    scene.add(g);
    groups.push(g);
    for (const f of bay.fixtures) {
      let m: THREE.Mesh | null = null;
      if (f.kind === "slab") {
        m = new THREE.Mesh(box(f.w, f.t, f.d), kilnMat);
        m.position.set(f.x, f.y - f.t / 2, f.d / 2 + 0.01);
      } else if (f.kind === "post") {
        m = new THREE.Mesh(keep(new THREE.CylinderGeometry(f.r, f.r * 1.04, f.y1 - f.y0, 18)), postMat);
        m.position.set(f.x, (f.y0 + f.y1) / 2, f.z + 0.01);
      } else if (f.kind === "shelf") {
        m = new THREE.Mesh(box(f.w, f.t, f.d), shelfMat);
        m.position.set(f.x, f.y - f.t / 2, f.d / 2);
      } else if (f.kind === "plinth") {
        m = new THREE.Mesh(box(f.w, f.h, f.d), shelfMat);
        m.position.set(f.x, f.h / 2, f.z);
      } else if (f.kind === "board") {
        m = new THREE.Mesh(box(f.w, f.t, f.d), woodMat);
        m.position.set(f.x, f.y - f.t / 2, f.d / 2);
      } else if (f.kind === "batten") {
        m = new THREE.Mesh(box(f.w, 0.05, 0.022), woodMat);
        m.position.set(f.x, f.y + 0.012, 0.011);
      } else if (f.kind === "nail") {
        m = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.0055, 0.0055, 0.05, 8)), nailMat);
        m.rotation.x = Math.PI / 2;
        m.position.set(f.x, f.y, 0.03);
      }
      if (m) {
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      }
    }
  }

  // Front textures first; the turned photo loads when a piece is brought forward.
  const allItems = bays.flatMap(b => b.items.map(it => ({ bay: b, it })));
  const fronts = await Promise.all(allItems.map(({ it }) => loadTex(it.src)));
  const glosses = await Promise.all(allItems.map(({ it }) => (it.gloss ? loadTex(it.gloss, false).catch(() => null) : Promise.resolve(null))));

  allItems.forEach(({ bay, it }, idx) => {
    const tex = fronts[idx];
    const pic = it.pic;
    const boxH = pic.box[3] - pic.box[1];
    const planeH = it.bodyH / boxH;
    const planeW = planeH * (pic.w / pic.h);
    const pivotU = (pic.box[0] + pic.box[2]) / 2;
    const pivotV = it.kind === "tile" ? pic.box[1] + boxH * 0.1 : pic.box[3];
    const bend = it.kind === "tile" ? 0.004 : Math.min(0.045, it.bodyW * 0.12);
    const geo = keep(piecePlane(planeW, planeH, pivotU, pivotV, bend));
    const { mat, uniforms } = pieceMaterial({ map: tex, gloss: glosses[idx], glossAmt: it.glossAmt, box: pic.box, light });
    keep(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(it.x, it.y, it.z);
    mesh.castShadow = true;
    const depth = keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 }));
    mesh.customDepthMaterial = depth;
    groups[bay.index].add(mesh);

    let contact: THREE.Mesh | null = null;
    let contactMat: THREE.MeshBasicMaterial | null = null;
    if (it.kind !== "tile") {
      contactMat = keep(
        new THREE.MeshBasicMaterial({ color: "#2b2420", alphaMap: contactTex, transparent: true, opacity: 0.42, depthWrite: false }),
      );
      contactMat.polygonOffset = true;
      contactMat.polygonOffsetFactor = -2;
      contact = new THREE.Mesh(keep(new THREE.PlaneGeometry(it.bodyW * 1.08, Math.min(0.2, it.bodyW * 0.42))), contactMat);
      contact.rotation.x = -Math.PI / 2;
      contact.position.set(it.x + 0.018, it.y + 0.002, it.z);
      contact.renderOrder = 1;
      groups[bay.index].add(contact);
    }

    // Small alpha copy for hit testing, so clicks on empty corners of the plane pass through.
    let alpha: ItemState["alpha"] = null;
    try {
      const img = tex.image as CanvasImageSource & { width: number; height: number };
      const w = 96;
      const h = Math.max(8, Math.round((img.height / img.width) * w));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      const a = new Uint8ClampedArray(w * h);
      for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3];
      alpha = { data: a, w, h };
    } catch {
      alpha = null;
    }

    const key = `${it.kind}:${it.id}`;
    const st: ItemState = {
      key, item: it, bay, group: groups[bay.index], mesh, u: uniforms, contact, contactMat, alpha,
      hover: 0, hoverTarget: 0, wobbleT: 10, wobbleAmp: 0, lift: 0, liftTarget: 0, tint: 0, tintTarget: 0, sideLoaded: false,
    };
    mesh.userData.key = key;
    states.push(st);
    byKey.set(key, st);
  });
  const meshes = states.map(s => s.mesh);

  // ── Veil for focus mode ───────────────────────────────────────────────
  const veilMat = keep(new THREE.MeshBasicMaterial({ color: "#ECE9E4", transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  const veil = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), veilMat);
  veil.renderOrder = 900;
  veil.position.z = -(FOCUS_DIST + 0.6);
  veil.visible = false;
  camera.add(veil);

  // ── Camera framing ────────────────────────────────────────────────────
  type Frame = { D: number; lx: number; ly: number; cy: number };
  let frames: Frame[] = [];
  let W = 1;
  let H = 1;
  const tanV = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

  function fit() {
    const parent = canvas.parentElement!;
    W = Math.max(1, parent.clientWidth);
    H = Math.max(1, parent.clientHeight);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    const tv = tanV();
    const th = tv * camera.aspect;
    frames = bays.map(b => {
      const ins = opts.insets(b.index);
      const left = -1 + (2 * ins.left) / W;
      const right = 1 - (2 * ins.right) / W;
      const top = 1 - (2 * ins.top) / H;
      const bottom = -1 + (2 * ins.bottom) / H;
      const [x0, x1, y0, y1] = b.bounds;
      const m = mobile ? 0.06 : 0.12;
      const bw = x1 - x0 + 2 * m;
      const bh = y1 - y0 + 2 * m;
      const D = clamp(Math.max(bw / ((right - left) * th), bh / ((top - bottom) * tv)), 2.2, 9);
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const ncx = (left + right) / 2;
      const ncy = (top + bottom) / 2;
      return { D, lx: cx - ncx * D * th, ly: cy - ncy * D * tv, cy };
    });
    const vh = 2 * (FOCUS_DIST + 0.6) * tv * 1.3;
    veil.scale.set(vh * camera.aspect, vh, 1);
    dirty = true;
    renderer.shadowMap.needsUpdate = true;
  }

  // ── State ─────────────────────────────────────────────────────────────
  let s = clamp(opts.startSection, 0, N - 1);
  let tween: { from: number; to: number; t: number; dur: number; bump: number } | null = null;
  let dirty = true;
  let lastSection = Math.round(s);
  let drift = { x: 0, y: 0, tx: 0, ty: 0 };
  let hovered: ItemState | null = null;
  let commissionForm: string | null = null;
  let commissionGlaze: string | null = null;

  type Focus = { st: ItemState; t: number; dir: 1 | -1; area: FocusArea; clock: number; turn: number; dragTurn: number | null };
  let focus: Focus | null = null;
  const returning: Focus[] = [];
  let veilAmt = 0;

  // ── Camera from s ─────────────────────────────────────────────────────
  const tmpV = new THREE.Vector3();
  const look = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const focusPoint = new THREE.Vector3();
  const lastLight = new THREE.Vector3(1e9, 0, 0);

  function basis(theta: number) {
    return {
      t: new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta)),
      n: new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta)),
      wall: new THREE.Vector3(RADIUS * Math.sin(theta), 0, -RADIUS * Math.cos(theta)),
    };
  }

  function placeCamera() {
    const sc = clamp(s, -0.35, N - 1 + 0.35);
    const i0 = clamp(Math.floor(sc), 0, N - 2);
    const f = sc - i0;
    const a = frames[i0];
    const b = frames[i0 + 1] ?? a;
    const fl = clamp(f, 0, 1);
    let D = a.D + (b.D - a.D) * fl + 0.55 * Math.sin(Math.PI * fl);
    if (tween) D += tween.bump * Math.sin(Math.PI * clamp(tween.t, 0, 1));
    const lx = a.lx + (b.lx - a.lx) * fl;
    const ly = a.ly + (b.ly - a.ly) * fl;
    const theta = (sc - (N - 1) / 2) * DTHETA;
    const { t, n, wall } = basis(theta);
    const dr = fx.pointerDrift;
    look.copy(wall).addScaledVector(t, lx + drift.x * dr * 0.25).setY(ly);
    camPos.copy(look).addScaledVector(n, D).addScaledVector(t, drift.x * dr);
    camPos.y = ly + (mobile ? 0.1 : 0.16) - drift.y * dr * 0.5;
    camera.position.copy(camPos);
    camera.lookAt(look);
    camera.updateMatrixWorld();

    // Light turns with the walls so every wall gets the same afternoon rake.
    const cy = a.cy + (b.cy - a.cy) * fl;
    focusPoint.copy(wall).addScaledVector(t, lx).setY(cy);
    const ld = tmpV.set(0, 0, 0).addScaledVector(t, lightLocal.x).addScaledVector(n, lightLocal.z).setY(lightLocal.y).normalize();
    light.uLightDir.value.copy(ld);
    sun.position.copy(focusPoint).addScaledVector(ld, 10);
    sun.target.position.copy(focusPoint);
    sun.target.updateMatrixWorld();
    if (sun.position.distanceToSquared(lastLight) > 1e-7) {
      lastLight.copy(sun.position);
      renderer.shadowMap.needsUpdate = true;
    }
  }

  function project(world: THREE.Vector3) {
    tmpV.copy(world).project(camera);
    return { x: ((tmpV.x + 1) / 2) * W, y: ((1 - tmpV.y) / 2) * H, z: tmpV.z };
  }

  // ── Focus target in world space ───────────────────────────────────────
  const fPos = new THREE.Vector3();
  const fQuat = new THREE.Quaternion();
  function focusTarget(f: Focus) {
    const tv = tanV();
    const th = tv * camera.aspect;
    const a = f.area;
    const ncx = ((a.x + a.w / 2) / W) * 2 - 1;
    const ncy = 1 - ((a.y + a.h / 2) / H) * 2;
    const hWorld = ((a.h * (mobile ? 0.7 : 0.6)) / H) * 2 * FOCUS_DIST * tv;
    const wWorld = ((a.w * 0.78) / W) * 2 * FOCUS_DIST * th;
    const it = f.st.item;
    const k = Math.min(hWorld / it.bodyH, wWorld / it.bodyW);
    const local = new THREE.Vector3(ncx * FOCUS_DIST * th, ncy * FOCUS_DIST * tv - (it.bodyH * k) / 2, -FOCUS_DIST);
    fPos.copy(local).applyMatrix4(camera.matrixWorld);
    fQuat.copy(camera.quaternion);
    return k;
  }

  const homePos = new THREE.Vector3();
  const homeQuat = new THREE.Quaternion();
  const homeScale = new THREE.Vector3();
  function home(st: ItemState) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(st.item.x, st.item.y + st.lift * 0.06, st.item.z),
      new THREE.Quaternion(),
      new THREE.Vector3(1, 1, 1),
    );
    m.premultiply(st.group.matrixWorld);
    m.decompose(homePos, homeQuat, homeScale);
  }

  function startFocus(st: ItemState, area: FocusArea) {
    if (focus && focus.st === st) {
      focus.area = area;
      return;
    }
    if (focus) {
      focus.dir = -1;
      returning.push(focus);
    }
    const idx = returning.findIndex(r => r.st === st);
    if (idx >= 0) returning.splice(idx, 1);
    scene.attach(st.mesh);
    const mat = st.mesh.material as THREE.ShaderMaterial;
    mat.depthTest = false;
    st.mesh.renderOrder = 1000;
    st.mesh.castShadow = false;
    focus = { st, t: 0, dir: 1, area, clock: 0, turn: 0, dragTurn: null };
    if (st.item.side && !st.sideLoaded) {
      loadTex(st.item.side)
        .then(t => {
          st.u.uMap2.value = t;
          st.sideLoaded = true;
          dirty = true;
        })
        .catch(() => undefined);
    }
    veil.visible = true;
    renderer.shadowMap.needsUpdate = true;
  }

  function endFocus() {
    if (!focus) return;
    focus.dir = -1;
    returning.push(focus);
    focus = null;
  }

  function settle(f: Focus) {
    const st = f.st;
    st.group.attach(st.mesh);
    st.mesh.position.set(st.item.x, st.item.y + st.lift * 0.06, st.item.z);
    st.mesh.quaternion.identity();
    st.mesh.scale.set(1, 1, 1);
    const mat = st.mesh.material as THREE.ShaderMaterial;
    mat.depthTest = true;
    st.mesh.renderOrder = 0;
    st.mesh.castShadow = true;
    st.u.uTurn.value = 0;
    renderer.shadowMap.needsUpdate = true;
  }

  // ── Per-frame update ──────────────────────────────────────────────────
  const fromPos = new THREE.Vector3();
  const fromQuat = new THREE.Quaternion();
  function update(dt: number) {
    let moving = false;

    if (tween) {
      tween.t += dt / tween.dur;
      const e = easeInOut(clamp(tween.t, 0, 1));
      s = tween.from + (tween.to - tween.from) * e;
      if (tween.t >= 1) {
        s = tween.to;
        tween = null;
      }
      moving = true;
    }

    drift.x += (drift.tx - drift.x) * Math.min(1, dt * 4);
    drift.y += (drift.ty - drift.y) * Math.min(1, dt * 4);
    if (Math.abs(drift.tx - drift.x) + Math.abs(drift.ty - drift.y) > 0.0005) moving = true;

    placeCamera();
    on.progress(s);
    const sec = Math.round(clamp(s, 0, N - 1));
    if (!tween && !dragging && sec !== lastSection) {
      lastSection = sec;
      on.section(sec);
    }

    // Items: hover lift, rocking, selection lift, glaze tint.
    for (const st of states) {
      if (focus?.st === st || returning.some(r => r.st === st)) continue;
      const it = st.item;
      const ph = st.hover;
      st.hover += (st.hoverTarget - st.hover) * Math.min(1, dt * 10);
      const pl = st.lift;
      st.lift += (st.liftTarget - st.lift) * Math.min(1, dt * 7);
      const pt = st.tint;
      st.tint += (st.tintTarget - st.tint) * Math.min(1, dt * 5);
      let angle = 0;
      if (st.wobbleT < 6) {
        st.wobbleT += dt;
        const tile = it.kind === "tile";
        const w = tile ? 5.2 : 10.5;
        const decay = tile ? 1.1 : 3.0;
        angle = st.wobbleAmp * Math.exp(-st.wobbleT * decay) * Math.sin(st.wobbleT * w);
        moving = true;
      }
      st.mesh.rotation.z = angle;
      st.mesh.position.y = it.y + st.lift * (it.kind === "tile" ? 0 : 0.06) + st.hover * 0.006;
      st.mesh.position.z = it.z + (it.kind === "tile" ? st.lift * 0.03 : 0);
      st.u.uBright.value = 1 + st.hover * 0.04 + (it.kind === "tile" ? st.lift * 0.04 : 0);
      st.u.uTintAmt.value = st.tint * 0.82;
      if (st.contact && st.contactMat) {
        st.contactMat.opacity = 0.42 * (1 - st.lift * 0.55);
        st.contact.scale.setScalar(1 + st.lift * 0.25);
      }
      if (Math.abs(st.hover - ph) + Math.abs(st.lift - pl) + Math.abs(st.tint - pt) > 0.0004) moving = true;
      if (Math.abs(st.lift - pl) > 0.0004 || angle !== 0) renderer.shadowMap.needsUpdate = true;
    }

    // Focused piece: fly in, then turn slowly front ↔ side.
    if (focus) {
      const f = focus;
      f.t = Math.min(1, f.t + dt / 0.62);
      const k = focusTarget(f);
      home(f.st);
      const e = easeInOut(f.t);
      fromPos.copy(homePos);
      fromQuat.copy(homeQuat);
      f.st.mesh.position.lerpVectors(fromPos, fPos, e);
      f.st.mesh.quaternion.slerpQuaternions(fromQuat, fQuat, e);
      f.st.mesh.scale.setScalar(1 + (k - 1) * e);
      f.st.mesh.rotation.z += 0;
      if (f.dragTurn != null) {
        f.turn = f.dragTurn;
      } else if (f.t >= 1 && f.st.sideLoaded && fx.turnSeconds > 0) {
        f.clock += dt;
        const T = fx.turnSeconds;
        const hold1 = 0.9, hold2 = 1.6, hold3 = 2.8;
        const cycle = hold1 + T + hold2 + T + hold3;
        const c = f.clock % cycle;
        if (c < hold1) f.turn = 0;
        else if (c < hold1 + T) f.turn = easeInOut((c - hold1) / T);
        else if (c < hold1 + T + hold2) f.turn = 1;
        else if (c < hold1 + 2 * T + hold2) f.turn = 1 - easeInOut((c - hold1 - T - hold2) / T);
        else f.turn = 0;
      }
      f.st.u.uTurn.value = f.turn;
      f.st.u.uBright.value = 1.02;
      moving = true;
    }
    for (let i = returning.length - 1; i >= 0; i--) {
      const r = returning[i];
      r.t = Math.max(0, r.t - dt / 0.5);
      const k = focusTarget(r);
      home(r.st);
      const e = easeInOut(r.t);
      r.st.mesh.position.lerpVectors(homePos, fPos, e);
      r.st.mesh.quaternion.slerpQuaternions(homeQuat, fQuat, e);
      r.st.mesh.scale.setScalar(1 + (k - 1) * e);
      r.turn *= Math.max(0, 1 - dt * 6);
      r.st.u.uTurn.value = r.turn;
      if (r.t <= 0) {
        settle(r);
        returning.splice(i, 1);
      }
      moving = true;
    }

    const vt = focus ? easeInOut(focus.t) : returning.reduce((m, r) => Math.max(m, easeInOut(r.t)), 0);
    if (Math.abs(vt - veilAmt) > 0.0005) moving = true;
    veilAmt = vt;
    veilMat.opacity = veilAmt * (mobile ? 0.86 : 0.66);
    veil.visible = veilAmt > 0.002;

    // DOM anchors: hover label under the piece, headline painted on the first wall.
    if (opts.labelEl) {
      if (hovered && !focus) {
        const it = hovered.item;
        const p = new THREE.Vector3(it.x, it.kind === "tile" ? it.y - it.bodyH - 0.03 : it.y - 0.07, it.z + 0.1);
        hovered.group.localToWorld(p);
        const q = project(p);
        opts.labelEl.style.transform = `translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, 0) translate(-50%, 0)`;
      }
    }
    if (opts.headlineEl) {
      const hb = bays.find(b => b.headline);
      if (hb?.headline) {
        const p = new THREE.Vector3(hb.headline.x, hb.headline.y, 0.02);
        groups[hb.index].localToWorld(p);
        const q = project(p);
        const dist = camera.position.distanceTo(p);
        const ppm = H / 2 / (dist * tanV());
        const size = clamp((mobile ? 0.155 : 0.2) * ppm, mobile ? 40 : 56, mobile ? 64 : 128);
        const el = opts.headlineEl;
        const shift = hb.headline.align === "right" ? "translate(-100%, -50%)" : "translate(-50%, -100%)";
        el.style.transform = `translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, 0) ${shift}`;
        el.style.fontSize = `${size.toFixed(1)}px`;
        el.style.opacity = String(clamp(1 - Math.abs(s - hb.index) * 1.8, 0, 1) * Math.max(0, 1 - veilAmt * 1.6));
      }
    }
    return moving;
  }

  // ── Picking ───────────────────────────────────────────────────────────
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(clientX: number, clientY: number, only?: THREE.Object3D[]): ItemState | null {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(only ?? meshes, false);
    for (const h of hits) {
      const st = byKey.get(h.object.userData.key);
      if (!st || !h.uv) continue;
      if (!st.alpha) return st;
      const ax = clamp(Math.floor(h.uv.x * st.alpha.w), 0, st.alpha.w - 1);
      const ay = clamp(Math.floor((1 - h.uv.y) * st.alpha.h), 0, st.alpha.h - 1);
      if (st.alpha.data[ay * st.alpha.w + ax] > 70) return st;
    }
    return null;
  }

  function setHover(st: ItemState | null) {
    if (st === hovered) return;
    if (hovered) hovered.hoverTarget = 0;
    hovered = st;
    if (st) {
      st.hoverTarget = 1;
      if (st.wobbleT > 0.8) {
        st.wobbleT = 0;
        st.wobbleAmp = st.item.kind === "tile" ? 0.07 : 0.03;
      }
    }
    canvas.style.cursor = st ? "pointer" : focus ? "default" : "grab";
    on.hover(st ? st.item.id : null, st ? st.item.kind : null);
    dirty = true;
  }

  // ── Input ─────────────────────────────────────────────────────────────
  let down: { x: number; y: number; s0: number; t: number; id: number; turn0: number; onFocus: boolean } | null = null;
  let dragging = false;
  let vel = 0;
  let lastMove = { x: 0, t: 0 };
  const pxPerBay = () => W * (mobile ? 0.85 : 0.62);

  function snapTo(target: number, bumpBays = 1) {
    const to = clamp(Math.round(target), 0, N - 1);
    const dist = Math.abs(to - s);
    if (dist < 0.0005) {
      s = to;
      dirty = true;
      return;
    }
    const dur = clamp(fx.moveSeconds * (0.55 + 0.45 * Math.min(1, dist)) + 0.12 * Math.max(0, dist - 1), 0.35, 1.35);
    tween = { from: s, to, t: 0, dur, bump: 0.35 * Math.max(0, bumpBays - 1) };
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const onFocus = !!focus && !!pick(e.clientX, e.clientY, [focus.st.mesh]);
    down = { x: e.clientX, y: e.clientY, s0: s, t: performance.now(), id: e.pointerId, turn0: focus?.turn ?? 0, onFocus };
    dragging = false;
    vel = 0;
    lastMove = { x: e.clientX, t: performance.now() };
    if (!focus) canvas.style.cursor = "grabbing";
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && !mobile) {
      drift.tx = (e.clientX / W) * 2 - 1;
      drift.ty = (e.clientY / H) * 2 - 1;
    }
    if (down && down.id === e.pointerId) {
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      if (!dragging && Math.hypot(dx, dy) > 7) dragging = true;
      if (dragging) {
        if (focus) {
          if (down.onFocus && !mobile) {
            focus.dragTurn = clamp(down.turn0 - dx / 260, 0, 1);
            dirty = true;
          }
        } else {
          tween = null;
          let ns = down.s0 - dx / pxPerBay();
          if (ns < 0) ns = ns * 0.35;
          if (ns > N - 1) ns = N - 1 + (ns - (N - 1)) * 0.35;
          s = ns;
          const now = performance.now();
          const dtm = Math.max(1, now - lastMove.t);
          vel = 0.8 * vel + 0.2 * ((-(e.clientX - lastMove.x) / pxPerBay()) / dtm) * 1000;
          lastMove = { x: e.clientX, t: now };
          if (hovered) setHover(null);
          dirty = true;
        }
      }
      return;
    }
    if (e.pointerType === "mouse") {
      const st = focus ? null : pick(e.clientX, e.clientY);
      setHover(st);
      if (focus) canvas.style.cursor = pick(e.clientX, e.clientY, [focus.st.mesh]) ? "ew-resize" : "default";
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!down || down.id !== e.pointerId) return;
    const d = down;
    down = null;
    if (dragging) {
      dragging = false;
      if (focus) {
        if (d.onFocus && !mobile && focus.dragTurn != null) {
          const ft = focus;
          ft.turn = ft.dragTurn!;
          ft.dragTurn = null;
          ft.clock = ft.turn > 0.5 ? 0.9 + fx.turnSeconds : 0;
          ft.turn = ft.turn > 0.5 ? 1 : 0;
        } else {
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 50) on.swipe(dx < 0 ? 1 : -1);
        }
      } else {
        snapTo(s + clamp(vel, -3, 3) * 0.22);
      }
      canvas.style.cursor = focus ? "default" : "grab";
      return;
    }
    // A click / tap.
    if (focus) {
      if (pick(e.clientX, e.clientY, [focus.st.mesh])) {
        const ft = focus;
        if (ft.st.sideLoaded) {
          ft.clock = ft.turn > 0.5 ? 0.9 + 2 * fx.turnSeconds + 1.6 : 0.9;
        }
      } else on.background();
      return;
    }
    const st = pick(e.clientX, e.clientY);
    if (st) on.select(st.item.id, st.item.kind);
    else on.background();
    canvas.style.cursor = st ? "pointer" : "grab";
  };

  let wheelTimer = 0;
  const onWheel = (e: WheelEvent) => {
    if (focus) return;
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const unit = e.deltaMode === 1 ? 32 : 1;
    tween = null;
    s = clamp(s + (d * unit) / (mobile ? 700 : 900), -0.2, N - 1 + 0.2);
    dirty = true;
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(() => snapTo(s), 140);
  };

  const onLeave = () => {
    drift.tx = 0;
    drift.ty = 0;
    setHover(null);
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  let lost = false;
  const onLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    on.fail("context-lost");
  };
  canvas.addEventListener("webglcontextlost", onLost);

  // ── Loop ──────────────────────────────────────────────────────────────
  let raf = 0;
  let last = performance.now();
  let visible = true;
  const io = new IntersectionObserver(entries => {
    visible = entries.some(en => en.isIntersecting);
    if (visible) dirty = true;
  });
  io.observe(canvas);
  const onVis = () => {
    if (!document.hidden) {
      last = performance.now();
      dirty = true;
    }
  };
  document.addEventListener("visibilitychange", onVis);
  const ro = new ResizeObserver(() => fit());
  ro.observe(canvas.parentElement!);

  function render() {
    renderer.render(scene, camera);
  }

  let readySent = false;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (lost || document.hidden || !visible) {
      last = now;
      return;
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    let moving = false;
    try {
      moving = update(dt);
      if (moving || dirty) {
        render();
        dirty = false;
      }
    } catch (err) {
      cancelAnimationFrame(raf);
      on.fail(err instanceof Error ? err.message : "render");
      return;
    }
    if (!readySent) {
      readySent = true;
      // Let the first frame reach the screen before fading in.
      requestAnimationFrame(() => on.ready());
    }
  };

  fit();
  placeCamera();
  renderer.shadowMap.needsUpdate = true;
  // Compile shaders before the first visible frame.
  renderer.compile(scene, camera);
  raf = requestAnimationFrame(tick);

  // ── API ───────────────────────────────────────────────────────────────
  return {
    goTo(i) {
      if (focus) endFocus();
      const from = Math.round(s);
      snapTo(i, Math.abs(i - from));
    },
    focus(slug, area) {
      if (!slug) {
        endFocus();
        dirty = true;
        return;
      }
      const st = byKey.get(`piece:${slug}`);
      if (!st || !area) return;
      setHover(null);
      // Bring the camera to the wall the piece lives on, behind the veil.
      if (Math.round(s) !== st.bay.index || tween) snapTo(st.bay.index, Math.abs(st.bay.index - Math.round(s)));
      startFocus(st, area);
      dirty = true;
    },
    setCommission(form, glaze) {
      const changedGlaze = glaze !== commissionGlaze;
      const changedForm = form !== commissionForm;
      commissionForm = form;
      commissionGlaze = glaze;
      const tint = glaze ? new THREE.Color(glazeById(glaze as GlazeId).swatch) : null;
      for (const st of states) {
        if (st.item.kind === "form") {
          st.liftTarget = st.item.id === form ? 1 : 0;
          const chosen = st.item.id === form;
          if (tint && chosen) st.u.uTint.value.copy(tint);
          st.tintTarget = tint && chosen ? 1 : 0;
          st.u.uGlossAmt.value = glaze && chosen ? glazeById(glaze as GlazeId).gloss : 0.08;
          if (changedForm && st.item.id === form) {
            st.wobbleT = 0;
            st.wobbleAmp = 0.025;
          }
        }
        if (st.item.kind === "tile") {
          st.liftTarget = st.item.id === glaze ? 1 : 0;
          if (changedGlaze && st.item.id === glaze) {
            st.wobbleT = 0;
            st.wobbleAmp = 0.16;
          }
        }
      }
      renderer.shadowMap.needsUpdate = true;
      dirty = true;
    },
    refit() {
      fit();
    },
    dispose() {
      cancelAnimationFrame(raf);
      window.clearTimeout(wheelTimer);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("webglcontextlost", onLost);
      document.removeEventListener("visibilitychange", onVis);
      io.disconnect();
      ro.disconnect();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export { commission };
