/**
 * Juniper Clay — every brand-, business- and scene-specific value lives in this one file.
 * Components, the server and the 3D scene read from here. Theme colours become CSS variables.
 * See CUSTOMIZE.md for what to change.
 */

export type GlazeId = "celadon" | "iron" | "cobalt" | "ash" | "shino" | "clay" | "white";
export type SectionId = "new" | "mugs" | "bowls" | "vases" | "commission";
export type PieceKind = "one-of-one" | "small-batch";

export type Glaze = {
  id: GlazeId;
  name: string;
  /** Flat colour used for the swatch dot in the panel. */
  swatch: string;
  /** How much the glaze shines in the 3D scene (0 = matte, 1 = glassy). */
  gloss: number;
  note: string;
};

export type SizeOption = { id: string; label: string; detail: string; priceCents: number };

export type Piece = {
  slug: string;
  /** Pieces sharing a `form` are the same shape in different glazes; the panel shows them as glaze swatches. */
  form: string;
  name: string;
  glaze: GlazeId;
  kind: PieceKind;
  section: SectionId;
  /** Base price; when `sizes` exist the size price wins. */
  priceCents: number;
  sizes?: SizeOption[];
  /** Stock used only for the first seed. Live stock is edited in /admin. */
  seedStock: number;
  /** Real height in inches — the scene scales the photo with it. */
  heightIn: number;
  line: string;
  details: string[];
  /** Scene photos: front, turned 90°, gloss mask and a small thumbnail. Built by scripts/make-maps.py. */
  photo: { front: string; side: string; gloss: string; thumb: string };
};

const photo = (slug: string) => ({
  front: `/scene/pieces/${slug}.front.webp`,
  side: `/scene/pieces/${slug}.side.webp`,
  gloss: `/scene/pieces/${slug}.gloss.webp`,
  thumb: `/scene/pieces/${slug}.thumb.webp`,
});

export const brand = {
  name: "Juniper Clay",
  maker: "Ana Ruiz",
  role: "Ceramicist",
  city: "Santa Fe, NM",
  tagline: "Small-batch stoneware from a Santa Fe studio",
  /** Painted on the studio wall above the new-work shelf. */
  headline: "Made by hand, a few at a time.",
  /** Phone version of the headline, one string per line. */
  headlineLines: ["Made by hand,", "a few at a time."],
  logo: "/brand/logo.svg",
  mark: "/brand/mark.svg",
  orderPrefix: "JC",
};

export const contact = {
  phone: "(555) 010-0142",
  phoneE164: "+15550100142",
  /** Digits only, used for https://wa.me/<number> */
  whatsapp: "15550100142",
  email: "studio@juniperclay.example.com",
  social: [{ label: "Instagram", href: "https://instagram.com/juniperclay.example" }],
};

export const studio = {
  address: "1130 Agua Fria St, Studio 4",
  cityLine: "Santa Fe, NM 87501",
  /** Weekly pickup windows. day: 0 = Sun … 6 = Sat. Times are 24h "HH:MM". */
  pickupWindows: [
    { day: 4, start: "15:00", end: "18:00" },
    { day: 6, start: "10:00", end: "14:00" },
  ],
  /** Pickup days offered at checkout (how many upcoming windows to list). */
  pickupDaysShown: 6,
  /** Orders need this many days before the first pickup window. */
  pickupLeadDays: 2,
  hoursLine: "Studio pickup Thu 3–6 pm · Sat 10 am–2 pm",
};

export const shipping = {
  flatCents: 1400,
  freeOverCents: 15000,
  serviceLine: "USPS Priority, double-boxed. Ships in 3–5 business days.",
  states: ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"],
};

