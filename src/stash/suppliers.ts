import { raw } from "./db";

/** Brand + фасовка as billed on the supply invoice — no aroma names. */
export type SupplierBrandStat = {
  brandName: string;
  packGrams: number;
  packs: number;
  lineCount: number;
  /** Average pack price from supply lines (счёт). */
  avgPackPriceKopecks: number;
  minPackPriceKopecks: number;
  maxPackPriceKopecks: number;
  lastPackPriceKopecks: number;
  /** Weighted avg ₽/г from invoice pack price ÷ граммовка. */
  avgPerGramKopecks: number;
  lastAt: Date;
};

export type SupplierStat = {
  /** Folded key for grouping. */
  key: string;
  /** Display name from the latest «Поставщик» field. */
  name: string;
  supplyCount: number;
  lineCount: number;
  packs: number;
  totalSpendKopecks: number;
  avgPackPriceKopecks: number | null;
  /** Weighted avg ₽/г across all priced packs with known граммовка. */
  avgPerGramKopecks: number | null;
  minPackPriceKopecks: number | null;
  maxPackPriceKopecks: number | null;
  lastAt: Date | null;
  brands: SupplierBrandStat[];
};

type LineRow = {
  supply_id: string;
  supplier: string;
  created_at: number;
  brand_name: string;
  pack_grams: number;
  price_kopecks: number | null;
  packs: number;
};

