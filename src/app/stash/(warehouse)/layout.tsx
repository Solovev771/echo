import { after } from "next/server";
import { StashShell, type ShellVenue } from "@/components/stash/stash-shell";
import { listVenuesForUser, requireUser } from "@/stash/access";
import { ensureStash } from "@/stash/ensure";

export const dynamic = "force-dynamic";

export default async function WarehouseLayout({ children }: { children: React.ReactNode }) {
  await ensureStash();
  const user = await requireUser();
  const venues = user ? await listVenuesForUser(user) : [];
  // Skip attentionCounts here — that scan blocked every page. Counts live on home / low.
  if (venues.some((v) => v.mixAuto)) {
    after(async () => {
      const { runAutonomousMixes } = await import("@/stash/mix-ai");
      await runAutonomousMixes();
    });
  }

  const shellVenues: ShellVenue[] = venues.map((v) => ({
    slug: v.slug,
    name: v.name,
    address: v.address,
    attentionCount: 0,
  }));

  if (!user) {
    return <div className="mx-auto min-h-dvh w-full max-w-lg px-4 pt-6 pb-10">{children}</div>;
  }

  // Staff always get the shell (personal reporting), even before memberships settle.
  if (shellVenues.length === 0 && user.role !== "staff") {
    return <div className="mx-auto min-h-dvh w-full max-w-lg px-4 pt-6 pb-10">{children}</div>;
  }

  return (
    <StashShell venues={shellVenues} user={{ name: user.name, role: user.role }}>
      {children}
    </StashShell>
  );
}