export const payment = {
  /** Shown at checkout and on the status page. No card processing happens on the site. */
  methods: [
    { id: "venmo", label: "Venmo", handle: "@juniperclay-studio", line: "Ana sends a Venmo request once your pieces are packed." },
    { id: "zelle", label: "Zelle", handle: "pay@juniperclay.example.com", line: "Send to the Zelle address after Ana confirms." },
    { id: "pickup", label: "Pay at pickup", handle: "Card or cash in the studio", line: "Pay when you collect. Pickup orders only." },
  ],
  commissionTerms: "50% deposit by invoice once you accept the quote, the rest when the pieces are ready.",
};

export const glazes: Glaze[] = [
  { id: "celadon", name: "Celadon", swatch: "#9DB8A6", gloss: 0.95, note: "Glassy jade that pools darker in the grooves." },
  { id: "iron", name: "Iron Speckle", swatch: "#8B6B52", gloss: 0.55, note: "Oatmeal satin with iron spots, brown at the rim." },
  { id: "cobalt", name: "Cobalt", swatch: "#2E4A7D", gloss: 0.9, note: "Deep blue that breaks pale on the edges." },
  { id: "ash", name: "Wood Ash", swatch: "#A7AD8F", gloss: 0.75, note: "Runs and drips, every one different." },
  { id: "shino", name: "Shino", swatch: "#D9B48F", gloss: 0.35, note: "Creamy with orange blush and smoky patches." },
  { id: "clay", name: "Burnished Clay", swatch: "#C9A88A", gloss: 0.2, note: "Polished terra sigillata, no glaze." },
  { id: "white", name: "Satin White", swatch: "#ECE8E0", gloss: 0.45, note: "Soft white over speckled stoneware." },
];

const mugSizes: SizeOption[] = [
  { id: "10oz", label: "10 oz", detail: "3.75 in tall", priceCents: 4200 },
  { id: "14oz", label: "14 oz", detail: "4.5 in tall", priceCents: 4800 },
];
const bowlSizes: SizeOption[] = [
  { id: "6in", label: "6 in", detail: "Cereal, soup", priceCents: 4800 },
  { id: "7in", label: "7 in", detail: "Big breakfasts", priceCents: 5400 },
];

