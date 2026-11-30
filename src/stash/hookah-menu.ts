/** Menu prices for sold bowls (₽). Matched against shift item names. */

export type HookahMenuItem = {
  label: string;
  priceRub: number;
  /** Lowercase aliases from closing-shift notes. */
  aliases: string[];
};

/**
 * More specific lines first (Классика 10% before Классика).
 * Prices from the venue menu / POS.
 */
export const HOOKAH_MENU: HookahMenuItem[] = [
  {
    label: "Классика 10%",
    priceRub: 2160,
    aliases: ["классика 10%", "классика10%", "классика 10 %", "classic 10%"],
  },
  {
    label: "Классика 15%",
    priceRub: 1920,
    aliases: ["классика 15%", "классика15%", "классика 15 %", "classic 15%"],
  },
  {
    label: "Классика 20%",
    priceRub: 1936,
    aliases: ["классика 20%", "классика20%", "классика 20 %", "classic 20%"],
  },
  {
    label: "Классика 30%",
    priceRub: 1680,
    aliases: ["классика 30%", "классика30%", "классика 30 %", "classic 30%"],
  },
  {
    label: "Классический",
    priceRub: 2400,
    aliases: ["классика", "классический", "classic"],
  },
  {
    label: "Электронная чаша",
    priceRub: 2400,
    aliases: [
      "электронная",
      "электронная чаша",
      "xyuka",
      "xyuka pro",
      "xyка",
      "xyка pro",
    ],
  },
  {
    label: "Грейпфрут",
    priceRub: 3100,
    aliases: ["грейпфрут", "грейпфрукт", "grapefruit"],
  },
  {
    label: "Cigar (Rare)",
    priceRub: 3000,
    aliases: ["cigar", "cigar (rare)", "cigar rare", "сигар", "сигара"],
  },
  {
    label: "Perfume mix",
    priceRub: 3000,
    aliases: ["perfume mix", "perfumemix", "парфюм микс", "парфюммикс"],
  },
  {
    label: "Deus Perfume",
    priceRub: 4000,
    aliases: ["deus", "deus perfume", "парфюм"],
  },
  {
    label: "Chef mix",
    priceRub: 2600,
    aliases: ["chef mix", "chefsmix", "chef's mix", "шеф микс", "шефмикс"],
  },
];

function normalizeItemKey(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s*%/g, "%")
    .replace(/%/g, "%")
    .replace(/\s+/g, " ")
    .replace(/(\d)\s+%/g, "$1%")
    .trim();
}

export function resolveHookahMenu(name: string): HookahMenuItem | null {
  const key = normalizeItemKey(name);
  // Exact alias wins.
  for (const item of HOOKAH_MENU) {
    if (item.aliases.some((a) => normalizeItemKey(a) === key)) return item;
  }
  // Longest alias contained in the name (so «Классика 10%» beats «Классика»).
  let best: { item: HookahMenuItem; len: number } | null = null;
  for (const item of HOOKAH_MENU) {
    for (const alias of item.aliases) {
      const a = normalizeItemKey(alias);
      if (!a) continue;
      if (key === a || key.includes(a)) {
        if (!best || a.length > best.len) best = { item, len: a.length };
      }
    }
  }
  return best?.item ?? null;
}

export function menuPriceRub(name: string): number | null {
  return resolveHookahMenu(name)?.priceRub ?? null;
}

/** Amount for qty of a named bowl at menu price; 0 if unknown. */
export function menuAmountRub(name: string, qty: number): number {
  const price = menuPriceRub(name);
  if (price == null || !Number.isFinite(qty) || qty <= 0) return 0;
  return Math.round(price * qty);
}
