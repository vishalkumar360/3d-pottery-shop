import { useEffect, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { X, Minus, Plus, Check } from "lucide-react";
import { formatUSD, glazeById, siblingsOf } from "@shared/brand.config";
import { bag, useBag } from "@/lib/bag";
import { priceOf, stockLine, type ShelfPiece } from "@/lib/catalog";
import { trpc } from "@/lib/trpc";

type Props = {
  piece: ShelfPiece | null;
  siblings: ShelfPiece[];
  mobile: boolean;
  onClose(): void;
  onPick(slug: string): void;
};

/** Side panel (desktop) or bottom sheet (phone) with the real choices for one piece. */
export function PiecePanel({ piece, siblings, mobile, onClose, onPick }: Props) {
  const open = !!piece;
  const [shown, setShown] = useState<ShelfPiece | null>(piece);
  useEffect(() => {
    if (piece) setShown(piece);
  }, [piece]);
  const p = piece ?? shown;

  const container = mobile
    ? `fixed inset-x-0 bottom-0 z-40 flex h-[52dvh] flex-col rounded-t-[28px] bg-paper/95 shadow-[0_-20px_50px_-24px_rgba(58,53,50,.45)] backdrop-blur-xl transition-transform duration-[380ms] ease-[cubic-bezier(.2,.8,.2,1)] ${
        open ? "translate-y-0" : "translate-y-[105%]"
      }`
    : `glass fixed right-6 top-24 z-40 flex max-h-[calc(100dvh-120px)] w-[min(460px,36vw)] flex-col rounded-[28px] transition-[transform,opacity] duration-[380ms] ease-[cubic-bezier(.2,.8,.2,1)] ${
        open ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-[110%] opacity-0"
      }`;

  return (
    <aside className={container} aria-hidden={!open} inert={!open} aria-label={p ? `${p.name}, ${glazeById(p.glaze).name}` : undefined}>
      {mobile && <div className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-iron/20" aria-hidden />}
      {p && <PanelBody key={p.slug} p={p} siblings={siblings} mobile={mobile} onClose={onClose} onPick={onPick} />}
    </aside>
  );
}

function PanelBody({ p, siblings, mobile, onClose, onPick }: { p: ShelfPiece; siblings: ShelfPiece[]; mobile: boolean; onClose(): void; onPick(slug: string): void }) {
  const lines = useBag();
  const [sizeId, setSizeId] = useState<string | null>(p.sizes?.[0]?.id ?? null);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const inBag = lines.filter(l => l.slug === p.slug).reduce((s, l) => s + l.qty, 0);
  const left = Math.max(0, p.stock - inBag);
  const price = priceOf(p, sizeId).cents;
  const glaze = glazeById(p.glaze);
  const soldOut = p.stock <= 0;

  useEffect(() => {
    if (!added) return;
    const t = window.setTimeout(() => setAdded(false), 2400);
    return () => window.clearTimeout(t);
  }, [added]);

  useEffect(() => {
    if (qty > Math.max(1, left)) setQty(Math.max(1, left));
  }, [left, qty]);

  const add = () => {
    if (left <= 0) return;
    bag.add(p.slug, sizeId, Math.min(qty, left), p.stock);
    setAdded(true);
    setQty(1);
  };

  const pad = mobile ? "px-5" : "px-8";
  return (
    <div className={`no-scrollbar flex-1 overflow-y-auto overscroll-contain ${pad} ${mobile ? "pb-[max(20px,env(safe-area-inset-bottom))] pt-2" : "pb-8 pt-7"}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 pt-1">
          <h2 className={`display leading-[1.02] text-iron ${mobile ? "text-[34px]" : "text-[46px]"}`}>{p.name}</h2>
          <p className="mt-1 text-stone">
            {glaze.name}
            {p.kind === "small-batch" ? " · small batch" : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-iron transition-colors hover:bg-iron/5"
        >
          <X className="h-6 w-6" strokeWidth={1.6} />
        </button>
      </div>

      <div className={`flex items-baseline justify-between gap-4 ${mobile ? "mt-2" : "mt-6"}`}>
        <span className="display text-[44px] leading-none tabular-nums text-iron md:text-[52px]">{formatUSD(price)}</span>
        <span className={`text-right font-medium ${soldOut ? "text-[#9C3D2E]" : p.stock <= 3 ? "text-iron" : "text-ok"}`}>{stockLine(p)}</span>
      </div>

      {!mobile && <p className="mt-5 text-lg leading-relaxed text-iron/85">{p.line}</p>}

      {siblings.length > 1 && (
        <div className={mobile ? "mt-4" : "mt-7"}>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Glaze">
            {siblings.map(s => {
              const g = glazeById(s.glaze);
              const on = s.slug === p.slug;
              return (
                <button
                  key={s.slug}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => !on && onPick(s.slug)}
                  className={`flex h-14 shrink-0 items-center gap-2.5 rounded-full pl-2 pr-4 transition-all ${
                    on ? "bg-iron text-paper" : "bg-iron/[.06] text-iron hover:bg-iron/10"
                  }`}
                >
                  <span
                    className="relative h-10 w-10 rounded-full shadow-[inset_0_-3px_6px_rgba(0,0,0,.18),inset_0_2px_3px_rgba(255,255,255,.35)]"
                    style={{ background: g.swatch }}
                  >
                    {s.stock <= 0 && <span className="absolute inset-x-1 top-1/2 h-px -rotate-45 bg-iron/70" />}
                  </span>
                  {g.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {p.sizes && p.sizes.length > 0 && !soldOut && (
        <div className={`grid grid-cols-2 gap-2 ${mobile ? "mt-3" : "mt-4"}`} role="radiogroup" aria-label="Size">
          {p.sizes.map(s => {
            const on = s.id === sizeId;
            return (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setSizeId(s.id)}
                className={`flex h-14 items-center justify-between rounded-2xl border px-4 text-left transition-colors ${
                  on ? "border-iron bg-iron/[.04] text-iron" : "border-line text-iron/80 hover:border-iron/50"
                }`}
              >
                <span className="font-medium">{s.label}</span>
                <span className="text-stone">{formatUSD(priceOf(p, s.id).cents)}</span>
              </button>
            );
          })}
        </div>
      )}

      {soldOut ? (
        <RestockBlock p={p} mobile={mobile} />
      ) : (
        <div className={mobile ? "mt-4" : "mt-6"}>
          <div className="flex gap-2">
            {p.stock > 1 && (
              <div className="flex h-14 shrink-0 items-center rounded-full border border-line">
                <button
                  type="button"
                  aria-label="One less"
                  onClick={() => setQty(q => Math.max(1, q - 1))}
                  className="flex h-14 w-12 items-center justify-center text-iron disabled:opacity-30"
                  disabled={qty <= 1}
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="w-7 text-center text-lg tabular-nums" aria-live="polite">
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label="One more"
                  onClick={() => setQty(q => Math.min(Math.max(1, left), q + 1))}
                  className="flex h-14 w-12 items-center justify-center text-iron disabled:opacity-30"
                  disabled={qty >= left}
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={add}
              disabled={left <= 0 && !added}
              className={`flex h-14 flex-1 items-center justify-center gap-2 rounded-full text-lg font-medium text-paper transition-colors duration-300 disabled:bg-iron/25 ${
                added ? "bg-ok" : "bg-cobalt hover:bg-[#263f6c]"
              }`}
            >
              {added ? (
                <>
                  Added to bag <Check className="h-5 w-5" strokeWidth={2.2} />
                </>
              ) : left <= 0 ? (
                "All in your bag"
              ) : (
                "Add to bag"
              )}
            </button>
          </div>
          {inBag > 0 && (
            <Link href="/bag" className="mt-2 flex h-14 items-center justify-center rounded-full text-lg font-medium text-iron underline-offset-4 hover:underline">
              {inBag} in your bag · Check out
            </Link>
          )}
        </div>
      )}

      {mobile && <p className="mt-5 leading-relaxed text-iron/85">{p.line}</p>}
      <ul className={`space-y-1.5 border-t border-line text-iron/75 ${mobile ? "mt-4 pt-4" : "mt-8 pt-6 text-lg"}`}>
        {p.details.map(d => (
          <li key={d}>{d}</li>
        ))}
      </ul>
    </div>
  );
}

const RESTOCK_KEY = "jc-restock";
const savedRestock = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(RESTOCK_KEY) || "{}");
  } catch {
    return {};
  }
};

function RestockBlock({ p, mobile }: { p: ShelfPiece; mobile: boolean }) {
  const [token, setToken] = useState<string | null>(() => savedRestock()[p.slug] ?? null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const join = trpc.shop.joinRestock.useMutation({
    onSuccess: r => {
      const all = savedRestock();
      all[p.slug] = r.token;
      try {
        localStorage.setItem(RESTOCK_KEY, JSON.stringify(all));
      } catch {
        // ignore
      }
      setToken(r.token);
    },
    onError: e => toast.error(e.message),
  });

  if (token) {
    return (
      <div className={`${mobile ? "mt-4" : "mt-6"} rounded-3xl bg-ok/10 p-5`}>
        <p className="flex items-center gap-2 text-lg font-medium text-ok">
          <Check className="h-5 w-5" strokeWidth={2.2} /> You're on the restock list
        </p>
        <Link href={`/r/${token}`} className="mt-3 flex h-14 items-center justify-center rounded-full border border-ok/40 text-lg font-medium text-ok">
          See your place in line
        </Link>
      </div>
    );
  }

  if (!open) {
    return (
      <div className={mobile ? "mt-4" : "mt-6"}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-14 w-full items-center justify-center rounded-full bg-iron text-lg font-medium text-paper hover:bg-black"
        >
          Join restock list
        </button>
        <p className="mt-3 text-center text-stone">Back in the next firing. Ana writes to the list in sign-up order.</p>
      </div>
    );
  }

  return (
    <form
      className={`${mobile ? "mt-4" : "mt-6"} space-y-2`}
      onSubmit={e => {
        e.preventDefault();
        join.mutate({ slug: p.slug, name, email });
      }}
    >
      <input
        className="h-14 w-full rounded-2xl border border-line bg-white/70 px-4 text-lg outline-none focus:border-iron"
        placeholder="Your name"
        autoComplete="name"
        required
        value={name}
        onChange={e => setName(e.target.value)}
      />
      <input
        className="h-14 w-full rounded-2xl border border-line bg-white/70 px-4 text-lg outline-none focus:border-iron"
        placeholder="Email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={e => setEmail(e.target.value)}
      />
      <button
        type="submit"
        disabled={join.isPending}
        className="flex h-14 w-full items-center justify-center rounded-full bg-iron text-lg font-medium text-paper hover:bg-black disabled:opacity-60"
      >
        {join.isPending ? "Adding you…" : "Join restock list"}
      </button>
    </form>
  );
}

export const siblingPieces = (slug: string, visible: ShelfPiece[]) => {
  const forms = new Set(siblingsOf(slug).map(s => s.slug));
  return visible.filter(v => forms.has(v.slug));
};