export const pieces: Piece[] = [
  // ── New work · kiln shelf ─────────────────────────────────────────────
  {
    slug: "moon-jar-ash", form: "moon-jar", name: "Moon Jar", glaze: "ash", kind: "one-of-one", section: "new",
    priceCents: 42000, seedStock: 1, heightIn: 11,
    line: "From the October wood firing. Ash ran down the shoulder on its own.",
    details: ["11 in tall, 12 in wide", "Wood-fired stoneware", "Holds water; dried stems look best"],
    photo: photo("moon-jar-ash"),
  },
  {
    slug: "brush-bottle-cobalt", form: "brush-bottle", name: "Brushwork Bottle", glaze: "white", kind: "one-of-one", section: "new",
    priceCents: 28000, seedStock: 1, heightIn: 10,
    line: "One stroke of cobalt over satin white, done in a single breath.",
    details: ["10 in tall", "Stoneware, satin white with cobalt brushwork", "Watertight"],
    photo: photo("brush-bottle-cobalt"),
  },
  {
    slug: "lidded-jar-celadon", form: "lidded-jar", name: "Fluted Lidded Jar", glaze: "celadon", kind: "one-of-one", section: "new",
    priceCents: 26000, seedStock: 1, heightIn: 7,
    line: "Carved by hand while leather-hard; the glaze pools in every flute.",
    details: ["7 in tall with lid", "Porcelain, celadon", "Food safe"],
    photo: photo("lidded-jar-celadon"),
  },
  // ── Mugs ──────────────────────────────────────────────────────────────
  {
    slug: "everyday-mug-celadon", form: "everyday-mug", name: "Everyday Mug", glaze: "celadon", kind: "small-batch", section: "mugs",
    priceCents: 4200, sizes: mugSizes, seedStock: 7, heightIn: 4.1,
    line: "The mug Ana drinks from. Wide handle, thin rim, heavy enough to stay put.",
    details: ["Dishwasher and microwave safe", "Stoneware, celadon", "Made in batches of 24"],
    photo: photo("everyday-mug-celadon"),
  },
  {
    slug: "everyday-mug-iron", form: "everyday-mug", name: "Everyday Mug", glaze: "iron", kind: "small-batch", section: "mugs",
    priceCents: 4200, sizes: mugSizes, seedStock: 4, heightIn: 4.1,
    line: "The mug Ana drinks from. Wide handle, thin rim, heavy enough to stay put.",
    details: ["Dishwasher and microwave safe", "Stoneware, iron speckle", "Made in batches of 24"],
    photo: photo("everyday-mug-iron"),
  },
  {
    slug: "everyday-mug-cobalt", form: "everyday-mug", name: "Everyday Mug", glaze: "cobalt", kind: "small-batch", section: "mugs",
    priceCents: 4200, sizes: mugSizes, seedStock: 0, heightIn: 4.1,
    line: "The mug Ana drinks from. Wide handle, thin rim, heavy enough to stay put.",
    details: ["Dishwasher and microwave safe", "Stoneware, cobalt", "Next batch in the December firing"],
    photo: photo("everyday-mug-cobalt"),
  },
  {
    slug: "pinch-cup-shino", form: "pinch-cup", name: "Pinch Cup", glaze: "shino", kind: "small-batch", section: "mugs",
    priceCents: 3400, seedStock: 6, heightIn: 3,
    line: "Pinched from one ball of clay. Your thumb finds the dimple.",
    details: ["3 in tall, about 6 oz", "Stoneware, shino", "Hand wash"],
    photo: photo("pinch-cup-shino"),
  },
  {
    slug: "pinch-cup-celadon", form: "pinch-cup", name: "Pinch Cup", glaze: "celadon", kind: "small-batch", section: "mugs",
    priceCents: 3400, seedStock: 3, heightIn: 3,
    line: "Pinched from one ball of clay. Your thumb finds the dimple.",
    details: ["3 in tall, about 6 oz", "Porcelain, celadon", "Hand wash"],
    photo: photo("pinch-cup-celadon"),
  },
  {
    slug: "faceted-tumbler-ash", form: "faceted-tumbler", name: "Faceted Tumbler", glaze: "ash", kind: "small-batch", section: "mugs",
    priceCents: 3800, seedStock: 5, heightIn: 4.6,
    line: "Cut with a wire while wet, so no two facets match.",
    details: ["4.6 in tall, about 10 oz", "Stoneware, wood ash", "Dishwasher safe"],
    photo: photo("faceted-tumbler-ash"),
  },
  // ── Bowls ─────────────────────────────────────────────────────────────
  {
    slug: "breakfast-bowl-celadon", form: "breakfast-bowl", name: "Breakfast Bowl", glaze: "celadon", kind: "small-batch", section: "bowls",
    priceCents: 4800, sizes: bowlSizes, seedStock: 6, heightIn: 3,
    line: "Deep enough for soup, wide enough for a pile of fruit.",
    details: ["Dishwasher and microwave safe", "Stoneware, celadon", "Trimmed foot"],
    photo: photo("breakfast-bowl-celadon"),
  },
  {
    slug: "breakfast-bowl-iron", form: "breakfast-bowl", name: "Breakfast Bowl", glaze: "iron", kind: "small-batch", section: "bowls",
    priceCents: 4800, sizes: bowlSizes, seedStock: 2, heightIn: 3,
    line: "Deep enough for soup, wide enough for a pile of fruit.",
    details: ["Dishwasher and microwave safe", "Stoneware, iron speckle", "Trimmed foot"],
    photo: photo("breakfast-bowl-iron"),
  },
  {
    slug: "noodle-bowl-cobalt", form: "noodle-bowl", name: "Noodle Bowl", glaze: "cobalt", kind: "small-batch", section: "bowls",
    priceCents: 6400, seedStock: 4, heightIn: 4,
    line: "Cobalt inside and over the rim, bare speckled clay below the line.",
    details: ["7 in wide, 4 in tall", "Stoneware, cobalt", "Dishwasher safe"],
    photo: photo("noodle-bowl-cobalt"),
  },
  {
    slug: "serving-bowl-ash", form: "serving-bowl", name: "Wide Serving Bowl", glaze: "ash", kind: "one-of-one", section: "bowls",
    priceCents: 18000, seedStock: 0, heightIn: 4,
    line: "Ash pooled into a green lake in the middle. Sold the day it came out.",
    details: ["12 in wide", "Wood-fired stoneware", "Hand wash"],
    photo: photo("serving-bowl-ash"),
  },
  {
    slug: "pedestal-bowl-clay", form: "pedestal-bowl", name: "Pedestal Fruit Bowl", glaze: "clay", kind: "one-of-one", section: "bowls",
    priceCents: 14000, seedStock: 1, heightIn: 5,
    line: "Burnished with a river stone until the clay took a soft shine.",
    details: ["10 in wide, 5 in tall", "Terra sigillata, unglazed outside", "For fruit and bread"],
    photo: photo("pedestal-bowl-clay"),
  },
  // ── Vases ─────────────────────────────────────────────────────────────
  {
    slug: "bud-vase-celadon", form: "bud-vase", name: "Bud Vase", glaze: "celadon", kind: "small-batch", section: "vases",
    priceCents: 3600, seedStock: 8, heightIn: 5,
    line: "One stem, one bloom. Sized for a kitchen sill.",
    details: ["5 in tall", "Porcelain, celadon", "Watertight"],
    photo: photo("bud-vase-celadon"),
  },
  {
    slug: "bud-vase-iron", form: "bud-vase", name: "Bud Vase", glaze: "iron", kind: "small-batch", section: "vases",
    priceCents: 3600, seedStock: 0, heightIn: 5,
    line: "One stem, one bloom. Sized for a kitchen sill.",
    details: ["5 in tall", "Stoneware, iron speckle", "Back in the December firing"],
    photo: photo("bud-vase-iron"),
  },
  {
    slug: "bottle-vase-cobalt", form: "bottle-vase", name: "Shoulder Bottle", glaze: "cobalt", kind: "small-batch", section: "vases",
    priceCents: 8800, seedStock: 3, heightIn: 9,
    line: "Square shoulder, narrow neck. The cobalt runs pale where it thins.",
    details: ["9 in tall", "Stoneware, cobalt", "Watertight"],
    photo: photo("bottle-vase-cobalt"),
  },
  {
    slug: "pillar-vase-shino", form: "pillar-vase", name: "Pillar Vase", glaze: "shino", kind: "one-of-one", section: "vases",
    priceCents: 16000, seedStock: 1, heightIn: 12,
    line: "Tall enough for branches. Smoke from the kiln left the grey cloud.",
    details: ["12 in tall", "Stoneware, carbon-trap shino", "Watertight"],
    photo: photo("pillar-vase-shino"),
  },
];

