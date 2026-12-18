import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, publicProcedure, router } from "./_core/trpc";
import { upcomingPickupSlots } from "../shared/dates";
import * as shop from "./shop";

const email = z.string().trim().email("Enter a valid email").max(200);
const name = z.string().trim().min(1, "Add your name").max(120);
const phone = z.string().trim().max(40).optional();
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const statusToken = z.string().min(6).max(40);

const shopRouter = router({
  pieces: publicProcedure.query(() => shop.livePieces()),
  pickupSlots: publicProcedure.query(() => upcomingPickupSlots()),
  earliestNeededBy: publicProcedure.query(() => shop.earliestNeededBy()),
  placeOrder: publicProcedure
    .input(
      z.object({
        items: z
          .array(z.object({ slug: z.string().max(80), sizeId: z.string().max(20).nullish(), qty: z.number().int().min(1).max(24) }))
          .min(1)
          .max(30),
        fulfillment: z.enum(["ship", "pickup"]),
        name,
        email,
        phone,
        address1: z.string().trim().max(200).optional(),
        address2: z.string().trim().max(200).optional(),
        city: z.string().trim().max(100).optional(),
        state: z.string().trim().length(2).optional(),
        zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/, "ZIP looks off").optional(),
        pickupDate: isoDay.optional(),
        paymentMethod: z.enum(["venmo", "zelle", "pickup"]),
        note: z.string().trim().max(600).optional(),
      }),
    )
    .mutation(({ input }) => shop.placeOrder(input)),
  requestCommission: publicProcedure
    .input(
      z.object({
        form: z.string().max(40),
        glaze: z.string().max(40),
        quantity: z.number().int().min(1).max(500),
        neededBy: isoDay,
        useFor: z.string().max(60).optional(),
        notes: z.string().trim().max(1200).optional(),
        name,
        email,
        phone,
      }),
    )
    .mutation(({ input }) => shop.requestCommission(input)),
  joinRestock: publicProcedure
    .input(z.object({ slug: z.string().max(80), name, email, phone }))
    .mutation(({ input }) => shop.joinRestock(input)),
});

const statusRouter = router({
  get: publicProcedure.input(z.object({ token: statusToken })).query(({ input }) => shop.statusByToken(input.token)),
  cancelOrder: publicProcedure.input(z.object({ token: statusToken })).mutation(({ input }) => shop.cancelOrderByToken(input.token)),
  changePickup: publicProcedure
    .input(z.object({ token: statusToken, date: isoDay }))
    .mutation(({ input }) => shop.changePickupByToken(input.token, input.date)),
  answerQuote: publicProcedure
    .input(z.object({ token: statusToken, answer: z.enum(["accept", "decline"]) }))
    .mutation(({ input }) => shop.respondToQuote(input.token, input.answer)),
  changeNeededBy: publicProcedure
    .input(z.object({ token: statusToken, date: isoDay }))
    .mutation(({ input }) => shop.changeNeededBy(input.token, input.date)),
  withdrawCommission: publicProcedure
    .input(z.object({ token: statusToken }))
    .mutation(({ input }) => shop.cancelCommission(input.token)),
  setRestock: publicProcedure
    .input(z.object({ token: statusToken, status: z.enum(["waiting", "left"]) }))
    .mutation(({ input }) => shop.setRestockByToken(input.token, input.status)),
});

const adminRouter = router({
  orders: adminProcedure.query(() => shop.listOrders()),
  updateOrder: adminProcedure
    .input(
      z.object({
        id: z.number().int(),
        status: z.enum(["received", "confirmed", "ready", "shipped", "completed", "cancelled"]).optional(),
        paid: z.boolean().optional(),
        trackingNumber: z.string().trim().max(60).nullish(),
        studioNote: z.string().trim().max(1000).nullish(),
      }),
    )
    .mutation(({ input: { id, ...patch } }) => shop.updateOrder(id, patch)),
  commissions: adminProcedure.query(() => shop.listCommissions()),
  quote: adminProcedure
    .input(
      z.object({
        id: z.number().int(),
        quoteCents: z.number().int().min(100).max(10_000_000),
        readyBy: isoDay,
        message: z.string().trim().max(1000),
      }),
    )
    .mutation(({ input }) => shop.quoteCommission(input.id, input.quoteCents, input.readyBy, input.message)),
  commissionStatus: adminProcedure
    .input(
      z.object({
        id: z.number().int(),
        status: z.enum(["requested", "quoted", "accepted", "declined", "in_studio", "ready", "completed", "cancelled"]),
      }),
    )
    .mutation(({ input }) => shop.updateCommissionStatus(input.id, input.status)),
  restock: adminProcedure.query(() => shop.listRestock()),
  updateRestock: adminProcedure
    .input(z.object({ ids: z.array(z.number().int()).max(500), status: z.enum(["waiting", "notified", "left"]) }))
    .mutation(({ input }) => shop.updateRestock(input.ids, input.status)),
  pieces: adminProcedure.query(() => shop.livePieces()),
  updatePiece: adminProcedure
    .input(
      z.object({
        slug: z.string().max(80),
        stock: z.number().int().min(0).max(999).optional(),
        priceCents: z.number().int().min(0).max(10_000_000).nullish(),
        hidden: z.boolean().optional(),
      }),
    )
    .mutation(({ input: { slug, ...patch } }) => shop.updatePiece(slug, patch)),
});

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  shop: shopRouter,
  status: statusRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
