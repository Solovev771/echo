import { NextResponse } from "next/server";
import { apiUser, apiVenue, jsonError } from "@/stash/api";
import {
  formatOrderListText,
  loadOrderList,
  orderListFileName,
} from "@/stash/order-list";

export async function GET(request: Request) {
  const auth = await apiUser();
  if (!auth.ok) return auth.response;

  const venueSlug = new URL(request.url).searchParams.get("venue")?.trim() ?? "";
  if (!venueSlug) return jsonError("Укажите точку", 400);

  const venue = await apiVenue(auth.user, venueSlug);
  if (!venue) return jsonError("Нет доступа", 403);

  const list = await loadOrderList(venue.id, venue.name);
  const text = formatOrderListText(list);
  const filename = orderListFileName(venueSlug);

  return new NextResponse(text, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
