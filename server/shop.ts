import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import {
  brand,
  commission as commissionCfg,
  formatUSDExact,
  glazeById,
  pieceBySlug,
  pieces as cfgPieces,
  priceFor,
  shipping,
  type GlazeId,
} from "../shared/brand.config";
import { addDays, isoDate, upcomingPickupSlots } from "../shared/dates";
import {
  commissions,
  orders,
  pieces,
  restock,
  type CommissionRow,
  type OrderItem,
  type OrderRow,
  type RestockRow,
} from "../drizzle/schema";
import { getDb } from "./db";
import { notifyOwner } from "./_core/notification";

async function db() {
  const d = await getDb();
  if (!d) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database is not available" });
  return d;
}

const token = (prefix: "o" | "c" | "w") => `${prefix}_${nanoid(22)}`;

async function notify(title: string, content: string) {
  try {
    await notifyOwner({ title: title.slice(0, 1200), content: content.slice(0, 20000) });
  } catch (err) {
    console.warn("[notify] skipped:", err instanceof Error ? err.message : err);
  }
}

// ── Pieces ─────────────────────────────────────────────────────────────────

export type LivePiece = { slug: string; stock: number; priceCents: number | null; hidden: boolean };

/** Make sure every piece in brand.config has a stock row. Existing rows are never overwritten. */
export async function ensurePieceRows() {
  const d = await db();
  const rows = await d.select({ slug: pieces.slug }).from(pieces);
  const have = new Set(rows.map(r => r.slug));
  const missing = cfgPieces.filter(p => !have.has(p.slug));
  if (missing.length) {
    await d.insert(pieces).values(missing.map(p => ({ slug: p.slug, stock: p.seedStock })));
  }
}

export async function livePieces(): Promise<LivePiece[]> {
  const d = await db();
  const rows = await d.select().from(pieces);
  const bySlug = new Map(rows.map(r => [r.slug, r]));
  return cfgPieces.map(p => {
    const r = bySlug.get(p.slug);
    return { slug: p.slug, stock: r?.stock ?? p.seedStock, priceCents: r?.priceCents ?? null, hidden: r?.hidden ?? false };
  });
}

export function unitPrice(slug: string, sizeId: string | null | undefined, override: number | null) {
  const p = pieceBySlug(slug);
  return p ? priceFor(p, sizeId, override) : null;
}

export async function updatePiece(slug: string, patch: { stock?: number; priceCents?: number | null; hidden?: boolean }) {
  if (!pieceBySlug(slug)) throw new TRPCError({ code: "NOT_FOUND", message: "Unknown piece" });
  const d = await db();
  await ensurePieceRows();
  await d.update(pieces).set(patch).where(eq(pieces.slug, slug));
  return { ok: true };
}

// ── Orders ─────────────────────────────────────────────────────────────────

export type PlaceOrderInput = {
  items: { slug: string; sizeId?: string | null; qty: number }[];
  fulfillment: "ship" | "pickup";
  name: string;
  email: string;
  phone?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  zip?: string;
  pickupDate?: string;
  paymentMethod: string;
  note?: string;
};

export function shippingFor(subtotalCents: number, fulfillment: "ship" | "pickup") {
  if (fulfillment === "pickup") return 0;
  return subtotalCents >= shipping.freeOverCents ? 0 : shipping.flatCents;
}

