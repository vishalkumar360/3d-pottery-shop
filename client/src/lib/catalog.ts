import { useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { pieces, priceFor, type Piece } from "@shared/brand.config";

export type ShelfPiece = Piece & { stock: number; hidden: boolean; override: number | null };

/** Pieces from brand.config merged with live stock, price and visibility from the database. */
export function useCatalog() {
  const q = trpc.shop.pieces.useQuery(undefined, { staleTime: 20_000, refetchOnWindowFocus: true, retry: 1 });
  return useMemo(() => {
    const live = new Map((q.data ?? []).map(p => [p.slug, p]));
    const list: ShelfPiece[] = pieces.map(p => {
      const l = live.get(p.slug);
      return { ...p, stock: l?.stock ?? p.seedStock, hidden: l?.hidden ?? false, override: l?.priceCents ?? null };
    });
    const bySlug = new Map(list.map(p => [p.slug, p]));
    const visible = list.filter(p => !p.hidden);
    return {
      loaded: q.isSuccess,
      settled: q.isSuccess || q.isError,
      list,
      visible,
      get: (slug: string) => bySlug.get(slug),
      hidden: new Set(list.filter(p => p.hidden).map(p => p.slug)),
      refetch: q.refetch,
    };
  }, [q.data, q.isSuccess, q.isError, q.refetch]);
}

export const priceOf = (p: ShelfPiece, sizeId?: string | null) => priceFor(p, sizeId, p.override);

/** The cheapest price of a piece, for labels. */
export const fromPrice = (p: ShelfPiece) => priceFor(p, p.sizes?.[0]?.id ?? null, p.override).cents;

export function stockLine(p: ShelfPiece) {
  if (p.stock <= 0) return "Sold out";
  if (p.kind === "one-of-one") return "One of one";
  if (p.stock <= 3) return `Only ${p.stock} left`;
  return `${p.stock} on the shelf`;
}