/** Commission wall — what the customer can ask Ana to make. */
export const commission = {
  minQty: 4,
  maxQty: 60,
  /** Earliest "needed by" date, in weeks from today. */
  leadWeeks: 6,
  forms: [
    { id: "mug", name: "Mug", fromCents: 4600, image: "/scene/commission/form-mug.webp", heightIn: 4.1 },
    { id: "tumbler", name: "Tumbler", fromCents: 3800, image: "/scene/commission/form-tumbler.webp", heightIn: 4.6 },
    { id: "bowl", name: "Bowl", fromCents: 5200, image: "/scene/commission/form-bowl.webp", heightIn: 3 },
    { id: "plate", name: "Dinner plate", fromCents: 5800, image: "/scene/commission/form-plate.webp", heightIn: 7 },
    { id: "vase", name: "Vase", fromCents: 8800, image: "/scene/commission/form-vase.webp", heightIn: 8 },
  ],
  /** Glaze test tiles hanging on the commission wall. */
  glazes: [
    { id: "celadon", image: "/scene/commission/tile-celadon.webp", gloss: "/scene/commission/tile-celadon.gloss.webp" },
    { id: "iron", image: "/scene/commission/tile-iron.webp", gloss: "/scene/commission/tile-iron.gloss.webp" },
    { id: "cobalt", image: "/scene/commission/tile-cobalt.webp", gloss: "/scene/commission/tile-cobalt.gloss.webp" },
    { id: "ash", image: "/scene/commission/tile-ash.webp", gloss: "/scene/commission/tile-ash.gloss.webp" },
    { id: "shino", image: "/scene/commission/tile-shino.webp", gloss: "/scene/commission/tile-shino.gloss.webp" },
  ] as { id: GlazeId; image: string; gloss: string }[],
  /** Height of a glaze test tile in inches (for the scene). */
  tileHeightIn: 3.6,
  uses: ["Restaurant or café", "Wedding or gift set", "For my own table"],
  /** Shown under the estimate. */
  replyLine: "Ana replies with an exact quote within 3 days.",
};

