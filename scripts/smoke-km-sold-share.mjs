/**
 * Smoke check for per-KM sold-position share math (no test runner in repo).
 * Run: node scripts/smoke-km-sold-share.mjs
 *
 * Mirrors src/stash/shift-attribution.ts + menu aliases used in fixtures.
 */

const HOOKAH_MENU = [
  { label: "Классика 20%", priceRub: 1936, aliases: ["классика 20%", "классика20%"] },
  { label: "Классика 30%", priceRub: 1680, aliases: ["классика 30%", "классика30%"] },
  { label: "Классический", priceRub: 2400, aliases: ["классика", "классический", "classic"] },
  { label: "Электронная чаша", priceRub: 2400, aliases: ["электронная", "электронная чаша"] },
];

function normalizeItemKey(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s*%/g, "%")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveHookahMenu(name) {
  const key = normalizeItemKey(name);
  for (const item of HOOKAH_MENU) {
    if (item.aliases.some((a) => normalizeItemKey(a) === key)) return item;
  }
  let best = null;
  for (const item of HOOKAH_MENU) {
    for (const alias of item.aliases) {
      const a = normalizeItemKey(alias);
      if (!a) continue;
      if (key === a || key.includes(a)) {
        if (!best || a.length > best.len) best = { item, len: a.length };
      }
    }
  }
  return best?.item ?? null;
}

function menuAmountRub(name, qty) {
  const price = resolveHookahMenu(name)?.priceRub ?? null;
  if (price == null || !Number.isFinite(qty) || qty <= 0) return 0;
  return Math.round(price * qty);
}

function splitShiftItemsForKm(items, kmOnShift) {
  const shareFactor = 1 / Math.max(1, kmOnShift);
  const agg = new Map();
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
      priceRub: resolved?.priceRub ?? null,
      amountRub: 0,
    };
    cur.qty += qtyShare;
    cur.amountRub += amount;
    agg.set(key, cur);
  }
  return [...agg.values()].sort((a, b) => b.qty - a.qty);
}

function finalizeKmSoldItems(rows) {
  const totalQty = rows.reduce((sum, row) => sum + row.qty, 0);
  return rows
    .map((row) => ({
      label: row.label,
      qty: Math.round(row.qty * 10) / 10,
      share: totalQty > 0 ? row.qty / totalQty : 0,
      amountRub: Math.round(row.amountRub),
    }))
    .sort((a, b) => b.qty - a.qty);
}

function almostEq(a, b, eps = 1e-9) {
  return Math.abs(a - b) <= eps;
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// Solo KM: classic 200 + electric 10 → shares of personal total
{
  const rows = finalizeKmSoldItems(
    splitShiftItemsForKm(
      [
        { name: "Классика", qty: 200 },
        { name: "Электронная", qty: 10 },
      ],
      1,
    ),
  );
  assert(rows.length === 2, "solo: 2 positions");
  assert(rows[0].label === "Классический" && rows[0].qty === 200, "solo classic qty");
  assert(rows[1].label === "Электронная чаша" && rows[1].qty === 10, "solo electric qty");
  assert(almostEq(rows[0].share + rows[1].share, 1), "solo shares sum 1");
  assert(almostEq(rows[0].share, 200 / 210), `solo classic share got ${rows[0].share}`);
}

// Two KM: even split; each person's % still sums to 100
{
  const rows = finalizeKmSoldItems(
    splitShiftItemsForKm(
      [
        { name: "Классика", qty: 38 },
        { name: "Классика 20%", qty: 4 },
        { name: "Классика 30%", qty: 2 },
      ],
      2,
    ),
  );
  assert(rows[0].qty === 19, `pair classic half got ${rows[0].qty}`);
  assert(rows[1].qty === 2, `pair 20% half got ${rows[1].qty}`);
  assert(rows[2].qty === 1, `pair 30% half got ${rows[2].qty}`);
  const shareSum = rows.reduce((s, r) => s + r.share, 0);
  assert(almostEq(shareSum, 1), `pair share sum ${shareSum}`);
  assert(almostEq(rows[0].share, 19 / 22), `pair classic share ${rows[0].share}`);
}

console.log("smoke-km-sold-share: ok");
