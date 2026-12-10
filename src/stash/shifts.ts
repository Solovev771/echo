import { and, desc, eq, gte, inArray, lt, type SQL } from "drizzle-orm";
import { db, raw } from "./db";
import { id } from "./ids";
import { menuAmountRub, menuPriceRub } from "./hookah-menu";
import {
  finalizeKmSoldItems,
  splitShiftItemsForKm,
  type KmSoldItem,
  type RawKmSold,
} from "./shift-attribution";
import { normalizeKmName, parseShiftText, type ParsedShift } from "./shift-parse";
import { shiftHookahItems, shiftReports, shiftStaff } from "./schema";

export type { KmSoldItem } from "./shift-attribution";
export {
  attributeShiftItemsToPerson,
  finalizeKmSoldItems,
  formatSharePct,
  splitShiftItemsForKm,
} from "./shift-attribution";

/** List/stats never need the pasted closing-shift blob — skip it on every month switch. */
const SHIFT_LIST_COLUMNS = {
  id: true,
  shiftDate: true,
  totalCashRub: true,
  points: true,
  adminName: true,
  hookahCount: true,
  hookahCashKopecks: true,
  userName: true,
  createdAt: true,
} as const;

const SHIFT_STATS_COLUMNS = {
  id: true,
  shiftDate: true,
  totalCashRub: true,
  hookahCount: true,
  hookahCashKopecks: true,
} as const;

const MONTH_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export type ShiftListRow = {
  id: string;
  shiftDate: string;
  totalCashRub: number;
  points: number;
  adminName: string;
  hookahCount: number;
  hookahCashKopecks: number;
  userName: string;
  createdAt: Date;
  km: Array<{ name: string; salaryRub: number }>;
  items: Array<{ name: string; qty: number }>;
};

export type ShiftMonthTab = {
  key: string;
  label: string;
  count: number;
};

/** Civil month key YYYY-MM from a shift date. */
export function monthKeyFromShiftDate(shiftDate: string): string | null {
  const key = shiftDate.slice(0, 7);
  return MONTH_KEY_RE.test(key) ? key : null;
}

export function parseMonthKey(raw: string | undefined | null): string | null {
  if (!raw) return null;
  return MONTH_KEY_RE.test(raw) ? raw : null;
}

/** Current calendar month in Europe/Moscow. */
export function moscowMonthKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
  }).format(now);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  const label = new Date(Date.UTC(y, m - 1, 1, 12))
    .toLocaleDateString("ru-RU", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
    .replace(/\s*г\.?\s*$/u, "");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function monthBounds(monthKey: string): { start: string; end: string } | null {
  if (!MONTH_KEY_RE.test(monthKey)) return null;
  const [y, m] = monthKey.split("-").map(Number);
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  return {
    start: `${monthKey}-01`,
    end: `${nextY}-${String(nextM).padStart(2, "0")}-01`,
  };
}

function venueMonthWhere(venueId: string, monthKey?: string | null): SQL {
  const bounds = monthKey ? monthBounds(monthKey) : null;
  if (!bounds) return eq(shiftReports.venueId, venueId);
  return and(
    eq(shiftReports.venueId, venueId),
    gte(shiftReports.shiftDate, bounds.start),
    lt(shiftReports.shiftDate, bounds.end),
  )!;
}

/** Months that have reports, plus the current Moscow month (even if empty). Newest first. */
export async function listShiftMonthTabs(venueId: string): Promise<ShiftMonthTab[]> {
  // One grouped round-trip instead of pulling every shift_date row over the wire.
  const result = await raw().execute({
    sql: `SELECT substr(shift_date, 1, 7) AS m, COUNT(*) AS c
          FROM shift_reports
          WHERE venue_id = ?
          GROUP BY m
          ORDER BY m DESC`,
    args: [venueId],
  });
  const counts = new Map<string, number>();
  for (const row of result.rows) {
    const key = String(row.m ?? "");
    if (!MONTH_KEY_RE.test(key)) continue;
    counts.set(key, Number(row.c) || 0);
  }
  const current = moscowMonthKey();
  if (!counts.has(current)) counts.set(current, 0);
  return [...counts.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, count]) => ({
      key,
      label: formatMonthLabel(key),
      count,
    }));
}