/**
 * Walls of the studio, in the order of the bottom pill nav.
 * `rows` lists what stands on each shelf, bottom row first (kiln: tiers, shelves: shelves,
 * plinths: back row then front row, commission: boards of bisque forms). Phones get their own,
 * narrower arrangement. Every slug must exist in `pieces`; commission rows use form ids.
 */
export const scene = {
  sections: [
    {
      id: "new" as SectionId, label: "New work", short: "New", fixture: "kiln" as const,
      rows: {
        desktop: [["lidded-jar-celadon", "moon-jar-ash", "brush-bottle-cobalt"]],
        mobile: [["moon-jar-ash"], ["lidded-jar-celadon", "brush-bottle-cobalt"]],
      },
    },
    {
      id: "mugs" as SectionId, label: "Mugs", short: "Mugs", fixture: "shelves" as const,
      rows: {
        desktop: [
          ["pinch-cup-shino", "pinch-cup-celadon", "faceted-tumbler-ash"],
          ["everyday-mug-celadon", "everyday-mug-iron", "everyday-mug-cobalt"],
        ],
        mobile: [
          ["pinch-cup-shino", "pinch-cup-celadon"],
          ["everyday-mug-cobalt", "faceted-tumbler-ash"],
          ["everyday-mug-celadon", "everyday-mug-iron"],
        ],
      },
    },
    {
      id: "bowls" as SectionId, label: "Bowls", short: "Bowls", fixture: "shelves" as const,
      rows: {
        desktop: [
          ["serving-bowl-ash", "pedestal-bowl-clay"],
          ["breakfast-bowl-celadon", "breakfast-bowl-iron", "noodle-bowl-cobalt"],
        ],
        mobile: [
          ["serving-bowl-ash"],
          ["noodle-bowl-cobalt", "pedestal-bowl-clay"],
          ["breakfast-bowl-celadon", "breakfast-bowl-iron"],
        ],
      },
    },
    {
      id: "vases" as SectionId, label: "Vases", short: "Vases", fixture: "plinths" as const,
      rows: {
        desktop: [["bottle-vase-cobalt", "bud-vase-celadon", "pillar-vase-shino", "bud-vase-iron"]],
        mobile: [["bottle-vase-cobalt", "pillar-vase-shino"], ["bud-vase-celadon", "bud-vase-iron"]],
      },
    },
    {
      id: "commission" as SectionId, label: "Commission", short: "Custom", fixture: "commission" as const,
      rows: {
        desktop: [["mug", "tumbler", "bowl", "plate", "vase"]],
        mobile: [["bowl", "plate"], ["mug", "tumbler", "vase"]],
      },
    },
  ],
  /** Poster frames shown before the 3D layer is ready. */
  poster: { desktop: "/scene/poster-desktop.webp", mobile: "/scene/poster-mobile.webp" },
  /** Size and visible box of every scene picture, written by scripts/make-maps.py. */
  manifest: "/scene/manifest.json",
  /** Effect switches (also see CUSTOMIZE.md). */
  effect: {
    /** false = always show the still shelves (no 3D). */
    enabled: true,
    /** 0–1: how strongly the glaze highlight moves with the camera. */
    glazeHighlight: 0.85,
    /** How far the camera drifts with the pointer, in metres. 0 turns it off. */
    pointerDrift: 0.12,
    /** Seconds per turn when a piece is brought forward. 0 = no turning. */
    turnSeconds: 1.8,
    /** Seconds for the camera to move to the next wall. */
    moveSeconds: 0.95,
    shadows: true,
  },
  colors: {
    wall: "#E4E0DA",
    floor: "#CFCAC3",
    concrete: "#C9C3BB",
    kilnShelf: "#D3C2AE",
    wood: "#B58C66",
    light: "#FFE3C4",
    fill: "#DCE3EA",
  },
};