export async function placeOrder(input: PlaceOrderInput) {
  const d = await db();
  await ensurePieceRows();
  if (!input.items.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Your bag is empty." });
  if (input.fulfillment === "ship") {
    if (!input.address1 || !input.city || !input.state || !input.zip) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Add a shipping address." });
    }
  }
  let pickupWindow: string | null = null;
  if (input.fulfillment === "pickup") {
    const slot = upcomingPickupSlots().find(s => s.date === input.pickupDate);
    if (!slot) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a pickup day." });
    pickupWindow = slot.window;
  }
  if (input.paymentMethod === "pickup" && input.fulfillment !== "pickup") {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Pay at pickup is for studio pickup only." });
  }

  const live = new Map((await livePieces()).map(p => [p.slug, p]));
  // merge duplicate lines
  const merged = new Map<string, { slug: string; sizeId: string | null; qty: number }>();
  for (const it of input.items) {
    const key = `${it.slug}|${it.sizeId ?? ""}`;
    const prev = merged.get(key);
    merged.set(key, { slug: it.slug, sizeId: it.sizeId ?? null, qty: (prev?.qty ?? 0) + it.qty });
  }
  const perSlug = new Map<string, number>();
  const items: OrderItem[] = [];
  for (const it of Array.from(merged.values())) {
    const cfg = pieceBySlug(it.slug);
    const lp = live.get(it.slug);
    if (!cfg || !lp || lp.hidden) throw new TRPCError({ code: "BAD_REQUEST", message: "A piece in your bag is no longer on the shelf." });
    const price = unitPrice(it.slug, it.sizeId, lp.priceCents)!;
    perSlug.set(it.slug, (perSlug.get(it.slug) ?? 0) + it.qty);
    items.push({
      slug: it.slug,
      name: cfg.name,
      glaze: glazeById(cfg.glaze).name,
      sizeId: price.size?.id ?? null,
      sizeLabel: price.size?.label ?? null,
      qty: it.qty,
      unitCents: price.cents,
    });
  }
  const subtotal = items.reduce((s, i) => s + i.unitCents * i.qty, 0);
  const ship = shippingFor(subtotal, input.fulfillment);
  const tok = token("o");

  const id = await d.transaction(async tx => {
    for (const [slug, qty] of Array.from(perSlug.entries())) {
      const res = await tx
        .update(pieces)
        .set({ stock: sql`${pieces.stock} - ${qty}` })
        .where(and(eq(pieces.slug, slug), sql`${pieces.stock} >= ${qty}`));
      const affected = (res as unknown as [{ affectedRows: number }])[0]?.affectedRows ?? 0;
      if (!affected) {
        const cfg = pieceBySlug(slug);
        throw new TRPCError({ code: "CONFLICT", message: `Only a few ${cfg?.name ?? "pieces"} left — check your bag.` });
      }
    }
    const inserted = await tx.insert(orders).values({
      token: tok,
      code: tok.slice(0, 20),
      fulfillment: input.fulfillment,
      name: input.name,
      email: input.email,
      phone: input.phone || null,
      address1: input.fulfillment === "ship" ? input.address1 ?? null : null,
      address2: input.fulfillment === "ship" ? input.address2 || null : null,
      city: input.fulfillment === "ship" ? input.city ?? null : null,
      state: input.fulfillment === "ship" ? input.state ?? null : null,
      zip: input.fulfillment === "ship" ? input.zip ?? null : null,
      pickupDate: input.fulfillment === "pickup" ? input.pickupDate ?? null : null,
      pickupWindow,
      items,
      subtotalCents: subtotal,
      shippingCents: ship,
      totalCents: subtotal + ship,
      paymentMethod: input.paymentMethod,
      note: input.note || null,
    });
    const newId = (inserted as unknown as [{ insertId: number }])[0].insertId;
    await tx.update(orders).set({ code: `${brand.orderPrefix}-${1040 + newId}` }).where(eq(orders.id, newId));
    return newId;
  });

  const code = `${brand.orderPrefix}-${1040 + id}`;
  await notify(
    `New order ${code} · ${formatUSDExact(subtotal + ship)}`,
    [
      `${input.name} (${input.email}${input.phone ? `, ${input.phone}` : ""})`,
      input.fulfillment === "pickup" ? `Studio pickup ${input.pickupDate} ${pickupWindow}` : `Ship to ${input.city}, ${input.state} ${input.zip}`,
      ...items.map(i => `${i.qty} × ${i.name} — ${i.glaze}${i.sizeLabel ? `, ${i.sizeLabel}` : ""}`),
      `Payment: ${input.paymentMethod}`,
      input.note ? `Note: ${input.note}` : "",
    ].filter(Boolean).join("\n"),
  );
  return { token: tok, code };
}

async function restoreStock(items: OrderItem[]) {
  const d = await db();
  for (const it of items) {
    await d.update(pieces).set({ stock: sql`${pieces.stock} + ${it.qty}` }).where(eq(pieces.slug, it.slug));
  }
}

async function orderByToken(tok: string) {
  const d = await db();
  const [row] = await d.select().from(orders).where(eq(orders.token, tok)).limit(1);
  return row;
}

export async function cancelOrderByToken(tok: string) {
  const row = await orderByToken(tok);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Order not found" });
  if (!["received", "confirmed"].includes(row.status)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "This order is already packed. Message Ana to change it." });
  }
  const d = await db();
  await d.update(orders).set({ status: "cancelled" }).where(eq(orders.id, row.id));
  await restoreStock(row.items);
  await notify(`Order ${row.code} cancelled by customer`, `${row.name} cancelled ${row.code}. Stock was put back on the shelf.`);
  return { ok: true };
}

