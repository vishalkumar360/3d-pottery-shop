import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { brand, commission, formatUSD, glazeById, scene, type GlazeId } from "@shared/brand.config";
import type { FocusArea, Insets, Studio } from "@/scene/studio";
import { fromPrice, useCatalog } from "@/lib/catalog";
import { Header } from "./Header";
import { PillNav, type PillNavHandle } from "./PillNav";
import { PiecePanel, siblingPieces } from "./PiecePanel";
import { CommissionForm } from "./CommissionForm";

type ItemKind = "piece" | "form" | "tile";
const COMMISSION = scene.sections.findIndex(s => s.id === "commission");

const panelWidth = () => Math.min(460, window.innerWidth * 0.36);

/** The 3D studio with all shop UI floating over it. Calls onFail to fall back to the still shelves. */
export function SceneShop({ mobile, onFail }: { mobile: boolean; onFail(reason: string): void }) {
  const catalog = useCatalog();
  const hostRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const headlineRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<PillNavHandle>(null);
  const studioRef = useRef<Studio | null>(null);
  const readyRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [section, setSection] = useState(0);
  const [hover, setHover] = useState<{ id: string; kind: ItemKind } | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [form, setForm] = useState<string>(commission.forms[0].id);
  const [glaze, setGlaze] = useState<string>(commission.glazes[0].id);
  const [sheet, setSheet] = useState(false);

  const insets = useCallback(
    (bay: number): Insets => {
      if (mobile) return { top: 84, right: 12, bottom: bay === COMMISSION ? 196 : 100, left: 12 };
      return { top: 112, right: bay === COMMISSION ? panelWidth() + 72 : 80, bottom: 136, left: 80 };
    },
    [mobile],
  );

  const area = useCallback((): FocusArea => {
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (mobile) {
      const top = 70;
      return { x: 0, y: top, w: W, h: H * 0.48 - top - 6 };
    }
    const right = panelWidth() + 24 + 104;
    return { x: 104, y: 96, w: W - right - 104, h: H - 96 - 32 };
  }, [mobile]);

  const order = catalog.visible.map(p => p.slug);

  const openPiece = useCallback(
    (slug: string) => {
      setFocus(slug);
      setHover(null);
      studioRef.current?.focus(slug, area());
    },
    [area],
  );
  const closePiece = useCallback(() => {
    setFocus(null);
    studioRef.current?.focus(null);
  }, []);
  const step = useCallback(
    (dir: 1 | -1) => {
      if (!focus) return;
      const i = order.indexOf(focus);
      const next = order[(i + dir + order.length) % order.length];
      if (next) openPiece(next);
    },
    [focus, order, openPiece],
  );
  const go = useCallback(
    (i: number) => {
      const t = Math.max(0, Math.min(scene.sections.length - 1, i));
      setFocus(null);
      setSheet(false);
      setSection(t);
      studioRef.current?.goTo(t);
    },
    [],
  );

  // Latest handlers for the scene's callbacks.
  const handlers = useRef({ select: (_id: string, _k: ItemKind) => {}, background: () => {}, swipe: (_d: 1 | -1) => {} });
  handlers.current = {
    select(id, kind) {
      if (kind === "piece") openPiece(id);
      else if (kind === "form") setForm(id);
      else setGlaze(id);
    },
    background() {
      if (focus) closePiece();
    },
    swipe(d) {
      if (focus) step(d);
    },
  };

  const fail = useCallback(
    (reason: string) => {
      console.warn("[studio] falling back to still shelves:", reason);
      onFail(reason);
    },
    [onFail],
  );

  useEffect(() => {
    if (!catalog.settled) return;
    const host = hostRef.current;
    if (!host) return;
    // A fresh canvas per run, so an older engine never shares its GL context.
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 block h-full w-full touch-none select-none";
    canvas.style.cursor = "grab";
    host.appendChild(canvas);
    let dead = false;
    let st: Studio | null = null;
    const timeout = window.setTimeout(() => {
      if (!readyRef.current) fail("timeout");
    }, 25000);
    (async () => {
      try {
        const { createStudio } = await import("@/scene/studio");
        if (dead) return;
        st = await createStudio({
          canvas,
          mobile,
          startSection: 0,
          insets,
          labelEl: labelRef.current,
          headlineEl: headlineRef.current,
          hidden: catalog.hidden,
          on: {
            ready: () => {
              if (dead) return;
              readyRef.current = true;
              setReady(true);
              document.documentElement.dataset.scene = "ready";
            },
            fail: r => {
              if (!dead) fail(r);
            },
            progress: s => navRef.current?.setProgress(s),
            section: i => setSection(i),
            hover: (id, kind) => setHover(id && kind ? { id, kind } : null),
            select: (id, kind) => handlers.current.select(id, kind),
            background: () => handlers.current.background(),
            swipe: d => handlers.current.swipe(d),
          },
        });
        if (dead) {
          st.dispose();
          return;
        }
        studioRef.current = st;
      } catch (err) {
        if (!dead) fail(err instanceof Error ? err.message : "load");
      }
    })();
    return () => {
      dead = true;
      window.clearTimeout(timeout);
      st?.dispose();
      canvas.remove();
      studioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog.settled, mobile]);

  useEffect(() => {
    if (ready) studioRef.current?.setCommission(form, glaze);
  }, [form, glaze, ready]);

  // /?piece=<slug> opens that piece once the studio is ready (restock notes link here).
  useEffect(() => {
    if (!ready) return;
    const slug = new URLSearchParams(window.location.search).get("piece");
    if (slug && catalog.get(slug) && !catalog.hidden.has(slug)) window.setTimeout(() => openPiece(slug), 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    if (!focus) return;
    const onResize = () => studioRef.current?.focus(focus, area());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [focus, area]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "Escape") {
        if (focus) closePiece();
        else if (sheet) setSheet(false);
      } else if (e.key === "ArrowRight") {
        if (focus) step(1);
        else go(section + 1);
      } else if (e.key === "ArrowLeft") {
        if (focus) step(-1);
        else go(section - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus, sheet, section, step, go, closePiece]);

  const focused = focus ? catalog.get(focus) ?? null : null;
  const siblings = useMemo(() => (focus ? siblingPieces(focus, catalog.visible) : []), [focus, catalog.visible]);
  const label = labelFor(hover, catalog.get);
  const atCommission = section === COMMISSION && !focus;
  const poster = mobile ? scene.poster.mobile : scene.poster.desktop;

  return (
    <div className="fixed inset-0 overflow-hidden bg-wall">
      <img
        src={poster}
        alt=""
        aria-hidden
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${ready ? "opacity-0 delay-500" : "opacity-100"}`}
        onError={e => (e.currentTarget.style.display = "none")}
        draggable={false}
      />
      <div ref={hostRef} className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />

      <div
        ref={headlineRef}
        className={`pointer-events-none absolute left-0 top-0 z-10 text-iron will-change-transform ${mobile ? "text-center" : "text-right"}`}
        style={{ opacity: 0 }}
      >
        <h1 className="display whitespace-nowrap leading-[0.98]">
          {brand.headlineLines[0]}
          <br />
          {brand.headlineLines[1]}
        </h1>
        <p className={`mt-[0.45em] whitespace-nowrap font-sans text-iron/75 ${mobile ? "text-[max(16px,0.3em)]" : "text-[max(18px,0.26em)]"}`}>
          {brand.maker} · {brand.role.toLowerCase()} · {brand.city}
        </p>
      </div>

      <div ref={labelRef} className="pointer-events-none absolute left-0 top-0 z-20 will-change-transform" aria-hidden>
        <div
          className={`glass mt-3 flex items-baseline gap-3 whitespace-nowrap rounded-full px-5 py-2.5 text-lg transition-[opacity,transform] duration-200 ${
            label ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
          }`}
        >
          <span className="font-medium text-iron">{label?.name}</span>
          {label?.sub && <span className={label.sold ? "text-[#9C3D2E]" : "text-stone"}>{label.sub}</span>}
        </div>
      </div>

      <Header floating />

      {/* Neighbour arrows while a piece is forward. */}
      {focus && (
        <>
          <ArrowButton
            dir={-1}
            onClick={() => step(-1)}
            style={mobile ? { left: 8, top: window.innerHeight * 0.26 } : { left: 28, top: "50%" }}
          />
          <ArrowButton
            dir={1}
            onClick={() => step(1)}
            style={mobile ? { right: 8, top: window.innerHeight * 0.26 } : { right: panelWidth() + 24 + 28, top: "50%" }}
          />
        </>
      )}

      <PiecePanel piece={focused} siblings={siblings} mobile={mobile} onClose={closePiece} onPick={openPiece} />

      {/* Commission: docked panel on desktop, a peek card + sheet on phones. */}
      {!mobile && (
        <aside
          className={`glass fixed bottom-[112px] right-6 top-24 z-40 flex w-[min(460px,36vw)] flex-col rounded-[28px] transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(.2,.8,.2,1)] ${
            atCommission ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-[110%] opacity-0"
          }`}
          aria-hidden={!atCommission}
          inert={!atCommission}
        >
          <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-8 pb-8 pt-8">
            <h2 className="display text-[46px] leading-[1.02]">A set, made for you</h2>
            <p className="mb-8 mt-2 text-lg text-stone">
              {commission.minQty} to {commission.maxQty} pieces · from {commission.leadWeeks} weeks
            </p>
            <CommissionForm form={form} glaze={glaze} onForm={setForm} onGlaze={setGlaze} mobile={false} />
          </div>
        </aside>
      )}
      {mobile && (
        <>
          <div
            className={`fixed inset-x-3 bottom-[88px] z-30 transition-all duration-300 ${
              atCommission && !sheet ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
            }`}
            inert={!(atCommission && !sheet)}
          >
            <div className="glass flex items-center gap-3 rounded-[24px] p-2 pl-5">
              <div className="min-w-0 flex-1">
                <div className="display truncate text-[26px] leading-tight">
                  {commission.forms.find(f => f.id === form)?.name} set
                </div>
                <div className="truncate text-stone">{glazeById(glaze as GlazeId).name}</div>
              </div>
              <button
                type="button"
                onClick={() => setSheet(true)}
                className="h-14 shrink-0 rounded-full bg-cobalt px-5 font-medium text-paper"
              >
                Get a quote
              </button>
            </div>
          </div>
          <aside
            className={`fixed inset-x-0 bottom-0 z-40 flex h-[72dvh] flex-col rounded-t-[28px] bg-paper/95 shadow-[0_-20px_50px_-24px_rgba(58,53,50,.45)] backdrop-blur-xl transition-transform duration-[380ms] ease-[cubic-bezier(.2,.8,.2,1)] ${
              sheet && atCommission ? "translate-y-0" : "translate-y-[105%]"
            }`}
            aria-hidden={!(sheet && atCommission)}
            inert={!(sheet && atCommission)}
          >
            <div className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-iron/20" aria-hidden />
            <div className="flex items-start justify-between px-5 pt-2">
              <div>
                <h2 className="display text-[34px] leading-tight">A set, made for you</h2>
                <p className="text-stone">
                  {commission.minQty} to {commission.maxQty} pieces · from {commission.leadWeeks} weeks
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setSheet(false)} className="-mr-2 flex h-14 w-14 items-center justify-center rounded-full">
                <X className="h-6 w-6" strokeWidth={1.6} />
              </button>
            </div>
            <div className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-5">
              <CommissionForm form={form} glaze={glaze} onForm={setForm} onGlaze={setGlaze} mobile />
            </div>
          </aside>
        </>
      )}

      <PillNav ref={navRef} active={section} onGo={go} mobile={mobile} hidden={!!focus || (mobile && sheet && atCommission)} />

      {/* Keyboard and screen-reader route to every piece. */}
      <nav className="sr-only" aria-label="Pieces on the shelves">
        <ul>
          {catalog.visible.map(p => (
            <li key={p.slug}>
              <button type="button" onClick={() => openPiece(p.slug)}>
                {p.name}, {glazeById(p.glaze).name}, {p.stock > 0 ? formatUSD(fromPrice(p)) : "sold out"}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function labelFor(hover: { id: string; kind: ItemKind } | null, get: ReturnType<typeof useCatalog>["get"]) {
  if (!hover) return null;
  if (hover.kind === "piece") {
    const p = get(hover.id);
    if (!p) return null;
    return { name: p.name, sub: p.stock > 0 ? formatUSD(fromPrice(p)) : "Sold out", sold: p.stock <= 0 };
  }
  if (hover.kind === "form") {
    const f = commission.forms.find(x => x.id === hover.id);
    return f ? { name: f.name, sub: `from ${formatUSD(f.fromCents)}`, sold: false } : null;
  }
  const g = glazeById(hover.id as GlazeId);
  return { name: g.name, sub: null, sold: false };
}

function ArrowButton({ dir, onClick, style }: { dir: 1 | -1; onClick(): void; style: React.CSSProperties }) {
  const Icon = dir < 0 ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={dir < 0 ? "Previous piece" : "Next piece"}
      onClick={onClick}
      className="glass fixed z-30 flex h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full text-iron transition-transform hover:scale-105"
      style={style}
    >
      <Icon className="h-6 w-6" strokeWidth={1.6} />
    </button>
  );
}
