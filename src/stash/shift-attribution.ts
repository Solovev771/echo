/** Pure KM sold-position attribution (safe for client + server). */

import { menuAmountRub, menuPriceRub, resolveHookahMenu } from "./hookah-menu";

/** One sold position attributed to a KM, with share of that person's bowls. */
export type KmSoldItem = {
  name: string;
  label: string;
  qty: number;
  /** Fraction of this KM's total attributed bowls (sums to ~1 across their items). */
  share: number;
  priceRub: number | null;
  amountRub: number;
};

export type RawKmSold = {
  label: string;
  qty: number;
  priceRub: number | null;
  amountRub: number;
};

/**
 * Even-split attribution of shift items onto one KM seat (unrounded qty/amount).
 * Items stay on the report; multi-KM shifts divide each line by km count.
 */
export function splitShiftItemsForKm(
  items: Array<{ name: string; qty: number }>,
  kmOnShift: number,
): RawKmSold[] {
  const shareFactor = 1 / Math.max(1, kmOnShift);
  const agg = new Map<string, RawKmSold>();
  for (const item of items) {
    const qtyShare = item.qty * shareFactor;
    if (qtyShare <= 0) continue;
    const resolved = resolveHookahMenu(item.name);
    const label = resolved?.label ?? item.name;
    const key = label.toLowerCase();
    const amount = menuAmountRub(item.name, qtyShare);
    const cur = agg.get(key) ?? {
      label,
      qty: 0,
      priceRub: resolved?.priceRub ?? menuPriceRub(item.name),
      amountRub: 0,
    };
    cur.qty += qtyShare;
    cur.amountRub += amount;
    agg.set(key, cur);
  }
  return [...agg.values()].sort((a, b) => b.qty - a.qty);
}

/** Finalize attributed rows: round qty/amount and set share of this person's bowl sum. */
export function finalizeKmSoldItems(rows: RawKmSold[]): KmSoldItem[] {
  const totalQty = rows.reduce((sum, row) => sum + row.qty, 0);
  return rows
    .map((row) => ({
      name: row.label,
      label: row.label,
      qty: Math.round(row.qty * 10) / 10,
      share: totalQty > 0 ? row.qty / totalQty : 0,
      priceRub: row.priceRub,
      amountRub: Math.round(row.amountRub),
    }))
    .sort((a, b) => b.qty - a.qty);
}

/**
 * Attribute shift-level hookah items to one KM when several work the same shift.
 * Bowls/menu split evenly; share % is of that person's attributed bowl sum (→ 100%).
 */
export function attributeShiftItemsToPerson(
  items: Array<{ name: string; qty: number }>,
  kmOnShift: number,
): KmSoldItem[] {
  return finalizeKmSoldItems(splitShiftItemsForKm(items, kmOnShift));
}

/** Round share for UI: one decimal percent (0.201 → "20.1%"). */
export function formatSharePct(share: number): string {
  return `${Math.round(share * 1000) / 10}%`;
}
