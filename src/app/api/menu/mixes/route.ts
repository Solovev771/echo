import { desc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { NextResponse } from "next/server";
import { db } from "@/stash/db";
import { parseMixNotes } from "@/stash/mix-ai";
import { mixes } from "@/stash/schema";

/** Guest menu. Only mixes an admin has put on the menu. Never blocks the page if the shelf is down. */
export async function GET() {
  try {
    await connection();
    const rows = await db().query.mixes.findMany({
      where: eq(mixes.status, "menu"),
      orderBy: [desc(mixes.createdAt)],
      limit: 12,
      columns: {
        id: true,
        name: true,
        zone: true,
        character: true,
        profile: true,
        story: true,
        notes: true,
      },
    });
    const payload = {
      mixes: rows.map((row) => ({
        id: row.id,
        name: row.name,
        zone: row.zone,
        character: row.character,
        profile: row.profile,
        story: row.story,
        notes: parseMixNotes(row.notes).map((note) => ({
          name: note.name,
          ...(note.grams > 0 ? { grams: note.grams } : {}),
        })),
        fromShelf: true,
      })),
    };
    return NextResponse.json(payload, {
      headers: {
        // Short edge cache — home menu polls this; under load Turso RTT dominated TTFB.
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120",
      },
    });
  } catch {
    return NextResponse.json(
      { mixes: [] },
      {
        headers: {
          "Cache-Control": "public, s-maxage=10, stale-while-revalidate=60",
        },
      },
    );
  }
}
