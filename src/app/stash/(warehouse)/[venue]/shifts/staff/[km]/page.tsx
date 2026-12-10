import { notFound } from "next/navigation";
import { ClipboardPen } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import { kmNameFromStaffSlug, kmStaffSlug } from "@/stash/shift-parse";
import { formatMonthLabel, loadKmStaffPage } from "@/stash/shifts";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { KmDayPanel } from "@/components/stash/km-day-panel";
import { ShiftMonthTabs } from "@/components/stash/shift-month-tabs";

export const dynamic = "force-dynamic";

export default async function KmStaffReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ venue: string; km: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const [{ venue: slug, km: kmParam }, { month: monthParam }] = await Promise.all([
    params,
    searchParams,
  ]);
  const { venue } = await requireVenueAccess(slug);
  const kmName = kmNameFromStaffSlug(kmParam);
  if (!kmName) notFound();

  const { tabs: monthTabs, month, stats } = await loadKmStaffPage(
    venue.id,
    kmName,
    monthParam,
  );
  const monthLabel = formatMonthLabel(month);
  const monthQ = `month=${encodeURIComponent(month)}`;

  return (
    <div className="w-full space-y-3 md:space-y-5">
      <header className="space-y-1.5">
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <p className="text-sm">
          <HardNavLink
            href={`/stash/${slug}/shifts/stats?${monthQ}`}
            className="stash-hit inline-flex min-h-10 items-center rounded-lg px-1 text-[var(--aura-muted)] hover:text-[#f0a65a]"
          >
            <span className="md:hidden">← Зарплата Км</span>
            <span className="hidden md:inline">← Зарплата Км · статистика</span>
          </HardNavLink>
        </p>
        <div className="flex flex-wrap items-end justify-between gap-2 md:gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold leading-tight sm:text-2xl md:text-3xl">
              Отчёт · {stats.name}
            </h1>
            <p className="mt-0.5 hidden max-w-3xl text-sm text-[var(--aura-muted)] md:block">
              Календарь дней, ЗП и продажи за {monthLabel.toLowerCase()}. На смене с несколькими Км —
              полные позиции смены каждому; % — доля в его чашах.
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--aura-muted)] md:hidden">
              {monthLabel} · календарь, ЗП, продажи
            </p>
          </div>
          <HardNavLink
            href={`/stash/${slug}/shifts?${monthQ}`}
            className="stash-hit inline-flex h-11 min-w-[7rem] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm md:h-10"
          >
            <ClipboardPen className="size-3.5" aria-hidden />
            К сменам
          </HardNavLink>
        </div>
      </header>

      <div className="sticky top-14 z-20 -mx-4 border-b border-white/8 bg-[#0b0b0b]/92 px-4 py-1.5 backdrop-blur md:top-0 md:mx-0 md:rounded-xl md:border md:border-white/10 md:px-3 md:py-2">
        <ShiftMonthTabs
          tabs={monthTabs}
          active={month}
          basePath={`/stash/${slug}/shifts/staff/${kmStaffSlug(stats.name)}`}
        />
      </div>

      <KmDayPanel
        month={month}
        monthLabel={monthLabel}
        shifts={stats.shifts}
        variant="admin"
        personName={stats.name}
        shiftHref={(id) => `/stash/${slug}/shifts/${id}`}
      />
    </div>
  );
}
