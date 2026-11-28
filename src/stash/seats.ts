import { raw } from "./db";

/** Staff seats on one point. The admin accounts do not take a seat. */
export const STAFF_PER_VENUE = 3;

/** How many staff already sit on each venue. Pass a user id to leave that person out of the count. */
export async function staffCounts(exceptUserId?: string) {
  const counts = new Map<string, number>();
  const result = await raw().execute({
    sql: `SELECT m.venue_id AS venue_id, COUNT(*) AS n
          FROM memberships m
          JOIN users u ON u.id = m.user_id
          WHERE u.role != 'admin' ${exceptUserId ? "AND m.user_id != ?" : ""}
          GROUP BY m.venue_id`,
    args: exceptUserId ? [exceptUserId] : [],
  });
  for (const row of result.rows) {
    counts.set(String(row.venue_id), Number(row.n ?? 0));
  }
  return counts;
}

/** Null when every listed venue still has a free staff seat. */
export async function seatBlock(venueIds: string[], exceptUserId?: string): Promise<string | null> {
  if (venueIds.length === 0) return null;
  const counts = await staffCounts(exceptUserId);
  for (const venueId of venueIds) {
    if ((counts.get(venueId) ?? 0) >= STAFF_PER_VENUE) {
      return `На этой точке уже ${STAFF_PER_VENUE} человека. Освободите место в «Сотрудниках».`;
    }
  }
  return null;
}
