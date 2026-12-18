import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { ChevronDown } from "lucide-react";
import { brand, commission, formatUSDExact, glazeById, payment, pieceBySlug, pieces, priceFor, scene, type GlazeId } from "@shared/brand.config";
import { formatLongDate, formatShortDate, formatStamp } from "@shared/dates";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { trpc } from "@/lib/trpc";

type Out = inferRouterOutputs<AppRouter>["admin"];
import { field, primaryBtn, quietBtn } from "@/components/shop/ui";
import { Chip } from "@/components/shop/CommissionForm";

type Tab = "orders" | "commissions" | "restock" | "pieces";

export default function Admin() {
  const { user, loading, isAuthenticated, logout } = useAuth();
  useEffect(() => {
    document.title = `Studio · ${brand.name}`;
  }, []);

  if (loading) return <Shell />;
  if (!isAuthenticated) {
    return (
      <Shell>
        <Gate title="Studio dashboard" line={`Orders, quotes and the restock list for ${brand.name}.`}>
          <button type="button" className={`${primaryBtn} w-auto px-10`} onClick={() => startLogin()}>
            Sign in
          </button>
        </Gate>
      </Shell>
    );
  }
  if (user?.role !== "admin") {
    return (
      <Shell>
        <Gate title="This dashboard is for the studio owner." line={`You're signed in as ${user?.email ?? user?.name ?? "a visitor"}.`}>
          <div className="flex flex-wrap gap-2">
            <Link href="/" className={quietBtn}>
              Back to the shop
            </Link>
            <button type="button" className={quietBtn} onClick={() => logout()}>
              Sign out
            </button>
          </div>
        </Gate>
      </Shell>
    );
  }
  return <Dashboard name={user.name ?? brand.maker} onLogout={logout} />;
}

function Shell({ children }: { children?: React.ReactNode }) {
  return <div className="min-h-[100dvh] bg-wall text-iron">{children}</div>;
}

function Gate({ title, line, children }: { title: string; line: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col justify-center gap-6 px-6">
      <img src={brand.logo} alt={brand.name} className="h-10 w-auto self-start" />
      <h1 className="display text-[52px] leading-[0.95]">{title}</h1>
      <p className="text-lg text-stone">{line}</p>
      {children}
    </div>
  );
}

function Dashboard({ name, onLogout }: { name: string; onLogout(): void }) {
  const [tab, setTab] = useState<Tab>("orders");
  const orders = trpc.admin.orders.useQuery(undefined, { refetchInterval: 30_000 });
  const comms = trpc.admin.commissions.useQuery(undefined, { refetchInterval: 30_000 });
  const rest = trpc.admin.restock.useQuery(undefined, { refetchInterval: 60_000 });
  const live = trpc.admin.pieces.useQuery();

  const counts = {
    orders: (orders.data ?? []).filter(o => o.status === "received" || o.status === "confirmed" || o.status === "ready").length,
    commissions: (comms.data ?? []).filter(c => c.status === "requested" || c.status === "accepted").length,
    restock: (rest.data ?? []).filter(r => r.status === "waiting").length,
    pieces: (live.data ?? []).filter(p => p.stock <= 0 && !p.hidden).length,
  };
  const tabs: { id: Tab; label: string; badge: number }[] = [
    { id: "orders", label: "Orders", badge: counts.orders },
    { id: "commissions", label: "Commissions", badge: counts.commissions },
    { id: "restock", label: "Restock list", badge: counts.restock },
    { id: "pieces", label: "Pieces", badge: counts.pieces },
  ];

  return (
    <Shell>
      <header className="sticky top-0 z-20 border-b border-line bg-wall/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2 md:px-8">
          <Link href="/" className="flex min-h-14 items-center">
            <img src={brand.logo} alt={brand.name} className="h-8 w-auto" />
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden text-lg text-stone md:inline">{name}</span>
            <button type="button" className={`${quietBtn} px-5`} onClick={onLogout}>
              Sign out
            </button>
          </div>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 md:px-7" aria-label="Dashboard">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => setTab(t.id)}
              className={`flex h-14 shrink-0 items-center gap-2 rounded-full px-5 text-lg transition-colors ${tab === t.id ? "bg-iron text-paper" : "text-iron/80 hover:bg-iron/5"}`}
            >
              {t.label}
              {t.badge > 0 && (
                <span className={`flex h-7 min-w-7 items-center justify-center rounded-full px-2 tabular-nums ${tab === t.id ? "bg-paper/20" : "bg-iron/10"}`}>{t.badge}</span>
              )}
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 md:px-8">
        {tab === "orders" && <Orders rows={orders.data} refetch={() => (orders.refetch(), live.refetch())} />}
        {tab === "commissions" && <Commissions rows={comms.data} refetch={() => comms.refetch()} />}
        {tab === "restock" && <Restock rows={rest.data} live={live.data} refetch={() => rest.refetch()} />}
        {tab === "pieces" && <Pieces live={live.data} refetch={() => live.refetch()} />}
      </main>
    </Shell>
  );
}

