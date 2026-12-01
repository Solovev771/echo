import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, apiVenue, jsonError, readBody } from "@/stash/api";
import { parseShiftText } from "@/stash/shift-parse";
import {
  createShiftReport,
  deleteShiftReport,
  listShiftReports,
  updateShiftReport,
} from "@/stash/shifts";

export const maxDuration = 30;

const postSchema = z.object({
  venueSlug: z.string().trim().min(1).max(40),
  text: z.string().trim().min(10).max(20_000),
});

const patchSchema = z.object({
  venueSlug: z.string().trim().min(1).max(40),
  reportId: z.string().trim().min(1).max(80),
  text: z.string().trim().min(10).max(20_000),
});

const deleteSchema = z.object({
  venueSlug: z.string().trim().min(1).max(40),
  reportId: z.string().trim().min(1).max(80),
});

export async function GET(request: Request) {
  const auth = await apiUser();
  if (!auth.ok) return auth.response;
  const slug = new URL(request.url).searchParams.get("venue")?.trim() ?? "";
  if (!slug) return jsonError("Укажите точку", 400);
  const venue = await apiVenue(auth.user, slug);
  if (!venue) return jsonError("Точка не найдена", 404);
  const rows = await listShiftReports(venue.id);
  return NextResponse.json({ ok: true, rows });
}

export async function POST(request: Request) {
  const auth = await apiUser();
  if (!auth.ok) return auth.response;
  const body = await readBody(request, postSchema, "Проверьте текст отчёта");
  if (!body.ok) return body.response;
  const venue = await apiVenue(auth.user, body.data.venueSlug);
  if (!venue) return jsonError("Точка не найдена", 404);

  const parsed = parseShiftText(body.data.text);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  try {
    const reportId = await createShiftReport({
      venueId: venue.id,
      userId: auth.user.id,
      userName: auth.user.name,
      text: body.data.text,
      parsed: parsed.data,
    });
    return NextResponse.json({ ok: true, id: reportId, parsed: parsed.data });
  } catch (err) {
    console.error("[stash/shifts]", err instanceof Error ? err.message : err);
    return jsonError(err instanceof Error ? err.message : "Не удалось сохранить смену", 500);
  }
}

export async function PATCH(request: Request) {
  const auth = await apiUser();
  if (!auth.ok) return auth.response;
  const body = await readBody(request, patchSchema, "Проверьте текст отчёта");
  if (!body.ok) return body.response;
  const venue = await apiVenue(auth.user, body.data.venueSlug);
  if (!venue) return jsonError("Точка не найдена", 404);

  const parsed = parseShiftText(body.data.text);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  try {
    const reportId = await updateShiftReport({
      reportId: body.data.reportId,
      venueId: venue.id,
      text: body.data.text,
      parsed: parsed.data,
    });
    return NextResponse.json({ ok: true, id: reportId, parsed: parsed.data });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Не удалось обновить смену";
    console.error("[stash/shifts PATCH]", message);
    const status = message.includes("не найден") ? 404 : 500;
    return jsonError(message, status);
  }
}

export async function DELETE(request: Request) {
  const auth = await apiUser("admin");
  if (!auth.ok) return auth.response;
  const body = await readBody(request, deleteSchema, "Укажите отчёт");
  if (!body.ok) return body.response;
  const venue = await apiVenue(auth.user, body.data.venueSlug);
  if (!venue) return jsonError("Точка не найдена", 404);

  try {
    const reportId = await deleteShiftReport(body.data.reportId, venue.id);
    return NextResponse.json({ ok: true, id: reportId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Не удалось удалить отчёт";
    console.error("[stash/shifts DELETE]", message);
    const status = message.includes("не найден") ? 404 : 500;
    return jsonError(message, status);
  }
}
