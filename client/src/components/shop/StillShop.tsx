import { useEffect, useMemo, useRef, useState } from "react";
import { brand, commission, formatUSD, glazeById, scene, type GlazeId } from "@shared/brand.config";
import { pieceBySlug as findPiece } from "@shared/brand.config";
import { fromPrice, useCatalog, type ShelfPiece } from "@/lib/catalog";
import { Header } from "./Header";
import { PillNav, type PillNavHandle } from "./PillNav";
import { PiecePanel, siblingPieces } from "./PiecePanel";
import { CommissionForm } from "./CommissionForm";

type Pic = { w: number; h: number; box: [number, number, number, number] };
type Manifest = { pieces: Record<string, { front: Pic }>; commission: Record<string, Pic> };

/**
 * The same walls without 3D: CSS shelves with the same cut-out photos. Used for ?still, reduced motion, Save-Data,
 * no WebGL2 and any scene error. Every part of the shop works here.
 */
export function StillShop({ mobile }: { mobile: boolean }) {
  const catalog = useCatalog();
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [focus, setFocus] = useState<string | null>(() => {
    const slug = new URLSearchParams(window.location.search).get("piece");
    return slug && findPiece(slug) ? slug : null;
  });
  const [active, setActive] = useState(0);
  const [form, setForm] = useState<string>(commission.forms[0].id);
  const [glaze, setGlaze] = useState<string>(commission.glazes[0].id);
  const navRef = useRef<PillNavHandle>(null);
  const sections = useRef<(HTMLElement | null)[]>([]);
  const k = mobile ? 15 : 21; // px per inch of real height

  useEffect(() => {
    fetch(scene.manifest)
      .then(r => r.json())
      .then(setManifest)
      .catch(() => setManifest({ pieces: {}, commission: {} }));
  }, []);

  useEffect(() => {
    const io = new IntersectionObserver(
      entries => {
        for (const en of entries) {
          if (en.isIntersecting) {
            const i = Number((en.target as HTMLElement).dataset.index);
            setActive(i);
            navRef.current?.setProgress(i);
          }
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    sections.current.forEach(s => s && io.observe(s));
    return () => io.disconnect();
  }, [manifest]);

  // A shared link to one piece opens on its shelf.
  const deepLinked = useRef(focus);
  useEffect(() => {
    const slug = deepLinked.current;
    if (!manifest || !slug) return;
    deepLinked.current = null;
    const sec = findPiece(slug)?.section;
    const i = scene.sections.findIndex(s => s.id === sec);
    if (i > 0) sections.current[i]?.scrollIntoView({ block: "start" });
  }, [manifest]);

  const go = (i: number) => {
    sections.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const focused = focus ? catalog.get(focus) ?? null : null;
  const siblings = useMemo(() => (focus ? siblingPieces(focus, catalog.visible) : []), [focus, catalog.visible]);

  return (
    <div className="min-h-screen bg-wall" style={{ backgroundImage: "linear-gradient(100deg, rgba(255,227,196,.38), rgba(255,255,255,0) 46%, rgba(160,170,180,.10))" }}>
      <Header />
      {scene.sections.map((sec, i) => {
        const rows = ((mobile ? sec.rows.mobile : sec.rows.desktop) as string[][]).slice().reverse();
        return (
          <section
            key={sec.id}
            id={`wall-${sec.id}`}
            data-index={i}
            ref={el => {
              sections.current[i] = el;
            }}
            className={`scroll-mt-4 px-4 md:px-10 ${i === 0 ? "pb-24 pt-10 md:pt-16" : "py-20 md:py-28"}`}
          >
            {i === 0 ? (
              <div className="mx-auto mb-14 max-w-5xl text-center md:mb-20">
                <h1 className="display text-[52px] leading-[0.98] md:text-[104px]">
                  {brand.headlineLines[0]}
                  <br />
                  {brand.headlineLines[1]}
                </h1>
                <p className="mt-5 text-iron/75 md:text-xl">
                  {brand.maker} · {brand.role.toLowerCase()} · {brand.city}
                </p>
              </div>
            ) : (
              <h2 className="display mx-auto mb-12 max-w-5xl text-center text-[44px] leading-none md:text-[64px]">{sec.label}</h2>
            )}

            {sec.fixture === "commission" ? (
              <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-start gap-12 md:grid-cols-[minmax(0,1fr)_460px]">
                <div className="min-w-0 space-y-14">
                  <div className="flex flex-wrap justify-center gap-4">
                    {commission.glazes.map(g => {
                      const pic = manifest?.commission[g.image.split("/").pop()!.replace(".webp", "")];
                      const on = g.id === glaze;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setGlaze(g.id)}
                          aria-pressed={on}
                          className={`flex flex-col items-center gap-2 rounded-2xl p-2 transition-transform ${on ? "-translate-y-1.5" : ""}`}
                        >
                          <span className="h-2 w-2 rounded-full bg-iron/60" aria-hidden />
                          <Cutout src={g.image} pic={pic} height={commission.tileHeightIn * k} />
                          <span className={`${on ? "font-medium text-iron" : "text-stone"}`}>{glazeById(g.id as GlazeId).name}</span>
                        </button>
                      );
                    })}
                  </div>
                  {(mobile ? [commission.forms.slice(0, 3), commission.forms.slice(3)] : [commission.forms]).map((group, gi) => (
                    <Shelf
                      key={gi}
                      items={group.map(f => ({
                        key: f.id,
                        src: f.image,
                        pic: manifest?.commission[f.image.split("/").pop()!.replace(".webp", "")],
                        height: f.heightIn * k,
                        name: f.name,
                        sub: `from ${formatUSD(f.fromCents)}`,
                        on: f.id === form,
                        onClick: () => setForm(f.id),
                      }))}
                      wood
                    />
                  ))}
                </div>
                <div className="glass min-w-0 rounded-[28px] p-6 md:p-8">
                  <h3 className="display text-[40px] leading-tight">A set, made for you</h3>
                  <p className="mb-8 mt-1 text-stone">
                    {commission.minQty} to {commission.maxQty} pieces · from {commission.leadWeeks} weeks
                  </p>
                  <CommissionForm form={form} glaze={glaze} onForm={setForm} onGlaze={setGlaze} mobile={mobile} />
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-5xl space-y-16">
                {rows.map((row, ri) => {
                  const items = row
                    .map(slug => catalog.get(slug))
                    .filter((p): p is ShelfPiece => !!p && !p.hidden)
                    .map(p => ({
                      key: p.slug,
                      src: p.photo.front,
                      pic: manifest?.pieces[p.slug]?.front,
                      height: p.heightIn * k,
                      name: p.name,
                      sub: p.stock > 0 ? formatUSD(fromPrice(p)) : "Sold out",
                      sold: p.stock <= 0,
                      on: p.slug === focus,
                      onClick: () => setFocus(p.slug),
                    }));
                  return items.length ? <Shelf key={ri} items={items} kiln={sec.fixture === "kiln"} /> : null;
                })}
              </div>
            )}
          </section>
        );
      })}
      <div className="h-28" />

      {focus && <button type="button" aria-label="Close" className="fixed inset-0 z-30 cursor-default bg-ash/40" onClick={() => setFocus(null)} />}
      <PiecePanel piece={focused} siblings={siblings} mobile={mobile} onClose={() => setFocus(null)} onPick={setFocus} />
      <PillNav ref={navRef} active={active} onGo={go} mobile={mobile} hidden={!!focus} />
    </div>
  );
}

type ShelfItem = {
  key: string;
  src: string;
  pic?: Pic;
  height: number;
  name: string;
  sub: string;
  sold?: boolean;
  on: boolean;
  onClick(): void;
};

function Shelf({ items, kiln, wood }: { items: ShelfItem[]; kiln?: boolean; wood?: boolean }) {
  const bar = wood
    ? "linear-gradient(#C49D78, #A57E5B)"
    : kiln
      ? "linear-gradient(#DCCBB6, #C2AE97)"
      : "linear-gradient(#D2CCC4, #B9B2A9)";
  return (
    <div className="grid justify-center gap-x-6 md:gap-x-12" style={{ gridTemplateColumns: `repeat(${items.length}, auto)` }}>
      {items.map((it, i) => (
        <button
          key={it.key}
          type="button"
          onClick={it.onClick}
          aria-label={`${it.name}, ${it.sub}`}
          className={`self-end transition-transform duration-300 hover:-translate-y-1 ${it.on ? "-translate-y-2" : ""}`}
          style={{ gridColumn: i + 1, gridRow: 1 }}
        >
          <Cutout src={it.src} pic={it.pic} height={it.height} shadow />
        </button>
      ))}
      <div
        aria-hidden
        className="-mx-6 h-4 rounded-[3px] md:-mx-12 md:h-5"
        style={{ gridColumn: `1 / span ${items.length}`, gridRow: 2, background: bar, boxShadow: "0 14px 22px -12px rgba(58,53,50,.45)" }}
      />
      {items.map((it, i) => (
        <button
          key={`${it.key}-c`}
          type="button"
          onClick={it.onClick}
          tabIndex={-1}
          className="flex min-h-14 flex-col items-center justify-start pt-3 text-center leading-tight"
          style={{ gridColumn: i + 1, gridRow: 3 }}
        >
          <span className="font-medium text-iron md:text-lg">{it.name}</span>
          <span className={`${it.sold ? "text-[#9C3D2E]" : "text-stone"}`}>{it.sub}</span>
        </button>
      ))}
    </div>
  );
}

/** Shows only the visible body of a cut-out photo, scaled to a real height. */
function Cutout({ src, pic, height, shadow }: { src: string; pic?: Pic; height: number; shadow?: boolean }) {
  if (!pic) return <div style={{ height, width: height * 0.8 }} />;
  const [x0, y0, x1, y1] = pic.box;
  const imgH = height / (y1 - y0);
  const imgW = imgH * (pic.w / pic.h);
  const w = imgW * (x1 - x0);
  return (
    <span className="relative block overflow-visible" style={{ width: w, height }}>
      <img
        src={src}
        alt=""
        loading="lazy"
        draggable={false}
        className="absolute max-w-none"
        style={{
          width: imgW,
          height: imgH,
          left: -x0 * imgW,
          top: -y0 * imgH,
          filter: shadow ? "drop-shadow(18px 8px 10px rgba(58,53,50,.22))" : undefined,
        }}
      />
    </span>
  );
}
