import { useSyncExternalStore } from "react";
import { pieceBySlug } from "@shared/brand.config";

/** The bag lives in this browser only (localStorage). Prices are always re-read from the server at checkout. */
export type BagLine = { slug: string; sizeId: string | null; qty: number };

const KEY = "jc-bag";
const listeners = new Set<() => void>();

function read(): BagLine[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(l => l && typeof l.slug === "string" && pieceBySlug(l.slug) && Number.isInteger(l.qty) && l.qty > 0)
      .map(l => ({ slug: l.slug, sizeId: typeof l.sizeId === "string" ? l.sizeId : null, qty: Math.min(24, l.qty) }));
  } catch {
    return [];
  }
}

let lines: BagLine[] = typeof window === "undefined" ? [] : read();

function write(next: BagLine[]) {
  lines = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // private mode: the bag still works for this visit
  }
  listeners.forEach(l => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", e => {
    if (e.key === KEY) {
      lines = read();
      listeners.forEach(l => l());
    }
  });
}

export const bag = {
  add(slug: string, sizeId: string | null, qty: number, max = 24) {
    const i = lines.findIndex(l => l.slug === slug && l.sizeId === sizeId);
    if (i >= 0) {
      const next = lines.slice();
      next[i] = { ...next[i], qty: Math.min(max, next[i].qty + qty) };
      write(next);
    } else write([...lines, { slug, sizeId, qty: Math.min(max, qty) }]);
  },
  setQty(index: number, qty: number) {
    if (!lines[index]) return;
    const next = lines.slice();
    if (qty <= 0) next.splice(index, 1);
    else next[index] = { ...next[index], qty: Math.min(24, qty) };
    write(next);
  },
  remove(index: number) {
    write(lines.filter((_, i) => i !== index));
  },
  clear() {
    write([]);
  },
  /** How many of this piece (all sizes) are already in the bag. */
  inBag(slug: string) {
    return lines.filter(l => l.slug === slug).reduce((s, l) => s + l.qty, 0);
  },
};

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useBag() {
  return useSyncExternalStore(
    subscribe,
    () => lines,
    () => lines,
  );
}

export const bagCount = (ls: BagLine[]) => ls.reduce((s, l) => s + l.qty, 0);