export async function changePickupByToken(tok: string, date: string) {
  const row = await orderByToken(tok);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Order not found" });
  if (row.fulfillment !== "pickup" || ["completed", "cancelled"].includes(row.status)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "This order can no longer change its pickup day." });
  }
  const slot = upcomingPickupSlots().find(s => s.date === date);
  if (!slot) throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a pickup day from the list." });
  const d = await db();
  await d.update(orders).set({ pickupDate: slot.date, pickupWindow: slot.window }).where(eq(orders.id, row.id));
  await notify(`Pickup moved · ${row.code}`, `${row.name} moved pickup to ${slot.label}, ${slot.window}.`);
  return { ok: true };
}

export async function listOrders(status?: OrderRow["status"]) {
  const d = await db();
  const q = d.select().from(orders);
  return (status ? q.where(eq(orders.status, status)) : q).orderBy(desc(orders.createdAt)).limit(300);
}

export async function updateOrder(
  id: number,
  patch: Partial<Pick<OrderRow, "status" | "paid" | "trackingNumber" | "studioNote">>,
) {
  const d = await db();
  const [row] = await d.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Order not found" });
  if (patch.status === "cancelled" && row.status !== "cancelled") await restoreStock(row.items);
  await d.update(orders).set(patch).where(eq(orders.id, id));
  return { ok: true };
}

// ── Commissions ────────────────────────────────────────────────────────────

export type CommissionInput = {
  form: string;
  glaze: string;
  quantity: number;
  neededBy: string;
  useFor?: string;
  notes?: string;
  name: string;
  email: string;
  phone?: string;
};

export function earliestNeededBy() {
  return isoDate(addDays(new Date(), commissionCfg.leadWeeks * 7));
}

export async function requestCommission(input: CommissionInput) {
  const form = commissionCfg.forms.find(f => f.id === input.form);
  const glazeOk = commissionCfg.glazes.some(g => g.id === input.glaze);
  if (!form || !glazeOk) throw new TRPCError({ code: "BAD_REQUEST", message: "Pick a form and a glaze." });
  if (input.quantity < commissionCfg.minQty || input.quantity > commissionCfg.maxQty) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Commissions start at ${commissionCfg.minQty} pieces.` });
  }
  if (input.neededBy < earliestNeededBy()) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Allow at least ${commissionCfg.leadWeeks} weeks.` });
  }
  const d = await db();
  const tok = token("c");
  const inserted = await d.insert(commissions).values({
    token: tok,
    code: tok.slice(0, 20),
    form: input.form,
    glaze: input.glaze,
    quantity: input.quantity,
    neededBy: input.neededBy,
    useFor: input.useFor || null,
    notes: input.notes || null,
    name: input.name,
    email: input.email,
    phone: input.phone || null,
  });
  const id = (inserted as unknown as [{ insertId: number }])[0].insertId;
  const code = `${brand.orderPrefix}-C${200 + id}`;
  await d.update(commissions).set({ code }).where(eq(commissions.id, id));
  await notify(
    `Commission request ${code}`,
    [
      `${input.name} (${input.email}${input.phone ? `, ${input.phone}` : ""})`,
      `${input.quantity} × ${form.name} in ${glazeById(input.glaze as GlazeId).name}`,
      `Needed by ${input.neededBy}`,
      input.useFor ? `For: ${input.useFor}` : "",
      input.notes ? `Notes: ${input.notes}` : "",
      "Send a quote from /admin.",
    ].filter(Boolean).join("\n"),
  );
  return { token: tok, code };
}

async function commissionByToken(tok: string) {
  const d = await db();
  const [row] = await d.select().from(commissions).where(eq(commissions.token, tok)).limit(1);
  return row;
}

export async function respondToQuote(tok: string, answer: "accept" | "decline") {
  const row = await commissionByToken(tok);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Request not found" });
  if (row.status !== "quoted") throw new TRPCError({ code: "BAD_REQUEST", message: "There is no open quote to answer." });
  const d = await db();
  const status = answer === "accept" ? "accepted" : "declined";
  await d.update(commissions).set({ status }).where(eq(commissions.id, row.id));
  await notify(
    `Quote ${answer === "accept" ? "accepted" : "declined"} · ${row.code}`,
    `${row.name} ${answer === "accept" ? "accepted" : "declined"} the quote of ${formatUSDExact(row.quoteCents ?? 0)}.`,
  );
  return { ok: true };
}

export async function changeNeededBy(tok: string, date: string) {
  const row = await commissionByToken(tok);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Request not found" });
  if (!["requested", "quoted"].includes(row.status)) throw new TRPCError({ code: "BAD_REQUEST", message: "The date is set — message Ana to change it." });
  if (date < earliestNeededBy()) throw new TRPCError({ code: "BAD_REQUEST", message: `Allow at least ${commissionCfg.leadWeeks} weeks.` });
  const d = await db();
  await d.update(commissions).set({ neededBy: date }).where(eq(commissions.id, row.id));
  await notify(`New date · ${row.code}`, `${row.name} now needs the pieces by ${date}.`);
  return { ok: true };
}

