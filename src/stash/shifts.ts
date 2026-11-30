import { desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { id } from "./ids";
import { parseShiftText, type ParsedShift } from "./shift-parse";
import { shiftHookahItems, shiftReports, shiftStaff } from "./schema";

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

export async function listShiftReports(venueId: string, limit = 60): Promise<ShiftListRow[]> {
  const rows = await db().query.shiftReports.findMany({
    where: eq(shiftReports.venueId, venueId),
    orderBy: [desc(shiftReports.shiftDate), desc(shiftReports.createdAt)],
    limit,
  });
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [staff, items] = await Promise.all([
    db().query.shiftStaff.findMany({ where: inArray(shiftStaff.reportId, ids) }),
    db().query.shiftHookahItems.findMany({ where: inArray(shiftHookahItems.reportId, ids) }),
  ]);
  const kmByReport = new Map<string, Array<{ name: string; salaryRub: number }>>();
  for (const s of staff) {
    if (s.role !== "km") continue;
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
    items: itemsByReport.get(r.id) ?? [],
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