// ── Orders ───────────────────────────────────────────────────────────────

type OrderRow = Out["orders"][number];
const ORDER_LABEL: Record<OrderRow["status"], string> = {
  received: "New",
  confirmed: "Confirmed",
  ready: "Ready for pickup",
  shipped: "Shipped",
  completed: "Completed",
  cancelled: "Cancelled",
};

function Pill({ tone, children }: { tone: "new" | "work" | "done" | "off"; children: React.ReactNode }) {
  const cls = { new: "bg-cobalt text-paper", work: "bg-clay/40 text-iron", done: "bg-ok/15 text-ok", off: "bg-iron/[.07] text-stone" }[tone];
  return <span className={`inline-flex h-9 shrink-0 items-center rounded-full px-4 ${cls}`}>{children}</span>;
}

function Orders({ rows, refetch }: { rows?: OrderRow[]; refetch(): void }) {
  const [filter, setFilter] = useState<"open" | "done" | "all">("open");
  const [openId, setOpenId] = useState<number | null>(null);
  const list = (rows ?? []).filter(o =>
    filter === "all" ? true : filter === "open" ? ["received", "confirmed", "ready", "shipped"].includes(o.status) : ["completed", "cancelled"].includes(o.status),
  );
  return (
    <>
      <Filters<"open" | "done" | "all"> value={filter} onChange={setFilter} options={[["open", "Open"], ["done", "Done"], ["all", "All"]]} />
      {!rows ? <Loading /> : !list.length ? <Empty line="No orders here." /> : null}
      <div className="space-y-2">
        {list.map(o => (
          <Expandable
            key={o.id}
            open={openId === o.id}
            onToggle={() => setOpenId(openId === o.id ? null : o.id)}
            head={
              <>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-medium">
                    {o.code} · {o.name}
                  </p>
                  <p className="text-stone">
                    {formatStamp(o.createdAt)} · {o.fulfillment === "pickup" ? `Pickup ${o.pickupDate ? formatShortDate(o.pickupDate) : ""}` : `Ship to ${o.city}, ${o.state}`}
                  </p>
                </div>
                <span className="hidden text-xl tabular-nums md:block">{formatUSDExact(o.totalCents)}</span>
                <Pill tone={o.status === "received" ? "new" : o.status === "completed" ? "done" : o.status === "cancelled" ? "off" : "work"}>{ORDER_LABEL[o.status]}</Pill>
              </>
            }
          >
            <OrderDetail o={o} refetch={refetch} />
          </Expandable>
        ))}
      </div>
    </>
  );
}

