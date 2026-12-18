import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "wouter";
import { toast } from "sonner";
import { Check, Link2 } from "lucide-react";
import { brand, commission, formatUSDExact, glazeById, payment, pieceBySlug, studio, type GlazeId } from "@shared/brand.config";
import { formatLongDate, formatShortDate, formatStamp } from "@shared/dates";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { trpc } from "@/lib/trpc";
import { BackLink, ContactLinks, PageShell, Section, field, primaryBtn, quietBtn } from "@/components/shop/ui";
import { Chip } from "@/components/shop/CommissionForm";

type StatusData = NonNullable<inferRouterOutputs<AppRouter>["status"]["get"]>;
type OrderView = Extract<StatusData, { kind: "order" }>["order"];
type CommissionView = Extract<StatusData, { kind: "commission" }>["commission"];
type RestockView = Extract<StatusData, { kind: "restock" }>["restock"];

export default function Status() {
  const { token = "" } = useParams<{ token: string }>();
  const q = trpc.status.get.useQuery({ token }, { refetchInterval: 20_000, refetchOnWindowFocus: true, retry: 1 });

  useEffect(() => {
    document.title = `Status · ${brand.name}`;
  }, []);

  if (q.isLoading) {
    return (
      <PageShell>
        <div className="mt-24 h-40 animate-pulse rounded-[28px] bg-paper/60" />
      </PageShell>
    );
  }
  if (!q.data) {
    return (
      <PageShell>
        <BackLink />
        <div className="flex min-h-[55dvh] flex-col items-start justify-center gap-6">
          <h1 className="display text-[52px] leading-[0.95] md:text-[80px]">This link doesn't open anything.</h1>
          <p className="text-lg text-stone">Check the address, or write to {brand.maker.split(" ")[0]} at the studio.</p>
          <ContactLinks code="my order" />
        </div>
      </PageShell>
    );
  }

  const refresh = () => q.refetch();
  const d = q.data;
  return (
    <PageShell>
      <BackLink />
      {d.kind === "order" && <OrderStatus o={d.order} token={token} refresh={refresh} />}
      {d.kind === "commission" && <CommissionStatus c={d.commission} token={token} refresh={refresh} />}
      {d.kind === "restock" && <RestockStatus r={d.restock} token={token} refresh={refresh} />}
    </PageShell>
  );
}

// ── Shared bits ──────────────────────────────────────────────────────────

function Hero({ code, title, line, stamp }: { code: string; title: string; line?: string; stamp: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mb-8 mt-4 md:mb-10">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-lg text-stone">
        <span className="font-medium tabular-nums text-iron">{code}</span>
        <span>{stamp}</span>
      </div>
      <h1 className="display mt-3 text-[52px] leading-[0.95] md:text-[84px]">{title}</h1>
      {line && <p className="mt-4 max-w-xl text-lg text-iron/80 md:text-xl">{line}</p>}
      <button
        type="button"
        className={`${quietBtn} mt-6`}
        onClick={() => {
          navigator.clipboard
            ?.writeText(window.location.href)
            .then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            })
            .catch(() => toast.error("Copy the address bar to keep this page."));
        }}
      >
        {copied ? <Check className="h-5 w-5" /> : <Link2 className="h-5 w-5" />}
        {copied ? "Link copied" : "Copy this page's link"}
      </button>
    </div>
  );
}

/** A row of steps, done ones filled, the current one ringed. */
function Track({ steps, at }: { steps: string[]; at: number }) {
  return (
    <ol className="mb-8 grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-label="Progress">
      {steps.map((s, i) => (
        <li key={s} className="min-w-0" aria-current={i === at ? "step" : undefined}>
          <span className={`block h-2 rounded-full transition-colors ${i < at ? "bg-iron" : i === at ? "bg-cobalt" : "bg-iron/10"}`} />
          <span className={`mt-3 block leading-tight md:text-lg ${i <= at ? "text-iron" : "text-stone/80"}`}>{s}</span>
        </li>
      ))}
    </ol>
  );
}

/** Press once to arm, again within 4 s to do it. */
function ConfirmButton({ label, armedLabel, onConfirm, busy }: { label: string; armedLabel: string; onConfirm(): void; busy?: boolean }) {
  const [armed, setArmed] = useState(false);
  const t = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(t.current), []);
  return (
    <button
      type="button"
      disabled={busy}
      className={`${quietBtn} ${armed ? "bg-[#9A4B2E] text-paper hover:bg-[#87412a]" : ""}`}
      onClick={() => {
        if (armed) {
          window.clearTimeout(t.current);
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
          t.current = window.setTimeout(() => setArmed(false), 4000);
        }
      }}
    >
      {busy ? "One moment…" : armed ? armedLabel : label}
    </button>
  );
}

