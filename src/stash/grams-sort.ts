/** Stock quantity sort — grams only, never price. */

export type GramsSortDir = "asc" | "desc";

/** Coerce shelf/brand totals to a finite number (SQL/JSON can arrive as string). */
export function stockGrams(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Compare two stock amounts.
 * - desc → high → low (Больше → меньше)
 * - asc  → low → high (Меньше → больше)
 */
export function compareStockGrams(a: unknown, b: unknown, dir: GramsSortDir): number {
  const ag = stockGrams(a);
  const bg = stockGrams(b);
  return dir === "desc" ? bg - ag : ag - bg;
}

export function sortByStockGrams<T>(
  rows: readonly T[],
  gramsOf: (row: T) => unknown,
  dir: GramsSortDir,
): T[] {
  return [...rows].sort((a, b) => compareStockGrams(gramsOf(a), gramsOf(b), dir));
}
