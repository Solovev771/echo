import { Suspense } from "react";
import { after } from "next/server";
import { StashBoot } from "@/components/stash/stash-boot";
import { StashShell, type ShellVenue } from "@/components/stash/stash-shell";
import { listVenuesForUser, requireUser } from "@/stash/access";
import { ensureStash } from "@/stash/ensure";

export default function WarehouseLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<StashBoot />}>
      <WarehouseFrame>{children}</WarehouseFrame>
    </Suspense>
  );
}

async function WarehouseFrame({ children }: { children: React.ReactNode }) {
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

  if (!user || shellVenues.length === 0) {
    return <div className="mx-auto min-h-dvh w-full max-w-lg px-4 pt-6 pb-10">{children}</div>;
  }

  return (
    <StashShell venues={shellVenues} user={{ name: user.name, role: user.role }}>
      {children}
    </StashShell>
  );
}