/** Pick requested month if it exists in tabs; otherwise newest tab (current or with data). */
export function resolveShiftMonth(
  requested: string | undefined | null,
  tabs: ShiftMonthTab[],
): string {
  const parsed = parseMonthKey(requested);
  if (parsed && tabs.some((t) => t.key === parsed)) return parsed;
  return tabs[0]?.key ?? moscowMonthKey();
}

/**
 * Guess the month before tabs return so list/stats can run in parallel with the GROUP BY.
 * Current Moscow month is always injected into tabs and sorts first, so no-param → current.
 */
function guessShiftMonth(requested: string | undefined | null): string {
  return parseMonthKey(requested) ?? moscowMonthKey();
}

export async function loadShiftListPage(
  venueId: string,
  monthParam?: string | null,
): Promise<{ tabs: ShiftMonthTab[]; month: string; rows: ShiftListRow[] }> {
  const guess = guessShiftMonth(monthParam);
  const [tabs, guessedRows] = await Promise.all([
    listShiftMonthTabs(venueId),
    listShiftReports(venueId, { month: guess }),
  ]);
  const month = resolveShiftMonth(monthParam, tabs);
  if (month === guess) return { tabs, month, rows: guessedRows };
  const rows = await listShiftReports(venueId, { month });
  return { tabs, month, rows };
}

export async function loadShiftStatsPage(
  venueId: string,
  monthParam?: string | null,
): Promise<{ tabs: ShiftMonthTab[]; month: string; stats: ShiftStats }> {
  const guess = guessShiftMonth(monthParam);
  const [tabs, guessedStats] = await Promise.all([
    listShiftMonthTabs(venueId),
    getShiftStats(venueId, { month: guess }),
  ]);
  const month = resolveShiftMonth(monthParam, tabs);
  if (month === guess) return { tabs, month, stats: guessedStats };
  const stats = await getShiftStats(venueId, { month });
  return { tabs, month, stats };
}

export async function loadKmStaffPage(
  venueId: string,
  kmNameRaw: string,
  monthParam?: string | null,
): Promise<{ tabs: ShiftMonthTab[]; month: string; stats: KmPersonalStats }> {
  const guess = guessShiftMonth(monthParam);
  const [tabs, guessedStats] = await Promise.all([
    listShiftMonthTabs(venueId),
    getKmPersonalStats(venueId, kmNameRaw, { month: guess }),
  ]);
  const month = resolveShiftMonth(monthParam, tabs);
  if (month === guess) return { tabs, month, stats: guessedStats };
  const stats = await getKmPersonalStats(venueId, kmNameRaw, { month });
  return { tabs, month, stats };
}

export async function listShiftReports(
  venueId: string,
  options: { month?: string | null; limit?: number } = {},
): Promise<ShiftListRow[]> {
  const month = parseMonthKey(options.month);
  const limit = options.limit ?? (month ? 120 : 60);
  const rows = await db().query.shiftReports.findMany({
    where: venueMonthWhere(venueId, month),
    columns: SHIFT_LIST_COLUMNS,
    orderBy: [desc(shiftReports.shiftDate), desc(shiftReports.createdAt)],
    limit,
  });
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  // List cards only need KM salaries — skip hookah_items RTT (positions live on the detail page).
  const staff = await db().query.shiftStaff.findMany({
    where: and(inArray(shiftStaff.reportId, ids), eq(shiftStaff.role, "km")),
    columns: { reportId: true, name: true, salaryRub: true },
  });
  const kmByReport = new Map<string, Array<{ name: string; salaryRub: number }>>();
  for (const s of staff) {
    const list = kmByReport.get(s.reportId) ?? [];
    list.push({ name: s.name, salaryRub: s.salaryRub });
    kmByReport.set(s.reportId, list);
  }
  return rows.map((r) => ({
    id: r.id,
    shiftDate: r.shiftDate,
    totalCashRub: r.totalCashRub,
    points: r.points,
    adminName: r.adminName,
    hookahCount: r.hookahCount,
    hookahCashKopecks: r.hookahCashKopecks,
    userName: r.userName,
    createdAt: r.createdAt,
    km: kmByReport.get(r.id) ?? [],
    items: [],
  }));
}