function OrderDetail({ o, refetch }: { o: OrderRow; refetch(): void }) {
  const [tracking, setTracking] = useState(o.trackingNumber ?? "");
  const [note, setNote] = useState(o.studioNote ?? "");
  const upd = trpc.admin.updateOrder.useMutation({
    onSuccess: () => {
      toast.success("Saved");
      refetch();
    },
    onError: e => toast.error(e.message),
  });
  const pay = payment.methods.find(m => m.id === o.paymentMethod);
  const flow: OrderRow["status"][] = o.fulfillment === "pickup" ? ["received", "confirmed", "ready", "completed"] : ["received", "confirmed", "shipped", "completed"];
  const next = flow[flow.indexOf(o.status) + 1];
  const nextLabel: Partial<Record<OrderRow["status"], string>> = { confirmed: "Confirm order", ready: "Mark ready for pickup", shipped: "Mark shipped", completed: "Mark completed" };
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4">
        <ul className="space-y-2">
          {o.items.map(it => (
            <li key={`${it.slug}-${it.sizeId}`} className="flex justify-between gap-3 text-lg">
              <span>
                {it.qty} × {it.name} <span className="text-stone">· {it.glaze}{it.sizeLabel ? `, ${it.sizeLabel}` : ""}</span>
              </span>
              <span className="tabular-nums">{formatUSDExact(it.unitCents * it.qty)}</span>
            </li>
          ))}
          <li className="flex justify-between border-t border-line pt-2 text-lg">
            <span className="text-stone">{o.fulfillment === "pickup" ? "Pickup" : "Shipping"}</span>
            <span className="tabular-nums">{o.shippingCents ? formatUSDExact(o.shippingCents) : "Free"}</span>
          </li>
          <li className="flex items-baseline justify-between">
            <span className="text-lg">Total</span>
            <span className="display text-[40px] leading-none tabular-nums">{formatUSDExact(o.totalCents)}</span>
          </li>
        </ul>
        <div className="text-lg leading-relaxed">
          {o.fulfillment === "pickup" ? (
            <p>
              Pickup {o.pickupDate ? formatLongDate(o.pickupDate) : ""}, {o.pickupWindow}
            </p>
          ) : (
            <p>
              {o.address1}
              {o.address2 ? `, ${o.address2}` : ""}
              <br />
              {o.city}, {o.state} {o.zip}
            </p>
          )}
          <p className="mt-2">
            <a className="underline underline-offset-4" href={`mailto:${o.email}?subject=${encodeURIComponent(o.code)}`}>
              {o.email}
            </a>
            {o.phone && (
              <>
                {" · "}
                <a className="underline underline-offset-4" href={`tel:${o.phone}`}>
                  {o.phone}
                </a>
              </>
            )}
          </p>
          {o.note && <p className="mt-2 rounded-2xl bg-wall px-4 py-3">“{o.note}”</p>}
          <p className="mt-2">
            <a className="text-stone underline underline-offset-4" href={`/r/${o.token}`} target="_blank" rel="noreferrer">
              Customer's status page
            </a>
          </p>
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {next && o.status !== "cancelled" && (
            <button type="button" className={`${primaryBtn} w-auto px-6`} disabled={upd.isPending} onClick={() => upd.mutate({ id: o.id, status: next })}>
              {nextLabel[next]}
            </button>
          )}
          <button type="button" className={quietBtn} disabled={upd.isPending} onClick={() => upd.mutate({ id: o.id, paid: !o.paid })}>
            {o.paid ? "Paid ✓" : `Mark paid · ${pay?.label ?? o.paymentMethod}`}
          </button>
        </div>
        {o.fulfillment === "ship" && o.status !== "cancelled" && (
          <div className="flex gap-2">
            <input className={field} placeholder="Tracking number" value={tracking} onChange={e => setTracking(e.target.value)} />
            <button type="button" className={quietBtn} onClick={() => upd.mutate({ id: o.id, trackingNumber: tracking || null })}>
              Save
            </button>
          </div>
        )}
        <textarea
          className="min-h-24 w-full rounded-2xl border border-line bg-white/70 px-4 py-3 text-lg outline-none focus:border-iron"
          placeholder="Studio note (only you see this)"
          value={note}
          onChange={e => setNote(e.target.value)}
          onBlur={() => note !== (o.studioNote ?? "") && upd.mutate({ id: o.id, studioNote: note || null })}
        />
        {(o.status === "received" || o.status === "confirmed") && (
          <button type="button" className={`${quietBtn} text-[#9A4B2E]`} disabled={upd.isPending} onClick={() => upd.mutate({ id: o.id, status: "cancelled" })}>
            Cancel order and restock pieces
          </button>
        )}
      </div>
    </div>
  );
}

// ── Commissions ──────────────────────────────────────────────────────────

type CommissionRow = Out["commissions"][number];
const C_LABEL: Record<CommissionRow["status"], string> = {
  requested: "Needs a quote",
  quoted: "Quote sent",
  accepted: "Accepted",
  declined: "Declined",
  in_studio: "On the wheel",
  ready: "Ready",
  completed: "Completed",
  cancelled: "Withdrawn",
};

