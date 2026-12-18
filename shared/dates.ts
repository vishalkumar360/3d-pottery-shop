import { studio } from "./brand.config";

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "15:00" → "3 pm", "10:30" → "10:30 am" */
export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${suffix}` : `${h12} ${suffix}`;
}

export function isoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseIso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

/** "2026-11-25" → "Wed, 11/25" */
export function formatShortDate(iso: string) {
  const d = parseIso(iso);
  return `${DAY[d.getDay()]}, ${d.getMonth() + 1}/${d.getDate()}`;
}

/** "2026-11-25" → "Wed, 11/25/2026" */
export function formatLongDate(iso: string) {
  const d = parseIso(iso);
  return `${DAY[d.getDay()]}, ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}

export function formatStamp(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  const h = d.getHours();
  const m = d.getMinutes();
  const t = formatTime(`${h}:${String(m).padStart(2, "0")}`);
  return `${DAY[d.getDay()]}, ${d.getMonth() + 1}/${d.getDate()} · ${t}`;
}

export type PickupSlot = { date: string; label: string; window: string };

export function upcomingPickupSlots(from = new Date(), count = studio.pickupDaysShown): PickupSlot[] {
  const out: PickupSlot[] = [];
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + studio.pickupLeadDays, 12);
  for (let i = 0; i < 60 && out.length < count; i++) {
    const w = studio.pickupWindows.find(p => p.day === d.getDay());
    if (w) {
      const iso = isoDate(d);
      out.push({ date: iso, label: formatShortDate(iso), window: `${formatTime(w.start)}–${formatTime(w.end)}` });
    }
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}
