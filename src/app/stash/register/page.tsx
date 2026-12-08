import { RegisterForm } from "@/components/stash/register-form";
import { db } from "@/stash/db";
import { ensureStash } from "@/stash/ensure";
import { STAFF_PER_VENUE, staffCounts } from "@/stash/seats";

export const dynamic = "force-dynamic";

export default async function StashRegisterPage() {
  // Read path: schema only — skip bcrypt admin sync (once-per-process still runs on login).
  await ensureStash({ syncAccounts: false });
  const [venueRows, counts] = await Promise.all([db().query.venues.findMany(), staffCounts()]);
  const venues = venueRows.map((venue) => {
    const taken = counts.get(venue.id) ?? 0;
    return {
      slug: venue.slug,
      name: venue.name,
      address: venue.address,
      taken,
      open: taken < STAFF_PER_VENUE,
    };
  });
  return <RegisterForm venues={venues} limit={STAFF_PER_VENUE} />;
}
