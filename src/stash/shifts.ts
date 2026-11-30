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
  kmNames: string[];
};

export async function listShiftReports(venueId: string, limit = 60): Promise<ShiftListRow[]> {
  const rows = await db().query.shiftReports.findMany({
    where: eq(shiftReports.venueId, venueId),
    orderBy: [desc(shiftReports.shiftDate), desc(shiftReports.createdAt)],
    limit,
  });
  if (rows.length === 0) return [];
  const staff = await db().query.shiftStaff.findMany({
    where: inArray(
      shiftStaff.reportId,
      rows.map((r) => r.id),
    ),
  });
  const byReport = new Map<string, string[]>();
  for (const s of staff) {
    if (s.role !== "km") continue;
    const list = byReport.get(s.reportId) ?? [];
    list.push(s.name);
    byReport.set(s.reportId, list);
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
    kmNames: byReport.get(r.id) ?? [],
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
  return reportId;
}