function Commissions({ rows, refetch }: { rows?: CommissionRow[]; refetch(): void }) {
  const [filter, setFilter] = useState<"open" | "done" | "all">("open");
  const [openId, setOpenId] = useState<number | null>(null);
  const list = (rows ?? []).filter(c =>
    filter === "all" ? true : filter === "open" ? ["requested", "quoted", "accepted", "in_studio", "ready"].includes(c.status) : ["completed", "declined", "cancelled"].includes(c.status),
  );
  return (
    <>
      <Filters<"open" | "done" | "all"> value={filter} onChange={setFilter} options={[["open", "Open"], ["done", "Closed"], ["all", "All"]]} />
      {!rows ? <Loading /> : !list.length ? <Empty line="No commissions here." /> : null}
      <div className="space-y-2">
        {list.map(c => {
          const form = commission.forms.find(f => f.id === c.form);
          return (
            <Expandable
              key={c.id}
              open={openId === c.id}
              onToggle={() => setOpenId(openId === c.id ? null : c.id)}
              head={
                <>
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-medium">
                      {c.code} · {c.name}
                    </p>
                    <p className="text-stone">
                      {c.quantity} × {form?.name ?? c.form}, {glazeById(c.glaze as GlazeId).name} · by {formatShortDate(c.neededBy)}
                    </p>
                  </div>
                  <Pill tone={c.status === "requested" ? "new" : c.status === "completed" ? "done" : ["declined", "cancelled"].includes(c.status) ? "off" : "work"}>{C_LABEL[c.status]}</Pill>
                </>
              }
            >
              <CommissionDetail c={c} refetch={refetch} />
            </Expandable>
          );
        })}
      </div>
    </>
  );
}

