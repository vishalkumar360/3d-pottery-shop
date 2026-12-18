import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { X } from "lucide-react";
import { brand, formatUSDExact, glazeById, payment, shipping, studio } from "@shared/brand.config";
import { trpc } from "@/lib/trpc";
import { bag, useBag } from "@/lib/bag";
import { priceOf, useCatalog } from "@/lib/catalog";
import { BackLink, PageShell, Section, Segmented, Stepper, field, primaryBtn } from "@/components/shop/ui";
import { Chip } from "@/components/shop/CommissionForm";

type Fulfillment = "ship" | "pickup";
type Pay = "venmo" | "zelle" | "pickup";

export default function Bag() {
  const [, navigate] = useLocation();
  const lines = useBag();
  const catalog = useCatalog();
  const slotsQ = trpc.shop.pickupSlots.useQuery(undefined, { staleTime: 600_000 });
  const slots = slotsQ.data ?? [];

  const [fulfillment, setFulfillment] = useState<Fulfillment>("ship");
  const [pickupDate, setPickupDate] = useState("");
  const [pay, setPay] = useState<Pay>("venmo");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address1, setAddress1] = useState("");
  const [address2, setAddress2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("NM");
  const [zip, setZip] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    document.title = `Your bag · ${brand.name}`;
  }, []);
  useEffect(() => {
    if (fulfillment === "ship" && pay === "pickup") setPay("venmo");
  }, [fulfillment, pay]);
  useEffect(() => {
    if (!pickupDate && slots[0]) setPickupDate(slots[0].date);
  }, [slots, pickupDate]);

  const rows = useMemo(
    () =>
      lines.map((l, index) => {
        const p = catalog.get(l.slug);
        if (!p) return null;
        const price = priceOf(p, l.sizeId);
        const others = lines.filter((x, i) => i !== index && x.slug === l.slug).reduce((s, x) => s + x.qty, 0);
        const max = Math.max(0, p.stock - others);
        return { index, line: l, p, unit: price.cents, size: price.size, max, gone: p.hidden || p.stock <= 0 };
      }),
    [lines, catalog],
  );
  const live = rows.filter(Boolean) as NonNullable<(typeof rows)[number]>[];
  const subtotal = live.reduce((s, r) => s + r.unit * Math.min(r.line.qty, r.max), 0);
  const ship = fulfillment === "pickup" ? 0 : subtotal >= shipping.freeOverCents ? 0 : shipping.flatCents;
  const total = subtotal + ship;
  const blocked = catalog.loaded && live.some(r => r.gone || r.line.qty > r.max);
  const toFree = shipping.freeOverCents - subtotal;

  const place = trpc.shop.placeOrder.useMutation({
    onSuccess: r => {
      bag.clear();
      navigate(`/r/${r.token}`);
    },
    onError: e => {
      toast.error(e.message);
      catalog.refetch();
    },
  });

  if (!live.length) {
    return (
      <PageShell hideBag>
        <BackLink />
        <div className="flex min-h-[60dvh] flex-col items-start justify-center gap-8">
          <h1 className="display text-[56px] leading-[0.95] md:text-[88px]">Your bag is empty.</h1>
          <Link href="/" className={`${primaryBtn} w-auto px-10`}>
            Back to the shelves
          </Link>
        </div>
      </PageShell>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (blocked) {
      toast.error("Adjust the pieces marked in your bag first.");
      return;
    }
    place.mutate({
      items: live.map(r => ({ slug: r.p.slug, sizeId: r.line.sizeId, qty: r.line.qty })),
      fulfillment,
      name,
      email,
      phone: phone || undefined,
      ...(fulfillment === "ship" ? { address1, address2: address2 || undefined, city, state, zip } : { pickupDate }),
      paymentMethod: pay,
      note: note || undefined,
    });
  };

  const payOptions = payment.methods.filter(m => fulfillment === "pickup" || m.id !== "pickup");
  const slot = slots.find(s => s.date === pickupDate);

  return (
    <PageShell hideBag wide>
      <BackLink />
      <h1 className="display mb-8 mt-2 text-[56px] leading-[0.95] md:mb-12 md:text-[80px]">Your bag</h1>
      <form onSubmit={submit} className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:items-start md:gap-10">
        <div className="space-y-6 md:sticky md:top-6">
          <Section>
            <ul className="divide-y divide-line">
              {live.map(r => (
                <li key={`${r.p.slug}-${r.line.sizeId}`} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                  <div className="flex h-24 w-24 shrink-0 items-end justify-center rounded-2xl bg-wall pb-2 md:h-28 md:w-28">
                    <img src={r.p.photo.thumb} alt="" className="max-h-[84%] max-w-[84%] object-contain drop-shadow-[0_8px_8px_rgba(58,53,50,.22)]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="display text-[28px] leading-none">{r.p.name}</p>
                        <p className="mt-1 text-stone">
                          {glazeById(r.p.glaze).name}
                          {r.size ? ` · ${r.size.label}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${r.p.name}`}
                        onClick={() => bag.remove(r.index)}
                        className="-mr-3 -mt-3 flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-stone hover:bg-iron/5 hover:text-iron"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      {r.gone ? (
                        <span className="text-lg text-[#9A4B2E]">Sold out since you added it</span>
                      ) : r.p.kind === "one-of-one" || r.max <= 1 ? (
                        <span className="text-lg text-stone">{r.p.kind === "one-of-one" ? "One of one" : "The last one"}</span>
                      ) : (
                        <Stepper value={Math.min(r.line.qty, r.max)} min={1} max={Math.min(24, r.max)} onChange={n => bag.setQty(r.index, n)} />
                      )}
                      <span className="text-xl tabular-nums">{formatUSDExact(r.unit * Math.min(r.line.qty, r.max))}</span>
                    </div>
                    {!r.gone && r.line.qty > r.max && (
                      <button type="button" className="mt-2 min-h-14 text-left text-lg text-[#9A4B2E] underline underline-offset-4" onClick={() => bag.setQty(r.index, r.max)}>
                        Only {r.max} left — set to {r.max}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          <Section className="hidden md:block">
            <Totals subtotal={subtotal} ship={ship} total={total} fulfillment={fulfillment} toFree={toFree} />
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Delivery">
            <Segmented<Fulfillment>
              value={fulfillment}
              onChange={setFulfillment}
              options={[
                { id: "ship", label: "Ship it", sub: subtotal >= shipping.freeOverCents ? "Free shipping" : `${formatUSDExact(shipping.flatCents)} flat` },
                { id: "pickup", label: "Studio pickup", sub: "Free · Santa Fe" },
              ]}
            />
            {fulfillment === "ship" ? (
              <div className="mt-5 space-y-2">
                <input className={field} placeholder="Street address" autoComplete="address-line1" required value={address1} onChange={e => setAddress1(e.target.value)} />
                <input className={field} placeholder="Apt, suite (optional)" autoComplete="address-line2" value={address2} onChange={e => setAddress2(e.target.value)} />
                <input className={field} placeholder="City" autoComplete="address-level2" required value={city} onChange={e => setCity(e.target.value)} />
                <div className="grid grid-cols-2 gap-2">
                  <select className={field} aria-label="State" autoComplete="address-level1" value={state} onChange={e => setState(e.target.value)}>
                    {shipping.states.map(s => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <input
                    className={field}
                    placeholder="ZIP"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    required
                    pattern="\d{5}(-\d{4})?"
                    value={zip}
                    onChange={e => setZip(e.target.value.replace(/[^\d-]/g, "").slice(0, 10))}
                  />
                </div>
                <p className="pt-1 text-stone">{shipping.serviceLine}</p>
              </div>
            ) : (
              <div className="mt-5">
                <div className="flex flex-wrap gap-2">
                  {slots.map(s => (
                    <Chip key={s.date} on={s.date === pickupDate} onClick={() => setPickupDate(s.date)}>
                      {s.label}
                    </Chip>
                  ))}
                </div>
                {slot && (
                  <p className="mt-4 text-lg">
                    {slot.label}, {slot.window}
                    <span className="block text-stone">
                      {studio.address}, {studio.cityLine}
                    </span>
                  </p>
                )}
              </div>
            )}
          </Section>

          <Section title="You">
            <div className="space-y-2">
              <input className={field} placeholder="Full name" autoComplete="name" required value={name} onChange={e => setName(e.target.value)} />
              <div className="grid gap-2 md:grid-cols-2">
                <input className={field} placeholder="Email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
                <input className={field} placeholder="Phone (optional)" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} />
              </div>
              <textarea
                className="min-h-24 w-full rounded-2xl border border-line bg-white/70 px-4 py-3 text-lg outline-none placeholder:text-stone/70 focus:border-iron"
                placeholder="A gift? A note for Ana (optional)"
                maxLength={600}
                value={note}
                onChange={e => setNote(e.target.value)}
              />
            </div>
          </Section>

          <Section title="Payment">
            <div className="space-y-2" role="radiogroup" aria-label="Payment">
              {payOptions.map(m => {
                const on = pay === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPay(m.id as Pay)}
                    className={`flex min-h-16 w-full items-center gap-4 rounded-2xl px-4 py-3 text-left transition-colors ${on ? "bg-iron text-paper" : "bg-iron/[.06] hover:bg-iron/10"}`}
                  >
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-paper" : "border-iron/40"}`}>
                      {on && <span className="h-2.5 w-2.5 rounded-full bg-paper" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-lg font-medium">
                        {m.label} <span className={`font-normal ${on ? "text-paper/75" : "text-stone"}`}>· {m.handle}</span>
                      </span>
                      <span className={`block ${on ? "text-paper/75" : "text-stone"}`}>{m.line}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section className="md:hidden">
            <Totals subtotal={subtotal} ship={ship} total={total} fulfillment={fulfillment} toFree={toFree} />
          </Section>

          <button type="submit" disabled={place.isPending || blocked} className={`${primaryBtn} h-16 text-xl`}>
            {place.isPending ? "Placing your order…" : `Place order · ${formatUSDExact(total)}`}
          </button>
        </div>
      </form>
    </PageShell>
  );
}

function Totals({ subtotal, ship, total, fulfillment, toFree }: { subtotal: number; ship: number; total: number; fulfillment: Fulfillment; toFree: number }) {
  return (
    <div className="space-y-2 text-lg">
      <div className="flex justify-between">
        <span className="text-stone">Pieces</span>
        <span className="tabular-nums">{formatUSDExact(subtotal)}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-stone">{fulfillment === "pickup" ? "Studio pickup" : "Shipping"}</span>
        <span className="tabular-nums">{ship ? formatUSDExact(ship) : "Free"}</span>
      </div>
      {fulfillment === "ship" && toFree > 0 && <p className="text-stone">{formatUSDExact(toFree)} more and shipping is free.</p>}
      <div className="flex items-baseline justify-between border-t border-line pt-4">
        <span>Total</span>
        <span className="display text-[48px] leading-none tabular-nums">{formatUSDExact(total)}</span>
      </div>
    </div>
  );
}
