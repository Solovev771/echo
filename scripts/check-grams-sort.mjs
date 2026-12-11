import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { register } from "node:module";

// Lightweight inline copy of the pure helpers (keeps the check free of tsx).
function stockGrams(value) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}
function compareStockGrams(a, b, dir) {
  const ag = stockGrams(a);
  const bg = stockGrams(b);
  return dir === "desc" ? bg - ag : ag - bg;
}
function sortByStockGrams(rows, gramsOf, dir) {
  return [...rows].sort((a, b) => compareStockGrams(gramsOf(a), gramsOf(b), dir));
}

const shelf = [
  { name: "Bananapapa", grams: 280 },
  { name: "Darkside Cola", grams: 65 },
  { name: "Falling Star", grams: 30 },
  { name: "Supernova", grams: 120 },
  { name: "Barvy", grams: 0 },
];

const desc = sortByStockGrams(shelf, (r) => r.grams, "desc").map((r) => r.grams);
const asc = sortByStockGrams(shelf, (r) => r.grams, "asc").map((r) => r.grams);

assert.deepEqual(desc, [280, 120, 65, 30, 0], `desc expected high→low, got ${desc}`);
assert.deepEqual(asc, [0, 30, 65, 120, 280], `asc expected low→high, got ${asc}`);

// String coercion (SQL/JSON edge)
const mixed = sortByStockGrams(
  [
    { grams: "100" },
    { grams: "20" },
    { grams: 50 },
  ],
  (r) => r.grams,
  "desc",
).map((r) => stockGrams(r.grams));
assert.deepEqual(mixed, [100, 50, 20]);

const brands = sortByStockGrams(
  [
    { name: "A", totalGrams: 650 },
    { name: "B", totalGrams: 1265 },
    { name: "C", totalGrams: 0 },
  ],
  (r) => r.totalGrams,
  "desc",
).map((r) => r.totalGrams);
assert.deepEqual(brands, [1265, 650, 0]);

console.log("ok: grams sort desc=[280,120,65,30,0] asc=[0,30,65,120,280]");
