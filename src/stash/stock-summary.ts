import { eq } from "drizzle-orm";
import { cache } from "react";
import { db, raw } from "./db";
import { venues } from "./schema";
import { isLowStockGrams, LOW_STOCK_GRAMS } from "./stock-level";

export { formatGrams, isLowStockGrams, LOW_STOCK_GRAMS, LOW_STOCK_OPTIONS, stockLevel } from "./stock-level";
export type { LowStockGrams } from "./stock-level";

export type BrandStockSummary = {
  brandId: string;
  flavorCount: number;
  totalGrams: number;
  lowCount: number;
  outCount: number;
};

export type VenueStockStrip = {
  brandCount: number;
  brandsWithStock: number;
  flavorCount: number;
  totalGrams: number;
  lowCount: number;
  outCount: number;
};

export function emptyBrandSummary(brandId: string): BrandStockSummary {
  return { brandId, flavorCount: 0, totalGrams: 0, lowCount: 0, outCount: 0 };
}

export const venueLowGrams = cache(async function venueLowGrams(venueId: string): Promise<number> {
  const venue = await db().query.venues.findFirst({ where: eq(venues.id, venueId) });
  return venue && isLowStockGrams(venue.lowGrams) ? venue.lowGrams : LOW_STOCK_GRAMS;
});

export type VenueCard = {
  venueId: string;
  flavorCount: number;
  totalGrams: number;
  attention: number;
};

/** One query for the venue list: positions, grams, and the running-low count. */
export const venueCards = cache(async function venueCards(venueIds: string[]) {
  const cards = new Map<string, VenueCard>();
  if (venueIds.length === 0) return cards;
  const result = await raw().execute({
    sql: `
      SELECT v.id AS venue_id,
        COUNT(s.id) AS flavor_count,
        COALESCE(SUM(s.grams), 0) AS total_grams,
        SUM(CASE
          WHEN s.id IS NULL THEN 0
          WHEN s.grams <= 0 THEN 1
          WHEN s.grams < CASE
            WHEN v.low_grams IN (50, 100, 200) THEN v.low_grams
            ELSE 50
          END THEN 1
          ELSE 0
        END) AS attention
      FROM venues v
      LEFT JOIN stock s ON s.venue_id = v.id
      WHERE v.id IN (${venueIds.map(() => "?").join(", ")})
      GROUP BY v.id
    `,
    args: venueIds,
  });
  for (const row of result.rows) {
    cards.set(String(row.venue_id), {
      venueId: String(row.venue_id),
      flavorCount: Number(row.flavor_count ?? 0),
      totalGrams: Number(row.total_grams ?? 0),
      attention: Number(row.attention ?? 0),
    });
  }
  return cards;
});

/** One query for the sidebar badge. Missing stock counts as empty. */
export const attentionCounts = cache(async function attentionCounts(venueIds: string[]) {
  const counts = new Map<string, number>();
  if (venueIds.length === 0) return counts;
  const result = await raw().execute({
    sql: `
      SELECT s.venue_id AS venue_id,
        SUM(CASE
          WHEN s.grams <= 0 THEN 1
          WHEN s.grams < CASE
            WHEN v.low_grams IN (50, 100, 200) THEN v.low_grams
            ELSE 50
          END THEN 1
          ELSE 0
        END) AS attention
      FROM stock s
      JOIN venues v ON v.id = s.venue_id
      WHERE s.venue_id IN (${venueIds.map(() => "?").join(", ")})
      GROUP BY s.venue_id
    `,
    args: venueIds,
  });
  for (const row of result.rows) {
    counts.set(String(row.venue_id), Number(row.attention ?? 0));
  }
  return counts;
});

