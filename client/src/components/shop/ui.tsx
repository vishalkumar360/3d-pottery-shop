import { Link } from "wouter";
import { Minus, Plus } from "lucide-react";
import { brand, contact, mailLink, smsLink, telLink, waLink } from "@shared/brand.config";
import { Header } from "./Header";

export const field =
  "h-14 w-full rounded-2xl border border-line bg-white/70 px-4 text-lg text-iron outline-none transition-colors placeholder:text-stone/70 focus:border-iron";

export const primaryBtn =
  "flex h-14 w-full items-center justify-center rounded-full bg-cobalt px-6 text-lg font-medium text-paper transition-colors hover:bg-[#263f6c] disabled:opacity-60";

export const quietBtn =
  "flex h-14 items-center justify-center gap-2 rounded-full bg-iron/[.06] px-6 text-lg text-iron transition-colors hover:bg-iron/10 disabled:opacity-50";

/** Calm inner page: plain studio-wall colour, the wordmark, one column of content. */
export function PageShell({ children, hideBag, wide }: { children: React.ReactNode; hideBag?: boolean; wide?: boolean }) {
  return (
    <div className="min-h-[100dvh] bg-wall text-iron">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(120%_80%_at_85%_0%,rgba(255,227,196,.45),transparent_60%)]" aria-hidden />
      <div className="relative">
        <Header hideBag={hideBag} />
        <main className={`mx-auto px-4 pb-32 pt-6 md:px-8 md:pt-10 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{children}</main>
      </div>
    </div>
  );
}

export function BackLink({ href = "/", children = "Back to the shelves" }: { href?: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-14 items-center gap-2 text-lg text-stone transition-colors hover:text-iron">
      <span aria-hidden>←</span> {children}
    </Link>
  );
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  label = "Quantity",
}: {
  value: number;
  min: number;
  max: number;
  onChange(n: number): void;
  label?: string;
}) {
  return (
    <div className="flex h-14 items-center rounded-full border border-line bg-white/50">
      <button
        type="button"
        aria-label="Fewer"
        disabled={value <= min}
        className="flex h-14 w-14 items-center justify-center disabled:opacity-30"
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus className="h-5 w-5" />
      </button>
      <span aria-label={label} className="w-8 text-center text-xl tabular-nums">
        {value}
      </span>
      <button
        type="button"
        aria-label="More"
        disabled={value >= max}
        className="flex h-14 w-14 items-center justify-center disabled:opacity-30"
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        <Plus className="h-5 w-5" />
      </button>
    </div>
  );
}

/** Two or three big choices side by side. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string; sub?: string }[];
  onChange(v: T): void;
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(o => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={`flex min-h-16 flex-col items-start justify-center rounded-2xl px-4 py-3 text-left transition-colors ${
            o.id === value ? "bg-iron text-paper" : "bg-iron/[.06] text-iron hover:bg-iron/10"
          }`}
        >
          <span className="text-lg font-medium">{o.label}</span>
          {o.sub && <span className={`${o.id === value ? "text-paper/75" : "text-stone"}`}>{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

/** WhatsApp, text, call and email, each prefilled with the order or request code. */
export function ContactLinks({ code }: { code: string }) {
  const msg = `Hi ${brand.maker.split(" ")[0]}, it's about ${code}.`;
  const items = [
    { label: "WhatsApp", href: waLink(msg) },
    { label: "Text", href: smsLink(msg) },
    { label: "Call", href: telLink() },
    { label: "Email", href: mailLink(code, msg) },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(i => (
        <a
          key={i.label}
          href={i.href}
          target={i.href.startsWith("http") ? "_blank" : undefined}
          rel="noreferrer"
          className="flex h-14 items-center rounded-full bg-iron/[.06] px-6 text-lg text-iron transition-colors hover:bg-iron/10"
        >
          {i.label}
        </a>
      ))}
      <span className="sr-only">
        {contact.phone} · {contact.email}
      </span>
    </div>
  );
}

export function Section({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-[28px] bg-paper/80 p-5 shadow-[0_30px_60px_-40px_rgba(58,53,50,.45)] ring-1 ring-iron/[.06] md:p-8 ${className}`}>
      {title && <h2 className="display mb-5 text-[32px] leading-none md:text-[36px]">{title}</h2>}
      {children}
    </section>
  );
}
