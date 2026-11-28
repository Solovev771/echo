import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, apiVenue, jsonError, readBody } from "@/stash/api";
import { approveSupply, SupplyError } from "@/stash/supplies";

const schema = z.object({
  venueSlug: z.string().min(1),
  supplyId: z.string().min(1),
});

export async function POST(request: Request) {
  const auth = await apiUser("admin");
  if (!auth.ok) return auth.response;
  const body = await readBody(request, schema, "Проверьте поставку");
  if (!body.ok) return body.response;

  const venue = await apiVenue(auth.user, body.data.venueSlug);
  if (!venue) return jsonError("Нет доступа", 403);

  try {
    const result = await approveSupply({
      venueId: venue.id,
      supplyId: body.data.supplyId,
      admin: auth.user,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof SupplyError) return jsonError(err.message, err.status);
    throw err;
  }
}
