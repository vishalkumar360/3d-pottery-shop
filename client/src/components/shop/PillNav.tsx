import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { scene } from "@shared/brand.config";

export type PillNavHandle = { setProgress(s: number): void };

type Props = {
  active: number;
  onGo(i: number): void;
  mobile: boolean;
  hidden?: boolean;
};

/** Bottom pill nav, one pill per wall. The dark pill slides with the camera. */
export const PillNav = forwardRef<PillNavHandle, Props>(function PillNav({ active, onGo, mobile, hidden }, ref) {
  const wrap = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const progress = useRef(active);
  const rects = useRef<{ x: number; w: number }[]>([]);

  const measure = useCallback(() => {
    const base = wrap.current?.getBoundingClientRect();
    if (!base) return;
    rects.current = btns.current.map(b => {
      const r = b?.getBoundingClientRect();
      return r ? { x: r.left - base.left, w: r.width } : { x: 0, w: 0 };
    });
  }, []);

  const paint = useCallback((s: number) => {
    const el = ind.current;
    const r = rects.current;
    if (!el || !r.length) return;
    const c = Math.min(r.length - 1, Math.max(0, s));
    const i0 = Math.floor(c);
    const i1 = Math.min(r.length - 1, i0 + 1);
    const f = c - i0;
    const x = r[i0].x + (r[i1].x - r[i0].x) * f;
    const w = r[i0].w + (r[i1].w - r[i0].w) * f;
    el.style.transform = `translateX(${x.toFixed(1)}px)`;
    el.style.width = `${w.toFixed(1)}px`;
    // Each label turns light exactly as much as the dark pill covers it.
    btns.current.forEach((b, i) => {
      const br = r[i];
      if (!b || !br || !br.w) return;
      const cover = Math.max(0, Math.min(x + w, br.x + br.w) - Math.max(x, br.x)) / br.w;
      b.style.color = `color-mix(in srgb, var(--color-paper) ${(cover * 100).toFixed(0)}%, color-mix(in srgb, var(--color-iron) 80%, transparent))`;
    });
  }, []);

  useImperativeHandle(ref, () => ({
    setProgress(s: number) {
      progress.current = s;
      paint(s);
    },
  }));

  useLayoutEffect(() => {
    measure();
    paint(progress.current);
  }, [measure, paint, mobile]);

  useEffect(() => {
    const onResize = () => {
      measure();
      paint(progress.current);
    };
    window.addEventListener("resize", onResize);
    document.fonts?.ready.then(onResize).catch(() => undefined);
    return () => window.removeEventListener("resize", onResize);
  }, [measure, paint]);

  return (
    <nav
      aria-label="Studio walls"
      className={`fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(14px,env(safe-area-inset-bottom))] transition-all duration-300 md:pb-7 ${
        hidden ? "pointer-events-none translate-y-6 opacity-0" : "opacity-100"
      }`}
    >
      <div ref={wrap} className={`glass no-scrollbar relative flex max-w-full overflow-x-auto rounded-full p-1.5 ${mobile ? "w-full" : ""}`}>
        <span
          ref={ind}
          aria-hidden
          className="absolute bottom-1.5 left-0 top-1.5 rounded-full bg-iron shadow-[0_6px_18px_-8px_rgba(58,53,50,.7)]"
          style={{ width: 0 }}
        />
        {scene.sections.map((sec, i) => (
          <button
            key={sec.id}
            ref={el => {
              btns.current[i] = el;
            }}
            type="button"
            onClick={() => onGo(i)}
            aria-current={i === active ? "true" : undefined}
            className={`relative z-10 h-14 whitespace-nowrap rounded-full font-medium text-iron/80 ${mobile ? "min-w-14 flex-1 px-2" : "shrink-0 px-6 text-lg"}`}
          >
            {mobile ? sec.short : sec.label}
          </button>
        ))}
      </div>
    </nav>
  );
});
