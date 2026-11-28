import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getSession, type SessionUser } from "./auth";
import { raw } from "./db";
import { ensureStash } from "./ensure";

export type VenueRow = {
  id: string;
  slug: string;
  name: string;
  address: string;
  lowGrams: number;
  mixAuto: number;
  mixPublish: number;
};

/** Session JWT already carries id/name/role — skip an extra users-table RTT every page. */
export const requireUser = cache(async function requireUser() {
  await connection();
  return getSession();
});

export async function requireAdmin() {
  const user = await requireUser();
  if (!user || user.role !== "admin") return null;
  return user;
}

function mapVenue(row: Record<string, unknown>): VenueRow {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    address: String(row.address),
    lowGrams: Number(row.low_grams ?? 50),
    mixAuto: Number(row.mix_auto ?? 0),
    mixPublish: Number(row.mix_publish ?? 0),
  };
}

/** Admin: all venues. Staff: one JOIN (memberships → venues), not two round-trips. */
export const listVenuesForUser = cache(async function listVenuesForUser(
  user: SessionUser,
): Promise<VenueRow[]> {
  await ensureStash();
  if (user.role === "admin") {
    const result = await raw().execute(
      "SELECT id, slug, name, address, low_grams, mix_auto, mix_publish FROM venues ORDER BY name",
    );
    return result.rows.map((row) => mapVenue(row as Record<string, unknown>));
  }
  const result = await raw().execute({
    sql: `SELECT v.id, v.slug, v.name, v.address, v.low_grams, v.mix_auto, v.mix_publish
          FROM venues v
          INNER JOIN memberships m ON m.venue_id = v.id
          WHERE m.user_id = ?
          ORDER BY v.name`,
    args: [user.id],
  });
  return result.rows.map((row) => mapVenue(row as Record<string, unknown>));
});

export const getVenueBySlug = cache(async function getVenueBySlug(slug: string) {
  const user = await requireUser();
  if (!user) return null;
  const venues = await listVenuesForUser(user);
  return venues.find((v) => v.slug === slug) ?? null;
});

/** Access check + venue in one path: reuse the per-request venue list (no second membership query). */
export async function requireVenueAccess(slug: string) {
  const user = await requireUser();
  if (!user) redirect("/stash/login");
  const venues = await listVenuesForUser(user);
  const venue = venues.find((v) => v.slug === slug);
  if (!venue) redirect("/stash");
  return { user, venue };
}

export async function canAccessVenue(user: SessionUser, venueId: string) {
  if (user.role === "admin") return true;
  const venues = await listVenuesForUser(user);
  return venues.some((v) => v.id === venueId);
}
