import { connection } from "next/server";
import { NextResponse } from "next/server";
import { apiUser, jsonError } from "@/stash/api";
import { ensureStash } from "@/stash/ensure";
import { reparseAllShiftReports } from "@/stash/shifts";

export const maxDuration = 60;

/** Admin: re-parse every saved shift from raw_text (KM pay from hookah cash). */
export async function POST() {
  await connection();
  await ensureStash();
  const auth = await apiUser("admin");
  if (!auth.ok) return auth.response;
  try {
    const result = await reparseAllShiftReports();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[stash/shifts/reparse]", err instanceof Error ? err.message : err);
    return jsonError(err instanceof Error ? err.message : "Не удалось пересчитать", 500);
  }
}
