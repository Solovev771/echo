import { asc } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BackupCard } from "@/components/stash/backup-card";
import { TeamManager, type TeamMember } from "@/components/stash/team-manager";
import { listVenuesForUser, requireUser } from "@/stash/access";
import { isEnvAdmin } from "@/stash/admins";
import { listBackups } from "@/stash/backup";
import { db } from "@/stash/db";
import { users } from "@/stash/schema";
import { STAFF_PER_VENUE, staffCounts } from "@/stash/seats";
import { shortVenueName } from "@/stash/stock-level";

const joinedFmt = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function TeamPage() {
  const user = await requireUser();
  if (!user) redirect("/stash/login");
  if (user.role !== "admin") redirect("/stash");

  const [userRows, memberRows, venueRows, counts, backups] = await Promise.all([
    db().query.users.findMany({ orderBy: [asc(users.createdAt)] }),
    db().query.memberships.findMany(),
    listVenuesForUser(user),
    staffCounts(),
    listBackups(),
  ]);

  const members: TeamMember[] = userRows
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isSelf: u.id === user.id,
      protected: isEnvAdmin(u.email),
      venueIds: memberRows.filter((m) => m.userId === u.id).map((m) => m.venueId),
      joined: joinedFmt.format(u.createdAt),
    }))
    .sort((a, b) => (a.role === b.role ? 0 : a.role === "admin" ? -1 : 1));

  return (
    <div className="space-y-5 md:space-y-6">
      <header>
        <Link
          href="/stash"
          className="-ml-2 mb-2 flex h-9 w-fit items-center gap-1.5 rounded-lg px-2 text-sm text-[var(--aura-muted)] transition hover:text-[var(--aura-white)] md:hidden"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Точки
        </Link>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">HookahPlace Aura</p>
        <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Сотрудники</h1>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Вы раздаёте права: каждому сотруднику — одна точка (Медведково или Королёв). Чужую он не
          увидит. На точке три места. Журнал показывает, кто менял остатки.
        </p>
      </header>
      <BackupCard initial={backups} />
      <TeamManager
        members={members}
        venues={venueRows.map((v) => ({
          id: v.id,
          name: shortVenueName(v.name),
          slug: v.slug,
          taken: counts.get(v.id) ?? 0,
          limit: STAFF_PER_VENUE,
        }))}
      />
    </div>
  );
}
