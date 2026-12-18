/**
 * Sample data for the template. Runs on server start and only fills tables that are empty,
 * so edits made in /admin are never overwritten. To start clean, see CUSTOMIZE.md §7.
 */
import { count } from "drizzle-orm";
import { nanoid } from "nanoid";
import { brand, glazeById, pieceBySlug, shipping } from "../shared/brand.config";
import { addDays, isoDate, upcomingPickupSlots } from "../shared/dates";
import { commissions, orders, restock, type OrderItem } from "../drizzle/schema";
import { getDb } from "./db";
import { ensurePieceRows } from "./shop";

const daysAgo = (n: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 15, 0, 0);
  return d;
};

const item = (slug: string, qty: number, sizeId?: string): OrderItem => {
  const p = pieceBySlug(slug)!;
  const size = p.sizes?.find(s => s.id === sizeId) ?? p.sizes?.[0];
  return {
    slug,
    name: p.name,
    glaze: glazeById(p.glaze).name,
    sizeId: size?.id ?? null,
    sizeLabel: size?.label ?? null,
    qty,
    unitCents: size?.priceCents ?? p.priceCents,
  };
};

const tok = (p: string, _n: number) => `${p}_${nanoid(22)}`;

/** false = never add sample orders, commissions or restock sign-ups (set this before clearing them). */
export const SAMPLE_DATA = true;

export async function seedIfEmpty() {
  const db = await getDb();
  if (!db) return;
  try {
    await ensurePieceRows();
    if (!SAMPLE_DATA) return;
    const [{ n: orderCount }] = await db.select({ n: count() }).from(orders);
    if (Number(orderCount) === 0) await seedOrders();
    const [{ n: comCount }] = await db.select({ n: count() }).from(commissions);
    if (Number(comCount) === 0) await seedCommissions();
    const [{ n: rsCount }] = await db.select({ n: count() }).from(restock);
    if (Number(rsCount) === 0) await seedRestock();
  } catch (err) {
    console.warn("[seed] skipped:", err instanceof Error ? err.message : err);
  }
}

async function seedOrders() {
  const db = (await getDb())!;
  const slots = upcomingPickupSlots();
  const pastSlot = isoDate(daysAgo(5));
  type Seed = {
    status: "received" | "confirmed" | "ready" | "shipped" | "completed" | "cancelled";
    fulfillment: "ship" | "pickup";
    name: string;
    email: string;
    phone?: string;
    addr?: [string, string, string, string];
    pickup?: { date: string; window: string };
    items: OrderItem[];
    pay: string;
    paid: boolean;
    ago: number;
    note?: string;
    tracking?: string;
  };
  const rows: Seed[] = [
    { status: "received", fulfillment: "pickup", name: "Maya Castillo", email: "maya.castillo@example.com", phone: "(555) 010-0187", pickup: { date: slots[0].date, window: slots[0].window }, items: [item("everyday-mug-celadon", 2, "14oz")], pay: "pickup", paid: false, ago: 0, note: "Gift for my parents — could you wrap them?" },
    { status: "received", fulfillment: "ship", name: "Theo Brandt", email: "theo.brandt@example.com", addr: ["482 Larkin St, Apt 3", "San Francisco", "CA", "94102"], items: [item("moon-jar-ash", 1)], pay: "zelle", paid: false, ago: 1 },
    { status: "confirmed", fulfillment: "ship", name: "Priya Raman", email: "priya.r@example.com", phone: "(555) 010-0133", addr: ["19 Orchard Ln", "Ann Arbor", "MI", "48104"], items: [item("breakfast-bowl-celadon", 4, "6in"), item("pinch-cup-shino", 2)], pay: "venmo", paid: true, ago: 2 },
    { status: "confirmed", fulfillment: "pickup", name: "Daniel Ortiz", email: "dortiz@example.com", phone: "(555) 010-0119", pickup: { date: slots[1].date, window: slots[1].window }, items: [item("bud-vase-celadon", 3)], pay: "pickup", paid: false, ago: 3 },
    { status: "ready", fulfillment: "pickup", name: "Hannah Lee", email: "hannah.lee@example.com", pickup: { date: slots[0].date, window: slots[0].window }, items: [item("everyday-mug-iron", 1, "10oz"), item("faceted-tumbler-ash", 2)], pay: "venmo", paid: true, ago: 5 },
    { status: "shipped", fulfillment: "ship", name: "Marcus Webb", email: "marcus.webb@example.com", addr: ["2210 E 12th Ave", "Denver", "CO", "80206"], items: [item("noodle-bowl-cobalt", 2)], pay: "zelle", paid: true, ago: 7, tracking: "9405 5036 9930 0012 4471 08" },
    { status: "shipped", fulfillment: "ship", name: "Elena Sousa", email: "elena.sousa@example.com", phone: "(555) 010-0164", addr: ["77 Water St", "Portland", "ME", "04101"], items: [item("serving-bowl-ash", 1)], pay: "venmo", paid: true, ago: 9, tracking: "9405 5036 9930 0012 4398 52" },
    { status: "completed", fulfillment: "pickup", name: "Sam Whitaker", email: "sam.whitaker@example.com", pickup: { date: pastSlot, window: "10 am–2 pm" }, items: [item("everyday-mug-cobalt", 2, "14oz")], pay: "pickup", paid: true, ago: 12 },
    { status: "completed", fulfillment: "ship", name: "June Park", email: "june.park@example.com", addr: ["301 Cedar Ave", "Austin", "TX", "78704"], items: [item("bud-vase-iron", 2), item("pinch-cup-celadon", 1)], pay: "zelle", paid: true, ago: 16 },
    { status: "cancelled", fulfillment: "ship", name: "Ruth Kaplan", email: "ruth.k@example.com", addr: ["9 Birch Rd", "Burlington", "VT", "05401"], items: [item("bottle-vase-cobalt", 1)], pay: "venmo", paid: false, ago: 6, note: "Ordered the wrong one, sorry!" },
  ];
  let i = 0;
  for (const r of rows) {
    i++;
    const subtotal = r.items.reduce((s, it) => s + it.unitCents * it.qty, 0);
    const ship = r.fulfillment === "pickup" ? 0 : subtotal >= shipping.freeOverCents ? 0 : shipping.flatCents;
    const t = tok("o", i);
    await db.insert(orders).values({
      token: t,
      code: `${brand.orderPrefix}-${1000 + i}`,
      status: r.status,
      fulfillment: r.fulfillment,
      name: r.name,
      email: r.email,
      phone: r.phone ?? null,
      address1: r.addr?.[0] ?? null,
      city: r.addr?.[1] ?? null,
      state: r.addr?.[2] ?? null,
      zip: r.addr?.[3] ?? null,
      pickupDate: r.pickup?.date ?? null,
      pickupWindow: r.pickup?.window ?? null,
      items: r.items,
      subtotalCents: subtotal,
      shippingCents: ship,
      totalCents: subtotal + ship,
      paymentMethod: r.pay,
      paid: r.paid,
      trackingNumber: r.tracking ?? null,
      note: r.note ?? null,
      createdAt: daysAgo(r.ago, 9 + (i % 7)),
    });
  }
}