/** One SQL round-trip: brand cards + strip for a venue. */
export const loadVenueBrandStock = cache(async function loadVenueBrandStock(
  venueId: string,
): Promise<{ byBrand: Map<string, BrandStockSummary>; strip: VenueStockStrip }> {
  const result = await raw().execute({
    sql: `
      SELECT f.brand_id AS brand_id,
        COUNT(s.id) AS flavor_count,
        COALESCE(SUM(s.grams), 0) AS total_grams,
        SUM(CASE
          WHEN s.grams > 0 AND s.grams < CASE
            WHEN v.low_grams IN (50, 100, 200) THEN v.low_grams
            ELSE 50
          END THEN 1 ELSE 0 END) AS low_count,
        SUM(CASE WHEN s.grams <= 0 THEN 1 ELSE 0 END) AS out_count
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      JOIN venues v ON v.id = s.venue_id
      WHERE s.venue_id = ?
      GROUP BY f.brand_id
    `,
    args: [venueId],
  });

  const byBrand = new Map<string, BrandStockSummary>();
  const strip: VenueStockStrip = {
    brandCount: 0,
    brandsWithStock: 0,
    flavorCount: 0,
    totalGrams: 0,
    lowCount: 0,
    outCount: 0,
  };

  for (const row of result.rows) {
    const brandId = String(row.brand_id);
    const summary: BrandStockSummary = {
      brandId,
      flavorCount: Number(row.flavor_count ?? 0),
      totalGrams: Number(row.total_grams ?? 0),
      lowCount: Number(row.low_count ?? 0),
      outCount: Number(row.out_count ?? 0),
    };
    byBrand.set(brandId, summary);
    if (summary.flavorCount > 0) strip.brandCount += 1;
    if (summary.totalGrams > 0) strip.brandsWithStock += 1;
    strip.flavorCount += summary.flavorCount;
    strip.totalGrams += summary.totalGrams;
    strip.lowCount += summary.lowCount;
    strip.outCount += summary.outCount;
  }

  return { byBrand, strip };
});

export type RunningLowRow = {
  flavorId: string;
  flavorName: string;
  brandId: string;
  brandName: string;
  grams: number;
  packGrams: number;
};

export type RunningLowKind = "low" | "out";

const LOW_PRED = `s.grams > 0 AND s.grams < CASE
  WHEN v.low_grams IN (50, 100, 200) THEN v.low_grams
  ELSE 50
END`;
const OUT_PRED = `s.grams <= 0`;

function mapRunningLowRows(rows: Array<Record<string, unknown>>): RunningLowRow[] {
  return rows.map((row) => ({
    flavorId: String(row.flavor_id),
    flavorName: String(row.flavor_name ?? ""),
    brandId: String(row.brand_id),
    brandName: String(row.brand_name ?? ""),
    grams: Number(row.grams ?? 0),
    packGrams: Number(row.pack_grams ?? 0),
  }));
}

/** Flavors at a venue that are low or out — one joined query. */
export const loadRunningLow = cache(async function loadRunningLow(venueId: string): Promise<RunningLowRow[]> {
  const result = await raw().execute({
    sql: `
      SELECT f.id AS flavor_id, f.name AS flavor_name, f.pack_grams AS pack_grams,
        b.id AS brand_id, b.name AS brand_name, s.grams AS grams
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      JOIN brands b ON b.id = f.brand_id
      JOIN venues v ON v.id = s.venue_id
      WHERE s.venue_id = ?
        AND (${OUT_PRED} OR ${LOW_PRED})
      ORDER BY CASE WHEN s.grams <= 0 THEN 1 ELSE 0 END,
        b.sort_order, b.name, f.name
    `,
    args: [venueId],
  });
  return mapRunningLowRows(result.rows as Array<Record<string, unknown>>);
});

/** Paged low/out list so phones do not download hundreds of rows at once. */
export async function loadRunningLowSlice(
  venueId: string,
  kind: RunningLowKind,
  limit: number,
  offset: number,
): Promise<{ rows: RunningLowRow[]; total: number }> {
  const pred = kind === "out" ? OUT_PRED : LOW_PRED;
  const result = await raw().execute({
    sql: `
      SELECT f.id AS flavor_id, f.name AS flavor_name, f.pack_grams AS pack_grams,
        b.id AS brand_id, b.name AS brand_name, s.grams AS grams,
        COUNT(*) OVER() AS total
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      JOIN brands b ON b.id = f.brand_id
      JOIN venues v ON v.id = s.venue_id
      WHERE s.venue_id = ?
        AND (${pred})
      ORDER BY b.sort_order, b.name, f.name
      LIMIT ? OFFSET ?
    `,
    args: [venueId, limit, offset],
  });
  const rows = mapRunningLowRows(result.rows as Array<Record<string, unknown>>);
  const total = Number(result.rows[0]?.total ?? 0);
  return { rows, total };
}
