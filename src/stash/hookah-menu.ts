/** Menu prices for sold bowls (₽). Matched against shift item names. */

export type HookahMenuItem = {
  label: string;
  priceRub: number;
  /** Lowercase aliases from closing-shift notes. */
  aliases: string[];
};

export const HOOKAH_MENU: HookahMenuItem[] = [
  {
    label: "Классический",
    priceRub: 2400,
    aliases: ["классика", "классический", "классика 10%", "классика10%", "classic"],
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
    label: "Deus Perfume",
    priceRub: 4000,
    aliases: ["deus", "deus perfume", "perfume", "парфюм"],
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
    .replace(/\s+/g, " ");
}

export function resolveHookahMenu(name: string): HookahMenuItem | null {
  const key = normalizeItemKey(name);
  for (const item of HOOKAH_MENU) {
    if (item.aliases.some((a) => a === key || key.includes(a) || a.includes(key))) {
      return item;
    }
  }
  return null;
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
