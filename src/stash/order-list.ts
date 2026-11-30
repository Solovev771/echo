import { cache } from "react";
import { raw } from "./db";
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

/** Cheap counts for the low page / brand card — no row payload. */
export const loadOrderListStats = cache(async function loadOrderListStats(
  venueId: string,
  brandId?: string,
) {
  const result = await raw().execute({
    sql: brandId
      ? `
      SELECT COUNT(*) AS total,
        COUNT(DISTINCT f.brand_id) AS brand_count
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      WHERE s.venue_id = ?
        AND f.brand_id = ?
        AND s.grams <= ?
    `
      : `
      SELECT COUNT(*) AS total,
        COUNT(DISTINCT f.brand_id) AS brand_count
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      WHERE s.venue_id = ?
        AND s.grams <= ?
    `,
    args: brandId
      ? [venueId, brandId, ORDER_LIST_MAX_GRAMS]
      : [venueId, ORDER_LIST_MAX_GRAMS],
  });
  const row = result.rows[0];
  return {
    total: Number(row?.total ?? 0),
    brandCount: Number(row?.brand_count ?? 0),
  };
});

/** Full text list — used by download/copy API, not by the page HTML. */
export const loadOrderList = cache(async function loadOrderList(
  venueId: string,
  venueName?: string,
  brandId?: string,
): Promise<{ venueName: string; brands: OrderListBrand[]; total: number }> {
  const result = await raw().execute({
    sql: brandId
      ? `
      SELECT b.name AS brand_name, f.name AS flavor_name, s.grams AS grams
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      JOIN brands b ON b.id = f.brand_id
      WHERE s.venue_id = ?
        AND f.brand_id = ?
        AND s.grams <= ?
      ORDER BY b.sort_order, b.name, s.grams, f.name
    `
      : `
      SELECT b.name AS brand_name, f.name AS flavor_name, s.grams AS grams
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      JOIN brands b ON b.id = f.brand_id
      WHERE s.venue_id = ?
        AND s.grams <= ?
      ORDER BY b.sort_order, b.name, s.grams, f.name
    `,
    args: brandId
      ? [venueId, brandId, ORDER_LIST_MAX_GRAMS]
      : [venueId, ORDER_LIST_MAX_GRAMS],
  });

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
    venueName: venueName ? shortVenueName(venueName) : "Точка",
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
  /** When set, header is scoped to one brand. */
  brandTitle?: string;
}): string {
  const when = input.when ?? new Date();
  const lines: string[] = [
    input.brandTitle ? `Заказ · ${input.brandTitle}` : "Список на заказ",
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

export function orderListFileName(
  venueSlug: string,
  when = new Date(),
  brandSlug?: string,
): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(when);
  const brand = brandSlug ? `-${brandSlug.replace(/[^a-zA-Z0-9а-яА-Я_-]+/g, "").slice(0, 24)}` : "";
  return `zakaz-${venueSlug}${brand}-${day}.txt`;
}