function CommissionDetail({ c, refetch }: { c: CommissionRow; refetch(): void }) {
  const form = commission.forms.find(f => f.id === c.form);
  const estimate = (form?.fromCents ?? 0) * c.quantity;
  const [amount, setAmount] = useState(c.quoteCents != null ? String(c.quoteCents / 100) : String(estimate / 100));
  const [readyBy, setReadyBy] = useState(c.quoteReadyBy ?? c.neededBy);
  const [message, setMessage] = useState(c.quoteMessage ?? "");
  const onDone = {
    onSuccess: () => {
      toast.success("Saved");
      refetch();
    },
    onError: (e: { message: string }) => toast.error(e.message),
  };
  const quote = trpc.admin.quote.useMutation(onDone);
  const status = trpc.admin.commissionStatus.useMutation(onDone);
  const cents = Math.round(Number(amount.replace(/[^\d.]/g, "")) * 100);
  const later: Partial<Record<CommissionRow["status"], [CommissionRow["status"], string]>> = {
    accepted: ["in_studio", "Start making it"],
    in_studio: ["ready", "Mark ready"],
    ready: ["completed", "Mark delivered"],
  };
  const step = later[c.status];
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-2 text-lg">
        <p>
          {c.quantity} × {form?.name ?? c.form} in {glazeById(c.glaze as GlazeId).name}
        </p>
        <p className="text-stone">
          Needed by {formatLongDate(c.neededBy)}
          {c.useFor ? ` · ${c.useFor}` : ""}
        </p>
        {c.notes && <p className="rounded-2xl bg-wall px-4 py-3">“{c.notes}”</p>}
        <p>
          <a className="underline underline-offset-4" href={`mailto:${c.email}?subject=${encodeURIComponent(c.code)}`}>
            {c.email}
          </a>
          {c.phone && (
            <>
              {" · "}
              <a className="underline underline-offset-4" href={`tel:${c.phone}`}>
                {c.phone}
              </a>
            </>
          )}
        </p>
        <p className="text-stone">List price estimate {formatUSDExact(estimate)}</p>
        <p>
          <a className="text-stone underline underline-offset-4" href={`/r/${c.token}`} target="_blank" rel="noreferrer">
            Customer's status page
          </a>
        </p>
      </div>
      <div className="space-y-3">
        {(c.status === "requested" || c.status === "quoted" || c.status === "declined") && (
          <form
            className="space-y-2"
            onSubmit={e => {
              e.preventDefault();
              if (!cents || cents < 100) return toast.error("Enter the quote in dollars.");
              quote.mutate({ id: c.id, quoteCents: cents, readyBy, message });
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <label className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-stone">$</span>
                <input className={`${field} pl-8`} inputMode="decimal" aria-label="Quote in dollars" value={amount} onChange={e => setAmount(e.target.value)} />
              </label>
              <input className={field} type="date" aria-label="Ready by" value={readyBy} onChange={e => setReadyBy(e.target.value)} />
            </div>
            <textarea
              className="min-h-28 w-full rounded-2xl border border-line bg-white/70 px-4 py-3 text-lg outline-none focus:border-iron"
              placeholder="A note with the quote — what's included, the firing date"
              value={message}
              maxLength={1000}
              onChange={e => setMessage(e.target.value)}
            />
            <button type="submit" className={primaryBtn} disabled={quote.isPending}>
              {c.status === "quoted" ? "Update the quote" : "Send the quote"}
              {cents ? ` · ${formatUSDExact(cents)}` : ""}
            </button>
          </form>
        )}
        {step && (
          <button type="button" className={primaryBtn} disabled={status.isPending} onClick={() => status.mutate({ id: c.id, status: step[0] })}>
            {step[1]}
          </button>
        )}
        {!["completed", "cancelled"].includes(c.status) && (
          <button type="button" className={`${quietBtn} text-[#9A4B2E]`} disabled={status.isPending} onClick={() => status.mutate({ id: c.id, status: "cancelled" })}>
            Close this request
          </button>
        )}
      </div>
    </div>
  );
}

// ── Restock list ─────────────────────────────────────────────────────────

type RestockRow = Out["restock"][number];
type LiveRow = Out["pieces"][number];

function Restock({ rows, live, refetch }: { rows?: RestockRow[]; live?: LiveRow[]; refetch(): void }) {
  const upd = trpc.admin.updateRestock.useMutation({
    onSuccess: () => {
      toast.success("Saved");
      refetch();
    },
    onError: e => toast.error(e.message),
  });
  const groups = useMemo(() => {
    const m = new Map<string, RestockRow[]>();
    for (const r of rows ?? []) {
      if (r.status === "left") continue;
      m.set(r.slug, [...(m.get(r.slug) ?? []), r]);
    }
    return Array.from(m.entries())
      .map(([slug, list]) => ({ slug, list: list.slice().sort((a, b) => a.id - b.id) }))
      .sort((a, b) => b.list.filter(r => r.status === "waiting").length - a.list.filter(r => r.status === "waiting").length);
  }, [rows]);
  if (!rows) return <Loading />;
  if (!groups.length) return <Empty line="Nobody is waiting for a restock." />;
  return (
    <div className="space-y-4">
      {groups.map(g => {
        const p = pieceBySlug(g.slug);
        const stock = live?.find(l => l.slug === g.slug)?.stock ?? 0;
        const waiting = g.list.filter(r => r.status === "waiting");
        const bcc = waiting.map(r => r.email).join(",");
        return (
          <section key={g.slug} className="rounded-[24px] bg-paper/80 p-5 ring-1 ring-iron/[.06] md:p-6">
            <div className="flex flex-wrap items-center gap-4">
              {p && <img src={p.photo.thumb} alt="" className="h-16 w-16 object-contain" />}
              <div className="min-w-0 flex-1">
                <p className="display text-[28px] leading-none">{p?.name}</p>
                <p className="text-stone">
                  {p ? glazeById(p.glaze).name : ""} · {stock > 0 ? `${stock} on the shelf` : "Sold out"} · {waiting.length} waiting
                </p>
              </div>
              {waiting.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <a
                    className={quietBtn}
                    href={`mailto:?bcc=${encodeURIComponent(bcc)}&subject=${encodeURIComponent(`${p?.name} is back`)}&body=${encodeURIComponent(
                      `Hi,\n\nThe ${p?.name} in ${p ? glazeById(p.glaze).name : ""} is back on the shelf: ${window.location.origin}/?piece=${g.slug}\n\n${brand.maker}`,
                    )}`}
                  >
                    Email the list
                  </a>
                  <button type="button" className={`${primaryBtn} w-auto px-6`} disabled={upd.isPending} onClick={() => upd.mutate({ ids: waiting.map(r => r.id), status: "notified" })}>
                    Mark {waiting.length} notified
                  </button>
                </div>
              )}
            </div>
            <ol className="mt-4 divide-y divide-line">
              {g.list.map((r, i) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-lg">
                  <span className="w-8 tabular-nums text-stone">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    {r.name} <span className="text-stone">· {r.email}</span>
                  </span>
                  <span className="text-stone">{formatStamp(r.createdAt)}</span>
                  <Pill tone={r.status === "waiting" ? "work" : "done"}>{r.status === "waiting" ? "Waiting" : "Notified"}</Pill>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

// ── Pieces ───────────────────────────────────────────────────────────────

function Pieces({ live, refetch }: { live?: LiveRow[]; refetch(): void }) {
  const upd = trpc.admin.updatePiece.useMutation({
    onSuccess: () => refetch(),
    onError: e => toast.error(e.message),
  });
  if (!live) return <Loading />;
  const byWall = scene.sections.filter(s => s.id !== "commission");
  return (
    <div className="space-y-8">
      {byWall.map(sec => (
        <section key={sec.id}>
          <h2 className="display mb-3 text-[32px] leading-none">{sec.label}</h2>
          <div className="divide-y divide-line rounded-[24px] bg-paper/80 ring-1 ring-iron/[.06]">
            {pieces
              .filter(p => p.section === sec.id)
              .map(p => {
                const l = live.find(x => x.slug === p.slug);
                if (!l) return null;
                return <PieceRow key={p.slug} slug={p.slug} live={l} onSave={patch => upd.mutate({ slug: p.slug, ...patch })} />;
              })}
          </div>
        </section>
      ))}
    </div>
  );
}

function PieceRow({ slug, live, onSave }: { slug: string; live: LiveRow; onSave(p: { stock?: number; priceCents?: number | null; hidden?: boolean }): void }) {
  const p = pieceBySlug(slug)!;
  const base = priceFor(p, p.sizes?.[0]?.id ?? null, null).cents;
  const [price, setPrice] = useState(live.priceCents != null ? String(live.priceCents / 100) : "");
  useEffect(() => setPrice(live.priceCents != null ? String(live.priceCents / 100) : ""), [live.priceCents]);
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 md:px-6 ${live.hidden ? "opacity-60" : ""}`}>
      <img src={p.photo.thumb} alt="" className="h-14 w-14 object-contain" />
      <div className="min-w-[10rem] flex-1">
        <p className="text-lg font-medium">{p.name}</p>
        <p className="text-stone">
          {glazeById(p.glaze).name} · {p.kind === "one-of-one" ? "One of one" : "Small batch"}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="One less" className="flex h-14 w-14 items-center justify-center rounded-full bg-iron/[.06] text-xl" onClick={() => onSave({ stock: Math.max(0, live.stock - 1) })}>
          −
        </button>
        <span className={`w-12 text-center text-xl tabular-nums ${live.stock <= 0 ? "text-[#9A4B2E]" : ""}`}>{live.stock}</span>
        <button type="button" aria-label="One more" className="flex h-14 w-14 items-center justify-center rounded-full bg-iron/[.06] text-xl" onClick={() => onSave({ stock: live.stock + 1 })}>
          +
        </button>
      </div>
      <label className="relative w-36">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-stone">$</span>
        <input
          className={`${field} pl-8`}
          inputMode="decimal"
          aria-label={`Price of ${p.name}`}
          placeholder={String(base / 100)}
          value={price}
          onChange={e => setPrice(e.target.value)}
          onBlur={() => {
            const v = price.trim() ? Math.round(Number(price.replace(/[^\d.]/g, "")) * 100) : null;
            if (v !== live.priceCents && (v == null || v > 0)) onSave({ priceCents: v });
          }}
        />
      </label>
      <button type="button" className={`${quietBtn} w-32 px-4`} onClick={() => onSave({ hidden: !live.hidden })}>
        {live.hidden ? "Hidden" : "On shelf"}
      </button>
    </div>
  );
}

// ── Small parts ──────────────────────────────────────────────────────────

function Filters<T extends string>({ value, onChange, options }: { value: T; onChange(v: T): void; options: [T, string][] }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {options.map(([id, label]) => (
        <Chip key={id} on={id === value} onClick={() => onChange(id)}>
          {label}
        </Chip>
      ))}
    </div>
  );
}

function Expandable({ open, onToggle, head, children }: { open: boolean; onToggle(): void; head: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-[24px] bg-paper/80 ring-1 ring-iron/[.06]">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left md:gap-4 md:px-6">
        {head}
        <ChevronDown className={`h-5 w-5 shrink-0 text-stone transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="border-t border-line px-4 py-5 md:px-6">{children}</div>}
    </div>
  );
}

function Loading() {
  return <div className="h-40 animate-pulse rounded-[24px] bg-paper/60" />;
}

function Empty({ line }: { line: string }) {
  return <p className="py-16 text-center text-lg text-stone">{line}</p>;
}
