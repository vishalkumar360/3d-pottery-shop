import {
  boolean,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow. Only the project owner (role = admin) can open /admin.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** Live stock and price for each piece defined in shared/brand.config.ts (matched by slug). */
export const pieces = mysqlTable("pieces", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  stock: int("stock").notNull().default(0),
  /** Null = use the price from brand.config. */
  priceCents: int("priceCents"),
  hidden: boolean("hidden").notNull().default(false),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type PieceRow = typeof pieces.$inferSelect;

export type OrderItem = {
  slug: string;
  name: string;
  glaze: string;
  sizeId?: string | null;
  sizeLabel?: string | null;
  qty: number;
  unitCents: number;
};

export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  token: varchar("token", { length: 40 }).notNull().unique(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  status: mysqlEnum("status", ["received", "confirmed", "ready", "shipped", "completed", "cancelled"])
    .notNull()
    .default("received"),
  fulfillment: mysqlEnum("fulfillment", ["ship", "pickup"]).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  address1: varchar("address1", { length: 200 }),
  address2: varchar("address2", { length: 200 }),
  city: varchar("city", { length: 100 }),
  state: varchar("state", { length: 2 }),
  zip: varchar("zip", { length: 10 }),
  /** Pickup window chosen at checkout, ISO date "YYYY-MM-DD" + window label. */
  pickupDate: varchar("pickupDate", { length: 10 }),
  pickupWindow: varchar("pickupWindow", { length: 40 }),
  items: json("items").$type<OrderItem[]>().notNull(),
  subtotalCents: int("subtotalCents").notNull(),
  shippingCents: int("shippingCents").notNull().default(0),
  totalCents: int("totalCents").notNull(),
  paymentMethod: varchar("paymentMethod", { length: 20 }).notNull(),
  paid: boolean("paid").notNull().default(false),
  trackingNumber: varchar("trackingNumber", { length: 60 }),
  note: text("note"),
  studioNote: text("studioNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type OrderRow = typeof orders.$inferSelect;

export const commissions = mysqlTable("commissions", {
  id: int("id").autoincrement().primaryKey(),
  token: varchar("token", { length: 40 }).notNull().unique(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  status: mysqlEnum("status", ["requested", "quoted", "accepted", "declined", "in_studio", "ready", "completed", "cancelled"])
    .notNull()
    .default("requested"),
  form: varchar("form", { length: 40 }).notNull(),
  glaze: varchar("glaze", { length: 40 }).notNull(),
  quantity: int("quantity").notNull(),
  neededBy: varchar("neededBy", { length: 10 }).notNull(),
  useFor: varchar("useFor", { length: 60 }),
  notes: text("notes"),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  quoteCents: int("quoteCents"),
  quoteReadyBy: varchar("quoteReadyBy", { length: 10 }),
  quoteMessage: text("quoteMessage"),
  quotedAt: timestamp("quotedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CommissionRow = typeof commissions.$inferSelect;

export const restock = mysqlTable("restock", {
  id: int("id").autoincrement().primaryKey(),
  token: varchar("token", { length: 40 }).notNull().unique(),
  slug: varchar("slug", { length: 80 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  email: varchar("email", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  status: mysqlEnum("status", ["waiting", "notified", "left"]).notNull().default("waiting"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type RestockRow = typeof restock.$inferSelect;
