import { raw } from "./db";

export type SupplierSkuStat = {
  brandName: string;
  lineName: string;
  flavorName: string;
  packGrams: number;
  packs: number;
  lineCount: number;
  avgPriceKopecks: number;
  minPriceKopecks: number;
  maxPriceKopecks: number;
  lastPriceKopecks: number;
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
  minPackPriceKopecks: number | null;
  maxPackPriceKopecks: number | null;
  lastAt: Date | null;
  skus: SupplierSkuStat[];
};

type LineRow = {
  supply_id: string;
  supplier: string;
  created_at: number;
  brand_name: string;
  flavor_name: string;
  line_name: string;
  pack_grams: number;
  price_kopecks: number | null;
  packs: number;
};

function foldSupplier(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[«»"'`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function skuKey(row: {
  brandName: string;
  lineName: string;
  flavorName: string;
  packGrams: number;
}) {
  return [
    foldSupplier(row.brandName),
    foldSupplier(row.lineName),
    foldSupplier(row.flavorName),
    row.packGrams,
  ].join("\u0000");
}

/**
 * Price stats grouped by the «Поставщик» field on supplies.
 * Empty / missing supplier is ignored — those deliveries stay only under Поставки.
 */
export async function loadSupplierStats(venueId: string): Promise<SupplierStat[]> {
  const result = await raw().execute({
    sql: `SELECT
            s.id AS supply_id,
            s.supplier AS supplier,
            s.created_at AS created_at,
            l.brand_name AS brand_name,
            l.flavor_name AS flavor_name,
            l.line_name AS line_name,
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

  type Acc = {
    key: string;
    name: string;
    nameAt: number;
    supplyIds: Set<string>;
    lineCount: number;
    packs: number;
    totalSpendKopecks: number;
    pricedPacks: number;
    minPackPriceKopecks: number | null;
    maxPackPriceKopecks: number | null;
    lastAt: number | null;
    skus: Map<
      string,
      {
        brandName: string;
        lineName: string;
        flavorName: string;
        packGrams: number;
        packs: number;
        lineCount: number;
        spend: number;
        pricedPacks: number;
        min: number;
        max: number;
        lastPrice: number;
        lastAt: number;
      }
    >;
  };

  const bySupplier = new Map<string, Acc>();

  for (const rawRow of result.rows) {
    const row = rawRow as unknown as LineRow;
    const supplierName = String(row.supplier || "").trim();
    if (!supplierName) continue;
    const key = foldSupplier(supplierName);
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
        minPackPriceKopecks: null,
        maxPackPriceKopecks: null,
        lastAt: null,
        skus: new Map(),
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

    if (priceOk && packs > 0) {
      acc.totalSpendKopecks += price * packs;
      acc.pricedPacks += packs;
      acc.minPackPriceKopecks =
        acc.minPackPriceKopecks == null ? price : Math.min(acc.minPackPriceKopecks, price);
      acc.maxPackPriceKopecks =
        acc.maxPackPriceKopecks == null ? price : Math.max(acc.maxPackPriceKopecks, price);
    }

    const brandName = String(row.brand_name || "").trim() || "—";
    const flavorName = String(row.flavor_name || "").trim() || "—";
    const lineName = String(row.line_name || "").trim();
    const packGrams = Number(row.pack_grams) || 0;
    const sKey = skuKey({ brandName, lineName, flavorName, packGrams });
    let sku = acc.skus.get(sKey);
    if (!sku) {
      sku = {
        brandName,
        lineName,
        flavorName,
        packGrams,
        packs: 0,
        lineCount: 0,
        spend: 0,
        pricedPacks: 0,
        min: Number.POSITIVE_INFINITY,
        max: 0,
        lastPrice: 0,
        lastAt: 0,
      };
      acc.skus.set(sKey, sku);
    }
    sku.lineCount += 1;
    sku.packs += packs;
    if (priceOk && packs > 0) {
      sku.spend += price * packs;
      sku.pricedPacks += packs;
      sku.min = Math.min(sku.min, price);
      sku.max = Math.max(sku.max, price);
      if (createdAt >= sku.lastAt) {
        sku.lastAt = createdAt;
        sku.lastPrice = price;
      }
    }
  }

  const out: SupplierStat[] = [];
  for (const acc of bySupplier.values()) {
    const skus: SupplierSkuStat[] = [...acc.skus.values()]
      .filter((sku) => sku.pricedPacks > 0)
      .map((sku) => ({
        brandName: sku.brandName,
        lineName: sku.lineName,
        flavorName: sku.flavorName,
        packGrams: sku.packGrams,
        packs: sku.packs,
        lineCount: sku.lineCount,
        avgPriceKopecks: Math.round(sku.spend / sku.pricedPacks),
        minPriceKopecks: sku.min,
        maxPriceKopecks: sku.max,
        lastPriceKopecks: sku.lastPrice,
        lastAt: new Date(sku.lastAt),
      }))
      .sort((a, b) => b.packs - a.packs || a.brandName.localeCompare(b.brandName, "ru"));

    out.push({
      key: acc.key,
      name: acc.name,
      supplyCount: acc.supplyIds.size,
      lineCount: acc.lineCount,
      packs: acc.packs,
      totalSpendKopecks: acc.totalSpendKopecks,
      avgPackPriceKopecks:
        acc.pricedPacks > 0 ? Math.round(acc.totalSpendKopecks / acc.pricedPacks) : null,
      minPackPriceKopecks: acc.minPackPriceKopecks,
      maxPackPriceKopecks: acc.maxPackPriceKopecks,
      lastAt: acc.lastAt != null ? new Date(acc.lastAt) : null,
      skus,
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