export async function getShiftReport(reportId: string, venueId: string) {
  const row = await db().query.shiftReports.findFirst({
    where: eq(shiftReports.id, reportId),
  });
  if (!row || row.venueId !== venueId) return null;
  const [staff, items] = await Promise.all([
    db().query.shiftStaff.findMany({ where: eq(shiftStaff.reportId, reportId) }),
    db().query.shiftHookahItems.findMany({ where: eq(shiftHookahItems.reportId, reportId) }),
  ]);
  return { ...row, staff, items };
}

async function writeStaffAndItems(reportId: string, parsed: ParsedShift) {
  await db().delete(shiftStaff).where(eq(shiftStaff.reportId, reportId));
  await db().delete(shiftHookahItems).where(eq(shiftHookahItems.reportId, reportId));
  if (parsed.staff.length) {
    await db().insert(shiftStaff).values(
      parsed.staff.map((s) => ({
        id: id("sfs"),
        reportId,
        role: s.role,
        name: s.name,
        salaryRub: s.salaryRub,
      })),
    );
  }
  if (parsed.items.length) {
    await db().insert(shiftHookahItems).values(
      parsed.items.map((item) => ({
        id: id("sfi"),
        reportId,
        name: item.name,
        qty: item.qty,
      })),
    );
  }
}

export async function createShiftReport(input: {
  venueId: string;
  userId: string;
  userName: string;
  text: string;
  parsed?: ParsedShift;
}) {
  const parsed =
    input.parsed ??
    (() => {
      const r = parseShiftText(input.text);
      if (!r.ok) throw new Error(r.error);
      return r.data;
    })();

  const reportId = id("sft");
  const now = new Date();
  await db().insert(shiftReports).values({
    id: reportId,
    venueId: input.venueId,
    shiftDate: parsed.shiftDate,
    totalCashRub: parsed.totalCashRub,
    points: parsed.points,
    adminName: parsed.adminName,
    hookahCount: parsed.hookahCount,
    hookahCashKopecks: parsed.hookahCashKopecks,
    rawText: input.text.trim(),
    userId: input.userId,
    userName: input.userName,
    createdAt: now,
  });
  await writeStaffAndItems(reportId, parsed);
  return reportId;
}

export async function updateShiftReport(input: {
  reportId: string;
  venueId: string;
  text: string;
  parsed?: ParsedShift;
}) {
  const existing = await db().query.shiftReports.findFirst({
    where: eq(shiftReports.id, input.reportId),
  });
  if (!existing || existing.venueId !== input.venueId) {
    throw new Error("Отчёт не найден");
  }
  const parsed =
    input.parsed ??
    (() => {
      const r = parseShiftText(input.text);
      if (!r.ok) throw new Error(r.error);
      return r.data;
    })();

  await db()
    .update(shiftReports)
    .set({
      shiftDate: parsed.shiftDate,
      totalCashRub: parsed.totalCashRub,
      points: parsed.points,
      adminName: parsed.adminName,
      hookahCount: parsed.hookahCount,
      hookahCashKopecks: parsed.hookahCashKopecks,
      rawText: input.text.trim(),
    })
    .where(eq(shiftReports.id, input.reportId));
  await writeStaffAndItems(input.reportId, parsed);
  return input.reportId;
}

export async function deleteShiftReport(reportId: string, venueId: string) {
  const existing = await db().query.shiftReports.findFirst({
    where: eq(shiftReports.id, reportId),
  });
  if (!existing || existing.venueId !== venueId) {
    throw new Error("Отчёт не найден");
  }
  await db().delete(shiftStaff).where(eq(shiftStaff.reportId, reportId));
  await db().delete(shiftHookahItems).where(eq(shiftHookahItems.reportId, reportId));
  await db().delete(shiftReports).where(eq(shiftReports.id, reportId));
  return reportId;
}

const WEEKDAY_LABELS = [
  "воскресенье",
  "понедельник",
  "вторник",
  "среда",
  "четверг",
  "пятница",
  "суббота",
] as const;

/** Monday-first order for charts. */
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

