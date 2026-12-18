import { Link } from "wouter";
import { brand } from "@shared/brand.config";
import { bagCount, useBag } from "@/lib/bag";
import { useEffect, useRef, useState } from "react";

/** Wordmark left, bag right. `floating` sits over the studio scene. */
export function Header({ floating = false, hideBag = false }: { floating?: boolean; hideBag?: boolean }) {
  const lines = useBag();
  const count = bagCount(lines);
  const [bump, setBump] = useState(false);
  const prev = useRef(count);
  useEffect(() => {
    if (count > prev.current) {
      setBump(true);
      const t = window.setTimeout(() => setBump(false), 420);
      prev.current = count;
      return () => window.clearTimeout(t);
    }
    prev.current = count;
  }, [count]);

  return (
    <header
      className={
        floating
          ? "pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 pt-3 md:px-8 md:pt-6"
          : "relative z-30 flex items-center justify-between px-4 pt-3 md:px-8 md:pt-6"
      }
    >
      <Link href="/" className="pointer-events-auto flex min-h-14 items-center" aria-label={`${brand.name} home`}>
        <img src={brand.logo} alt={brand.name} className="h-8 w-auto md:h-10" draggable={false} />
      </Link>
      {!hideBag && (
        <Link
          href="/bag"
          className={`glass pointer-events-auto flex h-14 items-center gap-3 rounded-full pl-5 pr-2 text-[17px] font-medium text-iron transition-transform md:text-lg ${
            bump ? "scale-[1.06]" : ""
          }`}
          aria-label={`Bag, ${count} ${count === 1 ? "piece" : "pieces"}`}
        >
          Bag
          <span
            className={`flex h-10 min-w-10 items-center justify-center rounded-full px-2 tabular-nums transition-colors ${
              count ? "bg-iron text-paper" : "bg-iron/10 text-iron/60"
            }`}
          >
            {count}
          </span>
        </Link>
      )}
    </header>
  );
}