function Thumb({ slug }: { slug: string }) {
  const p = pieceBySlug(slug);
  return (
    <div className="flex h-20 w-20 shrink-0 items-end justify-center rounded-2xl bg-wall pb-1.5">
      {p && <img src={p.photo.thumb} alt="" className="max-h-[84%] max-w-[84%] object-contain drop-shadow-[0_6px_6px_rgba(58,53,50,.22)]" />}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-lg">
      <span className="text-stone">{k}</span>
      <span className="text-right">{v}</span>
    </div>
  );
}

// ── Order ────────────────────────────────────────────────────────────────

function OrderStatus({ o, token, refresh }: { o: OrderView; token: string; refresh(): void }) {
  const pickup = o.fulfillment === "pickup";
  const first = brand.maker.split(" ")[0];
  const steps = pickup ? ["Received", "Confirmed", "Ready", "Picked up"] : ["Received", "Confirmed", "Shipped", "Delivered"];
  const at = { received: 0, confirmed: 1, ready: 2, shipped: 2, completed: 3, cancelled: -1 }[o.status];
  const when = o.pickupDate ? `${formatShortDate(o.pickupDate)}, ${o.pickupWindow}` : "";
  const copy: Record<OrderView["status"], [string, string]> = {
    received: ["Order received.", `${first} confirms within a day${pickup ? "" : " and sends payment details"}.`],
    confirmed: ["Confirmed.", pickup ? `${first} is wrapping your pieces for ${when}.` : `${first} is packing your pieces, double-boxed.`],
    ready: ["Ready for pickup.", `${when} at ${studio.address}.`],
    shipped: ["On its way.", o.trackingNumber ? `USPS tracking ${o.trackingNumber}.` : "USPS Priority, 2–3 days."],
    completed: [pickup ? "Picked up. Enjoy them." : "Delivered. Enjoy them.", "Thank you for buying handmade."],
    cancelled: ["Order cancelled.", "Nothing is owed. The pieces went back on the shelf."],
  };
  const [title, line] = copy[o.status];
  const canChange = o.status === "received" || o.status === "confirmed";
  const pay = payment.methods.find(m => m.id === o.paymentMethod);

  const slotsQ = trpc.shop.pickupSlots.useQuery(undefined, { enabled: pickup && canChange, staleTime: 600_000 });
  const [moving, setMoving] = useState(false);
  const change = trpc.status.changePickup.useMutation({
    onSuccess: () => {
      setMoving(false);
      toast.success("Pickup day changed.");
      refresh();
    },
    onError: e => toast.error(e.message),
  });
  const cancel = trpc.status.cancelOrder.useMutation({
    onSuccess: () => refresh(),
    onError: e => toast.error(e.message),
  });

  return (
    <>
      <Hero code={o.code} title={title} line={line} stamp={`Placed ${formatStamp(o.createdAt)}`} />
      <div className="space-y-6">
        {at >= 0 && <Track steps={steps} at={at} />}

        <Section>
          <ul className="divide-y divide-line">
            {o.items.map(it => (
              <li key={`${it.slug}-${it.sizeId}`} className="flex items-center gap-4 py-4 first:pt-0">
                <Thumb slug={it.slug} />
                <div className="min-w-0 flex-1">
                  <p className="display text-[26px] leading-none">{it.name}</p>
                  <p className="mt-1 text-stone">
                    {it.glaze}
                    {it.sizeLabel ? ` · ${it.sizeLabel}` : ""}
                    {it.qty > 1 ? ` · ${it.qty} ×` : ""}
                  </p>
                </div>
                <span className="text-lg tabular-nums">{formatUSDExact(it.unitCents * it.qty)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-line pt-4">
            <Row k="Pieces" v={formatUSDExact(o.subtotalCents)} />
            <Row k={pickup ? "Studio pickup" : "Shipping"} v={o.shippingCents ? formatUSDExact(o.shippingCents) : "Free"} />
            <div className="flex items-baseline justify-between pt-3">
              <span className="text-lg">Total</span>
              <span className="display text-[48px] leading-none tabular-nums">{formatUSDExact(o.totalCents)}</span>
            </div>
          </div>
        </Section>

        <Section title={pickup ? "Pickup" : "Shipping to"}>
          {pickup ? (
            <>
              <p className="text-xl">{when}</p>
              <p className="mt-1 text-lg text-stone">
                {studio.address}, {studio.cityLine}
              </p>
              {canChange && !moving && (
                <button type="button" className={`${quietBtn} mt-5`} onClick={() => setMoving(true)}>
                  Change the day
                </button>
              )}
              {canChange && moving && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {(slotsQ.data ?? []).map(s => (
                    <Chip key={s.date} on={s.date === o.pickupDate} onClick={() => s.date !== o.pickupDate && change.mutate({ token, date: s.date })}>
                      {s.label}
                    </Chip>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-xl leading-relaxed">
              {o.name}
              <br />
              {o.address1}
              {o.address2 ? `, ${o.address2}` : ""}
              <br />
              {o.city}, {o.state} {o.zip}
              {o.trackingNumber && <span className="mt-2 block text-lg text-stone">Tracking {o.trackingNumber}</span>}
            </p>
          )}
        </Section>

        <Section title="Payment">
          <p className="text-xl">
            {pay?.label} <span className="text-stone">· {pay?.handle}</span>
          </p>
          <p className="mt-1 text-lg text-stone">{o.paid ? "Paid. Thank you." : o.status === "cancelled" ? "Nothing to pay." : pay?.line}</p>
        </Section>

        <Section title={`Questions about ${o.code}?`}>
          <ContactLinks code={o.code} />
          {canChange && (
            <div className="mt-6 border-t border-line pt-6">
              <ConfirmButton label="Cancel this order" armedLabel="Tap again to cancel" busy={cancel.isPending} onConfirm={() => cancel.mutate({ token })} />
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

// ── Commission ───────────────────────────────────────────────────────────

function CommissionStatus({ c, token, refresh }: { c: CommissionView; token: string; refresh(): void }) {
  const first = brand.maker.split(" ")[0];
  const form = commission.forms.find(f => f.id === c.form);
  const glaze = glazeById(c.glaze as GlazeId);
  const steps = ["Requested", "Quoted", "Accepted", "On the wheel", "Ready"];
  const at = { requested: 0, quoted: 1, accepted: 2, declined: -1, in_studio: 3, ready: 4, completed: 4, cancelled: -1 }[c.status];
  const copy: Record<CommissionView["status"], [string, string]> = {
    requested: ["Request sent.", commission.replyLine],
    quoted: ["Your quote is in.", `${first} looked at your request. Accept it and she books kiln time.`],
    accepted: [`Accepted. ${first} is booking kiln time.`, payment.commissionTerms],
    declined: ["You passed on this quote.", `Write to ${first} if you'd like a different one.`],
    in_studio: ["On the wheel.", c.quoteReadyBy ? `Ready by ${formatLongDate(c.quoteReadyBy)}.` : "Thrown, trimmed and drying."],
    ready: ["Your set is ready.", `${first} will arrange pickup or shipping with you.`],
    completed: ["Delivered.", "Thank you for the commission."],
    cancelled: ["Request withdrawn.", "Nothing is owed."],
  };
  const [title, line] = copy[c.status];
  const answer = trpc.status.answerQuote.useMutation({ onSuccess: () => refresh(), onError: e => toast.error(e.message) });
  const withdraw = trpc.status.withdrawCommission.useMutation({ onSuccess: () => refresh(), onError: e => toast.error(e.message) });
  const changeDate = trpc.status.changeNeededBy.useMutation({
    onSuccess: () => {
      toast.success("Date changed.");
      setEditing(false);
      refresh();
    },
    onError: e => toast.error(e.message),
  });
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(c.neededBy);

  return (
    <>
      <Hero code={c.code} title={title} line={line} stamp={`Sent ${formatStamp(c.createdAt)}`} />
      <div className="space-y-6">
        {at >= 0 && <Track steps={steps} at={at} />}

        {c.status === "quoted" && c.quoteCents != null && (
          <Section className="ring-2 ring-cobalt/30">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="display text-[56px] leading-none tabular-nums md:text-[72px]">{formatUSDExact(c.quoteCents)}</p>
                <p className="mt-2 text-lg text-stone">
                  {c.quantity} pieces · {formatUSDExact(Math.round(c.quoteCents / c.quantity))} each
                  {c.quoteReadyBy ? ` · ready by ${formatShortDate(c.quoteReadyBy)}` : ""}
                </p>
              </div>
            </div>
            {c.quoteMessage && <p className="mt-5 whitespace-pre-line text-lg leading-relaxed">“{c.quoteMessage}” — {first}</p>}
            <p className="mt-4 text-stone">{payment.commissionTerms}</p>
            <div className="mt-6 grid gap-2 md:grid-cols-[1.4fr_1fr]">
              <button type="button" disabled={answer.isPending} className={primaryBtn} onClick={() => answer.mutate({ token, answer: "accept" })}>
                Accept the quote
              </button>
              <button type="button" disabled={answer.isPending} className={quietBtn} onClick={() => answer.mutate({ token, answer: "decline" })}>
                No, thank you
              </button>
            </div>
          </Section>
        )}

        {c.status !== "quoted" && c.quoteCents != null && c.status !== "cancelled" && (
          <Section>
            <Row k="Quote" v={<span className="display text-[40px] leading-none tabular-nums">{formatUSDExact(c.quoteCents)}</span>} />
            {c.quoteReadyBy && <Row k="Ready by" v={formatLongDate(c.quoteReadyBy)} />}
          </Section>
        )}

        <Section title="Your request">
          <div className="flex items-center gap-4">
            <div className="flex h-24 w-24 shrink-0 items-end justify-center rounded-2xl bg-wall pb-2">
              {form && <img src={form.image} alt="" className="max-h-[80%] max-w-[80%] object-contain" />}
            </div>
            <div>
              <p className="display text-[30px] leading-none">
                {c.quantity} × {form?.name ?? c.form}
              </p>
              <p className="mt-2 flex items-center gap-2 text-lg text-stone">
                <span className="h-5 w-5 rounded-full" style={{ background: glaze.swatch }} /> {glaze.name}
              </p>
            </div>
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <Row k="Needed by" v={formatLongDate(c.neededBy)} />
            {c.useFor && <Row k="For" v={c.useFor} />}
            {c.notes && <p className="mt-3 whitespace-pre-line text-lg text-iron/80">{c.notes}</p>}
          </div>
          {c.status === "requested" &&
            (editing ? (
              <div className="mt-5 flex flex-wrap gap-2">
                <input type="date" aria-label="New date" min={c.earliest} value={date} onChange={e => setDate(e.target.value)} className={`${field} w-auto flex-1`} />
                <button
                  type="button"
                  className={`${primaryBtn} w-auto px-8`}
                  disabled={!date || date < c.earliest || changeDate.isPending}
                  onClick={() => changeDate.mutate({ token, date })}
                >
                  Save date
                </button>
              </div>
            ) : (
              <button type="button" className={`${quietBtn} mt-5`} onClick={() => setEditing(true)}>
                Change the date
              </button>
            ))}
        </Section>

        <Section title={`Questions about ${c.code}?`}>
          <ContactLinks code={c.code} />
          {(c.status === "requested" || c.status === "quoted") && (
            <div className="mt-6 border-t border-line pt-6">
              <ConfirmButton label="Withdraw the request" armedLabel="Tap again to withdraw" busy={withdraw.isPending} onConfirm={() => withdraw.mutate({ token })} />
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

// ── Restock list ─────────────────────────────────────────────────────────

function RestockStatus({ r, token, refresh }: { r: RestockView; token: string; refresh(): void }) {
  const first = brand.maker.split(" ")[0];
  const p = pieceBySlug(r.slug);
  const set = trpc.status.setRestock.useMutation({ onSuccess: () => refresh(), onError: e => toast.error(e.message) });
  const waiting = r.status === "waiting";
  const title =
    r.status === "left" ? "You left the list." : r.status === "notified" ? `${first} has written to you.` : r.inStock ? "It's back on the shelf." : `You're #${r.position} in line.`;
  const line =
    r.status === "left"
      ? "Join again any time."
      : r.status === "notified"
        ? `Check ${r.emailHint} for her note about the next firing.`
        : r.inStock
          ? "The new firing is out. Be quick, there are only a few."
          : `${first} writes to the list in sign-up order when the next firing comes out of the kiln.`;
  return (
    <>
      <Hero code={p?.name ?? r.slug} title={title} line={line} stamp={`Joined ${formatStamp(r.createdAt)}`} />
      <div className="space-y-6">
        <Section>
          <div className="flex items-center gap-4">
            <Thumb slug={r.slug} />
            <div className="min-w-0 flex-1">
              <p className="display text-[30px] leading-none">{p?.name}</p>
              <p className="mt-1 text-lg text-stone">{p ? glazeById(p.glaze).name : ""}</p>
            </div>
            {waiting && !r.inStock && <span className="display text-[56px] leading-none tabular-nums">#{r.position}</span>}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {r.inStock && (
              <Link href={`/?piece=${r.slug}`} className={`${primaryBtn} w-auto px-8`}>
                See it on the shelf
              </Link>
            )}
            {waiting ? (
              <ConfirmButton label="Leave the list" armedLabel="Tap again to leave" busy={set.isPending} onConfirm={() => set.mutate({ token, status: "left" })} />
            ) : r.status === "left" ? (
              <button type="button" className={quietBtn} disabled={set.isPending} onClick={() => set.mutate({ token, status: "waiting" })}>
                Join the list again
              </button>
            ) : null}
          </div>
        </Section>
        <Section title="Questions?">
          <ContactLinks code={p ? `the ${p.name}` : "the restock list"} />
        </Section>
      </div>
    </>
  );
}