function weekdayFromShiftDate(iso: string): number {
  // shift_date is a civil calendar day (YYYY-MM-DD); UTC noon keeps the weekday stable.
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return 0;
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

export type ShiftStats = {
  shiftCount: number;
  totalCashRub: number;
  avgCashRub: number;
  totalHookahCount: number;
  totalHookahCashKopecks: number;
  /** Average hookah register per shift (₽). */
  avgHookahCashRub: number | null;
  avgHookahPriceRub: number | null;
  km: Array<{
    name: string;
    shifts: number;
    totalSalaryRub: number;
    avgSalaryRub: number;
    /** Sold positions attributed to this KM (full shift qty on multi-KM shifts). */
    items: KmSoldItem[];
  }>;
  items: Array<{ name: string; qty: number; share: number; priceRub: number | null; amountRub: number }>;
  menuRevenueRub: number;
  weekdays: Array<{
    weekday: number;
    label: string;
    shifts: number;
    avgCashRub: number;
    totalCashRub: number;
    avgHookahCashRub: number;
  }>;
};

export type KmPersonalStats = {
  name: string;
  shiftCount: number;
  totalSalaryRub: number;
  totalHookahs: number;
  totalMenuAmountRub: number;
  items: Array<{
    name: string;
    label: string;
    qty: number;
    share: number;
    priceRub: number | null;
    amountRub: number;
  }>;
  shifts: Array<{
    id: string;
    shiftDate: string;
    salaryRub: number;
    hookahShare: number;
    menuAmountRub: number;
    kmOnShift: number;
    /** Full attributed sold lines for this shift (calendar day filtering). */
    items: Array<{
      label: string;
      qty: number;
      priceRub: number | null;
      amountRub: number;
    }>;
    /** Top attributed positions for a compact per-shift line. */
    topItems: Array<{ label: string; qty: number }>;
  }>;
};

export async function getShiftStats(
  venueId: string,
  options: { month?: string | null } = {},
): Promise<ShiftStats> {
  const month = parseMonthKey(options.month);
  const rows = await db().query.shiftReports.findMany({
    where: venueMonthWhere(venueId, month),
    columns: SHIFT_STATS_COLUMNS,
    orderBy: [desc(shiftReports.shiftDate)],
  });
  if (rows.length === 0) {
    return {
      shiftCount: 0,
      totalCashRub: 0,
      avgCashRub: 0,
      totalHookahCount: 0,
      totalHookahCashKopecks: 0,
      avgHookahCashRub: null,
      avgHookahPriceRub: null,
      km: [],
      items: [],
      menuRevenueRub: 0,
      weekdays: WEEKDAY_ORDER.map((weekday) => ({
        weekday,
        label: WEEKDAY_LABELS[weekday],
        shifts: 0,
        avgCashRub: 0,
        totalCashRub: 0,
        avgHookahCashRub: 0,
      })),
    };
  }

  const ids = rows.map((r) => r.id);
  const [staff, items] = await Promise.all([
    db().query.shiftStaff.findMany({
      where: and(inArray(shiftStaff.reportId, ids), eq(shiftStaff.role, "km")),
      columns: { reportId: true, name: true, salaryRub: true },
    }),
    db().query.shiftHookahItems.findMany({
      where: inArray(shiftHookahItems.reportId, ids),
      columns: { reportId: true, name: true, qty: true },
    }),
  ]);

  const kmByReport = new Map<string, Array<{ name: string; salaryRub: number }>>();
  for (const s of staff) {
    const list = kmByReport.get(s.reportId) ?? [];
    list.push({ name: s.name, salaryRub: s.salaryRub });
    kmByReport.set(s.reportId, list);
  }
  const itemsByReport = new Map<string, Array<{ name: string; qty: number }>>();
  for (const item of items) {
    const list = itemsByReport.get(item.reportId) ?? [];
    list.push({ name: item.name, qty: item.qty });
    itemsByReport.set(item.reportId, list);
  }

  type KmAgg = {
    shifts: number;
    totalSalaryRub: number;
    itemQty: Map<string, { label: string; qty: number; priceRub: number | null; amountRub: number }>;
  };
  const kmMap = new Map<string, KmAgg>();
  for (const reportId of ids) {
    const kms = kmByReport.get(reportId) ?? [];
    if (kms.length === 0) continue;
    const attributed = splitShiftItemsForKm(itemsByReport.get(reportId) ?? [], kms.length);
    for (const s of kms) {
      const key = normalizeKmName(s.name);
      const cur = kmMap.get(key) ?? {
        shifts: 0,
        totalSalaryRub: 0,
        itemQty: new Map(),
      };
      cur.shifts += 1;
      cur.totalSalaryRub += s.salaryRub;
      for (const item of attributed) {
        const ikey = item.label.toLowerCase();
        const prev = cur.itemQty.get(ikey) ?? {
          label: item.label,
          qty: 0,
          priceRub: item.priceRub,
          amountRub: 0,
        };
        prev.qty += item.qty;
        prev.amountRub += item.amountRub;
        if (prev.priceRub == null && item.priceRub != null) prev.priceRub = item.priceRub;
        cur.itemQty.set(ikey, prev);
      }
      kmMap.set(key, cur);
    }
  }

  const itemMap = new Map<string, number>();
  let itemsTotal = 0;
  for (const item of items) {
    const key = item.name.trim();
    itemMap.set(key, (itemMap.get(key) ?? 0) + item.qty);
    itemsTotal += item.qty;
  }

  const wdMap = new Map<number, { shifts: number; cash: number; hookahCash: number }>();
  for (const w of WEEKDAY_ORDER) {
    wdMap.set(w, { shifts: 0, cash: 0, hookahCash: 0 });
  }

  let totalCashRub = 0;
  let totalHookahCount = 0;
  let totalHookahCashKopecks = 0;
  // Avg hookah price = Σ кальянная касса / Σ отданные кальяны (только смены с суммой).
  let pricedHookahCount = 0;
  let pricedHookahCashKopecks = 0;
  for (const r of rows) {
    totalCashRub += r.totalCashRub;
    totalHookahCount += r.hookahCount;
    totalHookahCashKopecks += r.hookahCashKopecks;
    if (r.hookahCashKopecks > 0 && r.hookahCount > 0) {
      pricedHookahCount += r.hookahCount;
      pricedHookahCashKopecks += r.hookahCashKopecks;
    }
    const wd = weekdayFromShiftDate(r.shiftDate);
    const bucket = wdMap.get(wd) ?? { shifts: 0, cash: 0, hookahCash: 0 };
    bucket.shifts += 1;
    bucket.cash += r.totalCashRub;
    bucket.hookahCash += r.hookahCashKopecks;
    wdMap.set(wd, bucket);
  }

  const km = [...kmMap.entries()]
    .map(([name, v]) => ({
      name,
      shifts: v.shifts,
      totalSalaryRub: v.totalSalaryRub,
      avgSalaryRub: Math.round(v.totalSalaryRub / Math.max(1, v.shifts)),
      items: finalizeKmSoldItems([...v.itemQty.values()]),
    }))
    .sort((a, b) => b.totalSalaryRub - a.totalSalaryRub);

  const itemRows = [...itemMap.entries()]
    .map(([name, qty]) => {
      const priceRub = menuPriceRub(name);
      const amountRub = menuAmountRub(name, qty);
      return {
        name,
        qty,
        share: itemsTotal > 0 ? qty / itemsTotal : 0,
        priceRub,
        amountRub,
      };
    })
    .sort((a, b) => b.qty - a.qty);
  const menuRevenueRub = itemRows.reduce((sum, row) => sum + row.amountRub, 0);

  const weekdays = WEEKDAY_ORDER.map((weekday) => {
    const b = wdMap.get(weekday)!;
    return {
      weekday,
      label: WEEKDAY_LABELS[weekday],
      shifts: b.shifts,
      avgCashRub: b.shifts ? Math.round(b.cash / b.shifts) : 0,
      totalCashRub: b.cash,
      avgHookahCashRub: b.shifts ? Math.round(b.hookahCash / b.shifts / 100) : 0,
    };
  });

  return {
    shiftCount: rows.length,
    totalCashRub,
    avgCashRub: Math.round(totalCashRub / rows.length),
    totalHookahCount,
    totalHookahCashKopecks,
    avgHookahCashRub:
      rows.length > 0 ? Math.round(totalHookahCashKopecks / rows.length / 100) : null,
    avgHookahPriceRub:
      pricedHookahCount > 0
        ? Math.round(pricedHookahCashKopecks / 100 / pricedHookahCount)
        : null,
    km,
    items: itemRows,
    menuRevenueRub,
    weekdays,
  };
}

/**
 * Personal KM reporting: salary + bowls/menu revenue for shifts they worked.
 * When several KM on a shift, each gets 100% of that shift’s sold bowls/items for reporting
 * (salary rules unchanged: 5500 each / 13% solo).
 */
export async function getKmPersonalStats(
  venueId: string,
  kmNameRaw: string,
  options: { month?: string | null } = {},
): Promise<KmPersonalStats> {
  const kmName = normalizeKmName(kmNameRaw);
  const month = parseMonthKey(options.month);
  const rows = await db().query.shiftReports.findMany({
    where: venueMonthWhere(venueId, month),
    orderBy: [desc(shiftReports.shiftDate), desc(shiftReports.createdAt)],
  });
  if (rows.length === 0) {
    return {
      name: kmName,
      shiftCount: 0,
      totalSalaryRub: 0,
      totalHookahs: 0,
      totalMenuAmountRub: 0,
      items: [],
      shifts: [],
    };
  }

  const ids = rows.map((r) => r.id);
  const [staff, items] = await Promise.all([
    db().query.shiftStaff.findMany({ where: inArray(shiftStaff.reportId, ids) }),
    db().query.shiftHookahItems.findMany({ where: inArray(shiftHookahItems.reportId, ids) }),
  ]);

  const staffByReport = new Map<string, typeof staff>();
  for (const s of staff) {
    const list = staffByReport.get(s.reportId) ?? [];
    list.push(s);
    staffByReport.set(s.reportId, list);
  }
  const itemsByReport = new Map<string, typeof items>();
  for (const item of items) {
    const list = itemsByReport.get(item.reportId) ?? [];
    list.push(item);
    itemsByReport.set(item.reportId, list);
  }

  const itemAgg = new Map<string, RawKmSold>();
  const shiftRows: KmPersonalStats["shifts"] = [];
  let totalSalaryRub = 0;
  let totalHookahs = 0;
  let totalMenuAmountRub = 0;

  for (const row of rows) {
    const reportStaff = staffByReport.get(row.id) ?? [];
    const kms = reportStaff.filter((s) => s.role === "km");
    const me = kms.find((s) => normalizeKmName(s.name) === kmName);
    if (!me) continue;

    const kmOnShift = Math.max(1, kms.length);
    const hookahShare = row.hookahCount;
    const splitItems = splitShiftItemsForKm(itemsByReport.get(row.id) ?? [], kmOnShift);
    let menuAmount = 0;
    for (const item of splitItems) {
      menuAmount += item.amountRub;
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

    const finalized = finalizeKmSoldItems(splitItems);
    totalSalaryRub += me.salaryRub;
    totalHookahs += hookahShare;
    totalMenuAmountRub += menuAmount;
    shiftRows.push({
      id: row.id,
      shiftDate: row.shiftDate,
      salaryRub: me.salaryRub,
      hookahShare,
      menuAmountRub: Math.round(menuAmount),
      kmOnShift,
      items: finalized.map((item) => ({
        label: item.label,
        qty: item.qty,
        priceRub: item.priceRub,
        amountRub: item.amountRub,
      })),
      topItems: finalized.slice(0, 3).map((item) => ({
        label: item.label,
        qty: item.qty,
      })),
    });
  }

  return {
    name: kmName,
    shiftCount: shiftRows.length,
    totalSalaryRub,
    totalHookahs: Math.round(totalHookahs * 10) / 10,
    totalMenuAmountRub: Math.round(totalMenuAmountRub),
    items: finalizeKmSoldItems([...itemAgg.values()]),
    shifts: shiftRows,
  };
}

/**
 * Re-parse every saved report from raw_text so KM salaries use hookah cash (13%),
 * not the whole register. Safe to run repeatedly.
 */
export async function reparseAllShiftReports(): Promise<{
  updated: number;
  skipped: number;
  errors: string[];
}> {
  const rows = await db().query.shiftReports.findMany();
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];
  for (const row of rows) {
    const parsed = parseShiftText(row.rawText);
    if (!parsed.ok) {
      skipped += 1;
      errors.push(`${row.id}: ${parsed.error}`);
      continue;
    }
    await db()
      .update(shiftReports)
      .set({
        shiftDate: parsed.data.shiftDate,
        totalCashRub: parsed.data.totalCashRub,
        points: parsed.data.points,
        adminName: parsed.data.adminName,
        hookahCount: parsed.data.hookahCount,
        hookahCashKopecks: parsed.data.hookahCashKopecks,
      })
      .where(eq(shiftReports.id, row.id));
    await writeStaffAndItems(row.id, parsed.data);
    updated += 1;
  }
  return { updated, skipped, errors };
}
