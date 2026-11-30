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

  const url = new URL(request.url);
  const venueSlug = url.searchParams.get("venue")?.trim() ?? "";
  const brandId = url.searchParams.get("brand")?.trim() || undefined;
  if (!venueSlug) return jsonError("Укажите точку", 400);

  const venue = await apiVenue(auth.user, venueSlug);
  if (!venue) return jsonError("Нет доступа", 403);

  const list = await loadOrderList(venue.id, venue.name, brandId);
  const brandTitle =
    brandId && list.brands.length === 1
      ? list.brands[0].brandName
      : brandId
        ? list.brands[0]?.brandName
        : undefined;
  const text = formatOrderListText({ ...list, brandTitle });
  const filename = orderListFileName(
    venueSlug,
    new Date(),
    brandTitle?.toLowerCase().replace(/\s+/g, "-"),
  );

  return new NextResponse(text, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