async function seedCommissions() {
  const db = (await getDb())!;
  const later = (weeks: number) => isoDate(addDays(new Date(), weeks * 7));
  const rows = [
    { status: "requested" as const, form: "mug", glaze: "celadon", quantity: 24, neededBy: later(10), useFor: "Restaurant or café", notes: "Opening a small coffee bar on Canyon Rd. Would love our initials stamped on the foot.", name: "Lucía Moreno", email: "lucia@example.com", phone: "(555) 010-0172", ago: 1 },
    { status: "quoted" as const, form: "plate", glaze: "iron", quantity: 8, neededBy: later(9), useFor: "For my own table", notes: "Dinner plates for a family of eight.", name: "Grant Holloway", email: "grant.h@example.com", ago: 4, quote: { cents: 46400, readyBy: later(8), msg: "Eight 10.5 in plates in Iron Speckle, plus one spare in case of a kiln loss. Ready the week before your date." } },
    { status: "accepted" as const, form: "bowl", glaze: "cobalt", quantity: 12, neededBy: later(7), useFor: "Wedding or gift set", notes: "Guest gifts for our wedding — 12 small bowls.", name: "Aisha & Ben", email: "aisha.ben@example.com", phone: "(555) 010-0148", ago: 11, quote: { cents: 57600, readyBy: later(6), msg: "Twelve 5 in bowls in Cobalt. Deposit invoice sent." } },
    { status: "in_studio" as const, form: "tumbler", glaze: "ash", quantity: 16, neededBy: later(4), useFor: "Restaurant or café", notes: "Water tumblers for the bar.", name: "Owen Fitch", email: "owen@example.com", ago: 25, quote: { cents: 60800, readyBy: later(3), msg: "Sixteen faceted tumblers in Wood Ash." } },
    { status: "declined" as const, form: "vase", glaze: "shino", quantity: 6, neededBy: later(8), useFor: "Wedding or gift set", notes: "Centerpieces.", name: "Claire Dubois", email: "claire.d@example.com", ago: 14, quote: { cents: 52800, readyBy: later(7), msg: "Six 8 in shino vases." } },
  ];
  let i = 0;
  for (const r of rows) {
    i++;
    await db.insert(commissions).values({
      token: tok("c", i),
      code: `${brand.orderPrefix}-C${200 + i}`,
      status: r.status,
      form: r.form,
      glaze: r.glaze,
      quantity: r.quantity,
      neededBy: r.neededBy,
      useFor: r.useFor,
      notes: r.notes,
      name: r.name,
      email: r.email,
      phone: r.phone ?? null,
      quoteCents: r.quote?.cents ?? null,
      quoteReadyBy: r.quote?.readyBy ?? null,
      quoteMessage: r.quote?.msg ?? null,
      quotedAt: r.quote ? daysAgo(r.ago - 1) : null,
      createdAt: daysAgo(r.ago),
    });
  }
}

async function seedRestock() {
  const db = (await getDb())!;
  const rows = [
    ["everyday-mug-cobalt", "Nora Quinn", "nora.q@example.com", 9],
    ["everyday-mug-cobalt", "Felix Grant", "felix.grant@example.com", 6],
    ["everyday-mug-cobalt", "Ivy Chen", "ivy.chen@example.com", 2],
    ["bud-vase-iron", "Rosa Delgado", "rosa.d@example.com", 8],
    ["bud-vase-iron", "Tom Becker", "tbecker@example.com", 3],
    ["serving-bowl-ash", "Mina Patel", "mina.patel@example.com", 5],
    ["serving-bowl-ash", "Leo Martins", "leo.m@example.com", 1],
    ["pinch-cup-celadon", "Grace Kim", "grace.kim@example.com", 20],
  ] as const;
  let i = 0;
  for (const [slug, name, email, ago] of rows) {
    i++;
    await db.insert(restock).values({
      token: tok("w", i),
      slug,
      name,
      email,
      status: slug === "pinch-cup-celadon" ? "notified" : "waiting",
      createdAt: daysAgo(ago),
    });
  }
}
