import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { commission, formatUSD, glazeById, type GlazeId } from "@shared/brand.config";
import { addDays, formatShortDate, isoDate } from "@shared/dates";
import { trpc } from "@/lib/trpc";

type Props = {
  form: string;
  glaze: string;
  onForm(id: string): void;
  onGlaze(id: string): void;
  mobile: boolean;
  /** Hide the form / glaze chips when the wall itself is the picker (phone peek). */
  compact?: boolean;
};

const field = "h-14 w-full rounded-2xl border border-line bg-white/70 px-4 text-lg outline-none transition-colors focus:border-iron";

/** Form, glaze, quantity and date for a commissioned set. Saves a request and opens its status page. */
export function CommissionForm({ form, glaze, onForm, onGlaze, mobile, compact }: Props) {
  const [, navigate] = useLocation();
  const earliestQ = trpc.shop.earliestNeededBy.useQuery(undefined, { staleTime: 3_600_000 });
  const earliest = earliestQ.data ?? isoDate(addDays(new Date(), commission.leadWeeks * 7));
  const [qty, setQty] = useState(12);
  const [date, setDate] = useState<string>("");
  const [useFor, setUseFor] = useState<string>(commission.uses[0]);
  const [notes, setNotes] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const f = commission.forms.find(x => x.id === form) ?? commission.forms[0];
  const neededBy = date && date >= earliest ? date : "";
  const estimate = f.fromCents * qty;

  const send = trpc.shop.requestCommission.useMutation({
    onSuccess: r => navigate(`/r/${r.token}`),
    onError: e => toast.error(e.message),
  });

  const suggestions = useMemo(() => {
    const base = new Date(`${earliest}T12:00:00`);
    return [0, 14, 28].map(d => isoDate(addDays(base, d)));
  }, [earliest]);

  const clampQty = (n: number) => Math.min(commission.maxQty, Math.max(commission.minQty, Math.round(n) || commission.minQty));

  return (
    <form
      className="space-y-7"
      onSubmit={e => {
        e.preventDefault();
        if (!neededBy) {
          toast.error(`Pick a date from ${formatShortDate(earliest)} on.`);
          return;
        }
        send.mutate({
          form: f.id,
          glaze,
          quantity: clampQty(qty),
          neededBy,
          useFor,
          notes: notes || undefined,
          name,
          email,
          phone: phone || undefined,
        });
      }}
    >
      {!compact && (
        <>
          <Group label="Form">
            <div className="flex flex-wrap gap-2">
              {commission.forms.map(x => (
                <Chip key={x.id} on={x.id === f.id} onClick={() => onForm(x.id)}>
                  {x.name}
                </Chip>
              ))}
            </div>
          </Group>
          <Group label="Glaze">
            <div className="flex flex-wrap gap-2">
              {commission.glazes.map(g => {
                const gl = glazeById(g.id as GlazeId);
                return (
                  <Chip key={g.id} on={g.id === glaze} onClick={() => onGlaze(g.id)}>
                    <span className="h-7 w-7 rounded-full shadow-[inset_0_-2px_4px_rgba(0,0,0,.2)]" style={{ background: gl.swatch }} />
                    {gl.name}
                  </Chip>
                );
              })}
            </div>
          </Group>
        </>
      )}

      <Group label="How many">
        <div className="flex items-center gap-3">
          <div className="flex h-14 items-center rounded-full border border-line bg-white/50">
            <button type="button" aria-label="Fewer" className="flex h-14 w-14 items-center justify-center" onClick={() => setQty(q => clampQty(q - 1))}>
              <Minus className="h-5 w-5" />
            </button>
            <input
              aria-label="Quantity"
              inputMode="numeric"
              className="w-14 bg-transparent text-center text-xl tabular-nums outline-none"
              value={qty}
              onChange={e => setQty(Number(e.target.value.replace(/\D/g, "")) || 0)}
              onBlur={() => setQty(q => clampQty(q))}
            />
            <button type="button" aria-label="More" className="flex h-14 w-14 items-center justify-center" onClick={() => setQty(q => clampQty(q + 1))}>
              <Plus className="h-5 w-5" />
            </button>
          </div>
          <span className="text-stone">
            {commission.minQty}–{commission.maxQty} pieces
          </span>
        </div>
      </Group>

      <Group label="Needed by">
        <div className="flex flex-wrap gap-2">
          {suggestions.map(d => (
            <Chip key={d} on={neededBy === d} onClick={() => setDate(d)}>
              {formatShortDate(d)}
            </Chip>
          ))}
          <input
            type="date"
            aria-label="Another date"
            min={earliest}
            value={suggestions.includes(date) ? "" : date}
            onChange={e => setDate(e.target.value)}
            className={`${field} w-auto min-w-[11rem] flex-1 ${date && !suggestions.includes(date) ? "border-iron" : ""}`}
          />
        </div>
      </Group>

      <Group label="For">
        <div className="flex flex-wrap gap-2">
          {commission.uses.map(u => (
            <Chip key={u} on={u === useFor} onClick={() => setUseFor(u)}>
              {u}
            </Chip>
          ))}
        </div>
      </Group>

      <div className="space-y-2">
        <textarea
          className="min-h-28 w-full rounded-2xl border border-line bg-white/70 px-4 py-3 text-lg outline-none focus:border-iron"
          placeholder="Anything Ana should know — sizes, a logo stamp, the table it is for"
          value={notes}
          maxLength={1200}
          onChange={e => setNotes(e.target.value)}
        />
        <input className={field} placeholder="Your name" autoComplete="name" required value={name} onChange={e => setName(e.target.value)} />
        <div className={mobile ? "space-y-2" : "grid grid-cols-2 gap-2"}>
          <input className={field} placeholder="Email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
          <input className={field} placeholder="Phone (optional)" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} />
        </div>
      </div>

      <div className="border-t border-line pt-6">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-lg text-stone">
            {qty} × {f.name.toLowerCase()}, {glazeById(glaze as GlazeId).name}
          </span>
          <span className="display text-[44px] leading-none tabular-nums">from {formatUSD(estimate)}</span>
        </div>
        <p className="mt-2 text-stone">{commission.replyLine}</p>
        <button
          type="submit"
          disabled={send.isPending}
          className="mt-5 flex h-14 w-full items-center justify-center rounded-full bg-cobalt text-lg font-medium text-paper transition-colors hover:bg-[#263f6c] disabled:opacity-60"
        >
          {send.isPending ? "Sending…" : "Request a quote"}
        </button>
      </div>
    </form>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-lg font-medium text-iron">{label}</legend>
      {children}
    </fieldset>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick(): void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex h-14 items-center gap-2 rounded-full px-5 transition-colors md:text-lg ${
        on ? "bg-iron text-paper" : "bg-iron/[.06] text-iron hover:bg-iron/10"
      }`}
    >
      {children}
    </button>
  );
}