export async function cancelCommission(tok: string) {
  const row = await commissionByToken(tok);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Request not found" });
  if (!["requested", "quoted"].includes(row.status)) throw new TRPCError({ code: "BAD_REQUEST", message: "Work has started — message Ana." });
  const d = await db();
  await d.update(commissions).set({ status: "cancelled" }).where(eq(commissions.id, row.id));
  await notify(`Commission withdrawn · ${row.code}`, `${row.name} withdrew the request.`);
  return { ok: true };
}

export async function listCommissions() {
  const d = await db();
  return d.select().from(commissions).orderBy(desc(commissions.createdAt)).limit(300);
}

export async function quoteCommission(id: number, quoteCents: number, readyBy: string, message: string) {
  const d = await db();
  await d
    .update(commissions)
    .set({ quoteCents, quoteReadyBy: readyBy, quoteMessage: message || null, quotedAt: new Date(), status: "quoted" })
    .where(eq(commissions.id, id));
  return { ok: true };
}

export async function updateCommissionStatus(id: number, status: CommissionRow["status"]) {
  const d = await db();
  await d.update(commissions).set({ status }).where(eq(commissions.id, id));
  return { ok: true };
}

// ── Restock list ───────────────────────────────────────────────────────────

export async function joinRestock(input: { slug: string; name: string; email: string; phone?: string }) {
  const cfg = pieceBySlug(input.slug);
  if (!cfg) throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown piece" });
  const d = await db();
  // Guest sign-ups are independent. A contact address is not proof of ownership of an earlier entry.
  const tok = token("w");
  await d.insert(restock).values({ token: tok, slug: input.slug, name: input.name, email: input.email, phone: input.phone || null });
  await notify(
    `Restock list · ${cfg.name} (${glazeById(cfg.glaze).name})`,
    `${input.name} (${input.email}) wants a note when ${cfg.name} in ${glazeById(cfg.glaze).name} is back.`,
  );
  return { token: tok };
}

async function restockByToken(tok: string) {
  const d = await db();
  const [row] = await d.select().from(restock).where(eq(restock.token, tok)).limit(1);
  return row;
}

export async function setRestockByToken(tok: string, status: "waiting" | "left") {
  const row = await restockByToken(tok);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Not found" });
  const d = await db();
  await d.update(restock).set({ status }).where(eq(restock.id, row.id));
  return { ok: true };
}

export async function listRestock() {
  const d = await db();
  return d.select().from(restock).orderBy(desc(restock.createdAt)).limit(500);
}

export async function updateRestock(ids: number[], status: RestockRow["status"]) {
  if (!ids.length) return { ok: true };
  const d = await db();
  await d.update(restock).set({ status }).where(inArray(restock.id, ids));
  return { ok: true };
}

// ── Status page ────────────────────────────────────────────────────────────

export async function statusByToken(tok: string) {
  if (tok.startsWith("o_")) {
    const row = await orderByToken(tok);
    if (!row) return null;
    const { email: _e, phone: _p, studioNote: _s, ...safe } = row;
    return { kind: "order" as const, order: { ...safe, emailHint: maskEmail(row.email) } };
  }
  if (tok.startsWith("c_")) {
    const row = await commissionByToken(tok);
    if (!row) return null;
    const { email: _e, phone: _p, ...safe } = row;
    return { kind: "commission" as const, commission: { ...safe, emailHint: maskEmail(row.email), earliest: earliestNeededBy() } };
  }
  if (tok.startsWith("w_")) {
    const row = await restockByToken(tok);
    if (!row) return null;
    const d = await db();
    const ahead = await d
      .select({ n: sql<number>`count(*)` })
      .from(restock)
      .where(and(eq(restock.slug, row.slug), eq(restock.status, "waiting"), sql`${restock.id} < ${row.id}`));
    const live = (await livePieces()).find(p => p.slug === row.slug);
    const { email: _e, phone: _p, ...safe } = row;
    return {
      kind: "restock" as const,
      restock: { ...safe, emailHint: maskEmail(row.email), position: Number(ahead[0]?.n ?? 0) + 1, inStock: (live?.stock ?? 0) > 0 },
    };
  }
  return null;
}

function maskEmail(email: string) {
  const [u, dom] = email.split("@");
  if (!dom) return email;
  return `${u.slice(0, 1)}${"•".repeat(Math.max(1, Math.min(6, u.length - 1)))}@${dom}`;
}
