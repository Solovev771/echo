import { inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { apiUser, apiVenue, jsonError, readBody } from "@/stash/api";
import { db } from "@/stash/db";
import { applyStockChange } from "@/stash/movements";
import { flavors } from "@/stash/schema";

const MAX_GRAMS = 100_000;
const MAX_ROWS = 500;
const PARALLEL = 8;

const schema = z.object({
  venueSlug: z.string().min(1),
  note: z.string().trim().max(200).optional(),
  counts: z
    .array(
      z.object({
        flavorId: z.string().min(1),
        grams: z.number().int().min(0).max(MAX_GRAMS),
      }),
    )
    .min(1)
    .max(MAX_ROWS),
});

/** Saves a whole shelf count at once; each position is journalled as «Инвентаризация». */
export async function POST(request: Request) {
  const auth = await apiUser();
  if (!auth.ok) return auth.response;
  const body = await readBody(request, schema, "Нет позиций для сохранения");
  if (!body.ok) return body.response;
  const { venueSlug, counts, note } = body.data;

  const venue = await apiVenue(auth.user, venueSlug);
  if (!venue) return jsonError("Нет доступа", 403);

  const unique = new Map(counts.map((c) => [c.flavorId, c.grams]));
  const rows = await db().query.flavors.findMany({
    where: inArray(flavors.id, [...unique.keys()]),
  });

  const saved: Record<string, number> = {};
  for (let i = 0; i < rows.length; i += PARALLEL) {
    const chunk = rows.slice(i, i + PARALLEL);
    const results = await Promise.all(
      chunk.map((flavor) =>
        applyStockChange({
          venueId: venue.id,
          flavor,
          user: auth.user,
          setGrams: unique.get(flavor.id) ?? 0,
          note: note || "Инвентаризация",
        }),
      ),
    );
    chunk.forEach((flavor, index) => {
      saved[flavor.id] = results[index].after;
    });
  }

  return NextResponse.json({ ok: true, saved });
}