export const theme = {
  colors: {
    clay: "#C9A88A",
    ash: "#E9E6E1",
    celadon: "#9DB8A6",
    iron: "#3A3532",
    cobalt: "#2E4A7D",
    paper: "#F4F2EE",
    line: "#D6D1CA",
    muted: "#6E6660",
    /** "Added to bag" and "available" states. */
    ok: "#3F6B53",
  },
  fonts: {
    display: "Instrument Serif",
    ui: "Inter",
    googleHref:
      "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap",
  },
};

export const seo = {
  title: "Juniper Clay — Handmade stoneware by Ana Ruiz, Santa Fe",
  description:
    "Small-batch mugs, bowls and vases and one-of-one pieces from Ana Ruiz's ceramic studio in Santa Fe, NM. Shop the studio shelves or commission a set.",
};

export const faqs = [
  { q: "Are the pieces food safe?", a: "Every glaze Ana uses for tableware is food safe. Mugs and bowls go in the dishwasher; pinch cups and wood-fired pieces are hand wash." },
  { q: "What if something arrives broken?", a: "Send a photo within 7 days and Ana will remake it or refund it." },
  { q: "How do restock notes work?", a: "Join the list on a sold-out piece. When the next firing comes out, Ana writes to the list in sign-up order." },
];

// ── Helpers ──────────────────────────────────────────────────────────────
export const glazeById = (id: GlazeId) => glazes.find(g => g.id === id) ?? glazes[0];
export const pieceBySlug = (slug: string) => pieces.find(p => p.slug === slug);
/** Price of one piece for a size. `override` is the base price set in /admin (null = config price). */
export const priceFor = (p: Piece, sizeId: string | null | undefined, override: number | null) => {
  if (p.sizes?.length) {
    const size = p.sizes.find(x => x.id === sizeId) ?? p.sizes[0];
    const delta = override != null ? override - p.sizes[0].priceCents : 0;
    return { cents: size.priceCents + delta, size };
  }
  return { cents: override ?? p.priceCents, size: null as SizeOption | null };
};
export const piecesIn = (section: SectionId) => pieces.filter(p => p.section === section);
export const sectionById = (id: SectionId) => scene.sections.find(s => s.id === id)!;
/** Shelf order used by the arrows: every piece, wall by wall. */
export const shelfOrder = pieces.map(p => p.slug);
export const siblingsOf = (slug: string) => {
  const p = pieceBySlug(slug);
  return p ? pieces.filter(x => x.form === p.form) : [];
};
export const formatUSD = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
export const formatUSDExact = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
export const waLink = (text: string) => `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(text)}`;
export const smsLink = (text: string) => `sms:${contact.phoneE164}?&body=${encodeURIComponent(text)}`;
export const telLink = () => `tel:${contact.phoneE164}`;
export const mailLink = (subject: string, body = "") =>
  `mailto:${contact.email}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;