function foldName(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[«»"'`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function brandKey(brandName: string, packGrams: number) {
  return `${foldName(brandName)}\u0000${packGrams}`;
}

/**
 * Price stats grouped by the «Поставщик» field on supplies.
 * Breakdown is brand + граммовка with invoice pack / per-gram prices — no aromas.
 */
export async function loadSupplierStats(venueId: string): Promise<SupplierStat[]> {
  const result = await raw().execute({
    sql: `SELECT
            s.id AS supply_id,
            s.supplier AS supplier,
            s.created_at AS created_at,
            l.brand_name AS brand_name,
            l.pack_grams AS pack_grams,
            l.price_kopecks AS price_kopecks,
            l.packs AS packs
          FROM supplies s
          INNER JOIN supply_lines l ON l.supply_id = s.id
          WHERE s.venue_id = ?
            AND s.supplier IS NOT NULL
            AND TRIM(s.supplier) != ''
          ORDER BY s.created_at DESC`,
    args: [venueId],
  });

  type BrandAcc = {
    brandName: string;
    packGrams: number;
    packs: number;
    lineCount: number;
    spend: number;
    pricedPacks: number;
    gramSpend: number;
    pricedGrams: number;
    min: number;
    max: number;
    lastPrice: number;
    lastAt: number;
  };

  type Acc = {
    key: string;
    name: string;
    nameAt: number;
    supplyIds: Set<string>;
    lineCount: number;
    packs: number;
    totalSpendKopecks: number;
    pricedPacks: number;
    gramSpend: number;
    pricedGrams: number;
    minPackPriceKopecks: number | null;
    maxPackPriceKopecks: number | null;
    lastAt: number | null;
    brands: Map<string, BrandAcc>;
  };

  const bySupplier = new Map<string, Acc>();

  for (const rawRow of result.rows) {
    const row = rawRow as unknown as LineRow;
    const supplierName = String(row.supplier || "").trim();
    if (!supplierName) continue;
    const key = foldName(supplierName);
    if (!key) continue;

    let acc = bySupplier.get(key);
    if (!acc) {
      acc = {
        key,
        name: supplierName,
        nameAt: Number(row.created_at) || 0,
        supplyIds: new Set(),
        lineCount: 0,
        packs: 0,
        totalSpendKopecks: 0,
        pricedPacks: 0,
        gramSpend: 0,
        pricedGrams: 0,
        minPackPriceKopecks: null,
        maxPackPriceKopecks: null,
        lastAt: null,
        brands: new Map(),
      };
      bySupplier.set(key, acc);
    }

    const createdAt = Number(row.created_at) || 0;
    if (createdAt >= acc.nameAt) {
      acc.name = supplierName;
      acc.nameAt = createdAt;
    }
    if (acc.lastAt == null || createdAt > acc.lastAt) acc.lastAt = createdAt;
    acc.supplyIds.add(String(row.supply_id));
    acc.lineCount += 1;

    const packs = Math.max(0, Number(row.packs) || 0);
    acc.packs += packs;

    const priceRaw = row.price_kopecks;
    const price = priceRaw == null ? null : Number(priceRaw);
    const priceOk = price != null && Number.isFinite(price) && price > 0;
    const packGrams = Number(row.pack_grams) || 0;
    const brandName = String(row.brand_name || "").trim() || "—";

    if (priceOk && packs > 0) {
      acc.totalSpendKopecks += price * packs;
      acc.pricedPacks += packs;
      acc.minPackPriceKopecks =
        acc.minPackPriceKopecks == null ? price : Math.min(acc.minPackPriceKopecks, price);
      acc.maxPackPriceKopecks =
        acc.maxPackPriceKopecks == null ? price : Math.max(acc.maxPackPriceKopecks, price);
      if (packGrams > 0) {
        acc.gramSpend += price * packs;
        acc.pricedGrams += packGrams * packs;
      }
    }

    const bKey = brandKey(brandName, packGrams);
    let brand = acc.brands.get(bKey);
    if (!brand) {
      brand = {
        brandName,
        packGrams,
        packs: 0,
        lineCount: 0,
        spend: 0,
        pricedPacks: 0,
        gramSpend: 0,
        pricedGrams: 0,
        min: Number.POSITIVE_INFINITY,
        max: 0,
        lastPrice: 0,
        lastAt: 0,
      };
      acc.brands.set(bKey, brand);
    }
    brand.lineCount += 1;
    brand.packs += packs;
    if (priceOk && packs > 0) {
      brand.spend += price * packs;
      brand.pricedPacks += packs;
      brand.min = Math.min(brand.min, price);
      brand.max = Math.max(brand.max, price);
      if (packGrams > 0) {
        brand.gramSpend += price * packs;
        brand.pricedGrams += packGrams * packs;
      }
      if (createdAt >= brand.lastAt) {
        brand.lastAt = createdAt;
        brand.lastPrice = price;
      }
    }
  }

  const out: SupplierStat[] = [];
  for (const acc of bySupplier.values()) {
    const brands: SupplierBrandStat[] = [...acc.brands.values()]
      .filter((b) => b.pricedPacks > 0)
      .map((b) => ({
        brandName: b.brandName,
        packGrams: b.packGrams,
        packs: b.packs,
        lineCount: b.lineCount,
        avgPackPriceKopecks: Math.round(b.spend / b.pricedPacks),
        minPackPriceKopecks: b.min,
        maxPackPriceKopecks: b.max,
        lastPackPriceKopecks: b.lastPrice,
        avgPerGramKopecks:
          b.pricedGrams > 0
            ? Math.round(b.gramSpend / b.pricedGrams)
            : b.packGrams > 0
              ? Math.round(b.spend / b.pricedPacks / b.packGrams)
              : 0,
        lastAt: new Date(b.lastAt),
      }))
      .sort(
        (a, b) =>
          a.brandName.localeCompare(b.brandName, "ru") || a.packGrams - b.packGrams,
      );

    out.push({
      key: acc.key,
      name: acc.name,
      supplyCount: acc.supplyIds.size,
      lineCount: acc.lineCount,
      packs: acc.packs,
      totalSpendKopecks: acc.totalSpendKopecks,
      avgPackPriceKopecks:
        acc.pricedPacks > 0 ? Math.round(acc.totalSpendKopecks / acc.pricedPacks) : null,
      avgPerGramKopecks:
        acc.pricedGrams > 0 ? Math.round(acc.gramSpend / acc.pricedGrams) : null,
      minPackPriceKopecks: acc.minPackPriceKopecks,
      maxPackPriceKopecks: acc.maxPackPriceKopecks,
      lastAt: acc.lastAt != null ? new Date(acc.lastAt) : null,
      brands,
    });
  }

  out.sort((a, b) => {
    const ap = a.avgPackPriceKopecks != null ? 1 : 0;
    const bp = b.avgPackPriceKopecks != null ? 1 : 0;
    if (bp !== ap) return bp - ap;
    const ta = a.lastAt?.getTime() ?? 0;
    const tb = b.lastAt?.getTime() ?? 0;
    if (tb !== ta) return tb - ta;
    return a.name.localeCompare(b.name, "ru");
  });
  return out;
}
