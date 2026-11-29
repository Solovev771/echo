import { connection } from "next/server";
import { NextResponse } from "next/server";
import { apiUser, apiVenue, jsonError } from "@/stash/api";
import { ensureStash } from "@/stash/ensure";
import { loadRunningLowSlice, type RunningLowKind } from "@/stash/stock-summary";

const PAGE = 20;

/** More rows for «Заканчивается» without shipping the full shelf in the first HTML. */
export async function GET(request: Request) {
  await connection();
  await ensureStash();
  const auth = await apiUser();
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const slug = url.searchParams.get("venue")?.trim() ?? "";
  const kind = url.searchParams.get("kind")?.trim() as RunningLowKind | null;
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? PAGE) || PAGE));

  if (!slug) return jsonError("Нужна точка", 400);
  if (kind !== "low" && kind !== "out") return jsonError("Нужен kind=low или out", 400);

  const venue = await apiVenue(auth.user, slug);
  if (!venue) return jsonError("Точка не найдена", 404);

  const page = await loadRunningLowSlice(venue.id, kind, limit, offset);
  return NextResponse.json({
    ok: true,
    kind,
    offset,
    limit,
    total: page.total,
    rows: page.rows,
  });
}
