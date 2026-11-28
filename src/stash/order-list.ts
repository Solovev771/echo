import { eq } from "drizzle-orm";
import { cache } from "react";
import { db, raw } from "./db";
import { venues } from "./schema";
import { shortVenueName } from "./stock-level";

/** Order list always uses 100 g: less than 100 or empty (0). Exactly 100 г тоже в заказ. */
export const ORDER_LIST_MAX_GRAMS = 100;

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

/** Flavors on the shelf with grams ≤ 100, brand by brand — one SQL query. */
export const loadOrderList = cache(async function loadOrderList(
  venueId: string,
): Promise<{ venueName: string; brands: OrderListBrand[]; total: number }> {
  const [venue, result] = await Promise.all([
    db().query.venues.findFirst({ where: eq(venues.id, venueId) }),
    raw().execute({
      sql: `
        SELECT b.name AS brand_name, f.name AS flavor_name, s.grams AS grams
        FROM stock s
        JOIN flavors f ON f.id = s.flavor_id
        JOIN brands b ON b.id = f.brand_id
        WHERE s.venue_id = ?
          AND s.grams <= ?
        ORDER BY b.sort_order, b.name, s.grams, f.name
      `,
      args: [venueId, ORDER_LIST_MAX_GRAMS],
    }),
  ]);

  const grouped: OrderListBrand[] = [];
  for (const row of result.rows) {
    const brandName = String(row.brand_name ?? "");
    const item = { flavorName: String(row.flavor_name ?? ""), grams: Number(row.grams ?? 0) };
    const last = grouped[grouped.length - 1];
    if (!last || last.brandName !== brandName) {
      grouped.push({ brandName, items: [item] });
    } else {
      last.items.push(item);
    }
  }

  return {
    venueName: venue ? shortVenueName(venue.name) : "Точка",
    brands: grouped,
    total: result.rows.length,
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
