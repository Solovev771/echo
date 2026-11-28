import { asc, eq } from "drizzle-orm";
import { cache } from "react";
import { db } from "./db";
import { brands, flavors, stock, venues } from "./schema";
import { shortVenueName } from "./stock-level";

/** Order list always uses 100 g: less than 100 or empty (0). Exactly 100 г тоже в заказ. */
export const ORDER_LIST_MAX_GRAMS = 100;

export type OrderListItem = {
  brandId: string;
  brandName: string;
  brandOrder: number;
  flavorName: string;
  grams: number;
};

export type OrderListBrand = {
  brandName: string;
  items: { flavorName: string; grams: number }[];
};

const moscowDate = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Flavors on the shelf with grams ≤ 100, brand by brand in warehouse order. */
export const loadOrderList = cache(async function loadOrderList(
  venueId: string,
): Promise<{ venueName: string; brands: OrderListBrand[]; total: number }> {
  const [venue, brandRows, flavorRows, stockRows] = await Promise.all([
    db().query.venues.findFirst({ where: eq(venues.id, venueId) }),
    db().query.brands.findMany({ orderBy: [asc(brands.sortOrder), asc(brands.name)] }),
    db().query.flavors.findMany(),
    db().query.stock.findMany({ where: eq(stock.venueId, venueId) }),
  ]);

  const brandMeta = new Map(brandRows.map((b) => [b.id, b]));
  const gramsByFlavor = new Map(stockRows.map((s) => [s.flavorId, s.grams]));

  const items: OrderListItem[] = [];
  for (const flavor of flavorRows) {
    if (!gramsByFlavor.has(flavor.id)) continue;
    const grams = gramsByFlavor.get(flavor.id) ?? 0;
    if (grams > ORDER_LIST_MAX_GRAMS) continue;
    const brand = brandMeta.get(flavor.brandId);
    if (!brand) continue;
    items.push({
      brandId: brand.id,
      brandName: brand.name,
      brandOrder: brand.sortOrder,
      flavorName: flavor.name,
      grams,
    });
  }

  items.sort(
    (a, b) =>
      a.brandOrder - b.brandOrder ||
      a.brandName.localeCompare(b.brandName, "ru") ||
      a.grams - b.grams ||
      a.flavorName.localeCompare(b.flavorName, "ru"),
  );

  const grouped: OrderListBrand[] = [];
  for (const item of items) {
    const last = grouped[grouped.length - 1];
    if (!last || last.brandName !== item.brandName) {
      grouped.push({ brandName: item.brandName, items: [{ flavorName: item.flavorName, grams: item.grams }] });
    } else {
      last.items.push({ flavorName: item.flavorName, grams: item.grams });
    }
  }

  return {
    venueName: venue ? shortVenueName(venue.name) : "Точка",
    brands: grouped,
    total: items.length,
  };
});

/** Plain text for download / copy — brand blocks, easy to paste into a chat or sheet. */
export function formatOrderListText(input: {
  venueName: string;
  brands: OrderListBrand[];
  total: number;
  when?: Date;
}): string {
  const when = input.when ?? new Date();
  const lines: string[] = [
    "Список на заказ",
    input.venueName,
    `≤ ${ORDER_LIST_MAX_GRAMS} г · ${moscowDate.format(when)} (МСК)`,
    `Позиций: ${input.total}`,
    "",
  ];

  if (input.brands.length === 0) {
    lines.push("Всё выше 100 г — заказывать нечего.");
    lines.push("");
    return lines.join("\n");
  }

  for (const brand of input.brands) {
    lines.push(brand.brandName.toUpperCase());
    for (const item of brand.items) {
      lines.push(`${item.flavorName} — ${item.grams} г`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function orderListFileName(venueSlug: string, when = new Date()): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(when);
  return `zakaz-${venueSlug}-${day}.txt`;
}
