/**
 * Smoke: calendar-day aggregation for KM stats (mirrors km-day-panel aggregateKmShifts).
 * Run: node scripts/smoke-km-day-aggregate.mjs
 */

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

function aggregateKmShifts(shifts) {
  const itemAgg = new Map();
  let totalSalaryRub = 0;
  let totalHookahs = 0;
  let totalMenuAmountRub = 0;

  for (const s of shifts) {
    totalSalaryRub += s.salaryRub;
    totalHookahs += s.hookahShare;
    totalMenuAmountRub += s.menuAmountRub;
    for (const item of s.items) {
      const key = item.label.toLowerCase();
      const cur = itemAgg.get(key) ?? {
        label: item.label,
        qty: 0,
        priceRub: item.priceRub,
        amountRub: 0,
      };
      cur.qty += item.qty;
      cur.amountRub += item.amountRub;
      if (cur.priceRub == null && item.priceRub != null) cur.priceRub = item.priceRub;
      itemAgg.set(key, cur);
    }
  }

  return {
    shiftCount: shifts.length,
    totalSalaryRub,
    totalHookahs: Math.round(totalHookahs * 10) / 10,
    totalMenuAmountRub: Math.round(totalMenuAmountRub),
    items: finalizeKmSoldItems([...itemAgg.values()]),
  };
}

const shifts = [
  {
    id: "a",
    shiftDate: "2026-11-01",
    salaryRub: 5500,
    hookahShare: 10,
    menuAmountRub: 24000,
    kmOnShift: 2,
    items: [
      { label: "Классический", qty: 8, priceRub: 2400, amountRub: 19200 },
      { label: "Электронная чаша", qty: 2, priceRub: 2400, amountRub: 4800 },
    ],
  },
  {
    id: "b",
    shiftDate: "2026-11-05",
    salaryRub: 5500,
    hookahShare: 6,
    menuAmountRub: 14400,
    kmOnShift: 1,
    items: [{ label: "Классический", qty: 6, priceRub: 2400, amountRub: 14400 }],
  },
];

const month = aggregateKmShifts(shifts);
if (month.shiftCount !== 2) throw new Error(`shiftCount ${month.shiftCount}`);
if (month.totalSalaryRub !== 11000) throw new Error(`salary ${month.totalSalaryRub}`);
if (month.totalHookahs !== 16) throw new Error(`hookahs ${month.totalHookahs}`);
const classic = month.items.find((i) => i.label === "Классический");
if (!classic || classic.qty !== 14) throw new Error(`classic qty ${classic?.qty}`);

const day = aggregateKmShifts(shifts.filter((s) => s.shiftDate === "2026-11-01"));
if (day.shiftCount !== 1 || day.totalSalaryRub !== 5500) throw new Error("day filter failed");
if (day.items[0]?.qty !== 8 && day.items.find((i) => i.label === "Классический")?.qty !== 8) {
  throw new Error("day items wrong");
}

// Multi-KM full credit already baked into per-shift items — selection must not rescale.
if (day.totalHookahs !== 10) throw new Error("full credit bowls lost");

console.log("smoke-km-day-aggregate: ok");
