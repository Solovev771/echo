import { notFound } from "next/navigation";
import { BarChart3, ClipboardPen } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import {
  formatRub,
  formatShiftDate,
  kmNameFromStaffSlug,
  kmStaffSlug,
} from "@/stash/shift-parse";
import {
  formatMonthLabel,
  formatSharePct,
  loadKmStaffPage,
} from "@/stash/shifts";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { ShiftMonthTabs } from "@/components/stash/shift-month-tabs";

export const dynamic = "force-dynamic";

function money(n: number) {
  return formatRub(Math.round(n));
}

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
  const avgSalaryRub =
    stats.shiftCount > 0 ? Math.round(stats.totalSalaryRub / stats.shiftCount) : 0;
  const monthQ = `month=${encodeURIComponent(month)}`;
  const maxItemQty = Math.max(...stats.items.map((i) => i.qty), 1);

  return (
    <div className="w-full max-w-5xl space-y-4 md:space-y-5">
      <header className="space-y-2">
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <p className="text-sm">
          <HardNavLink
            href={`/stash/${slug}/shifts/stats?${monthQ}`}
            className="stash-hit inline-flex min-h-10 items-center rounded-lg px-1 text-[var(--aura-muted)] hover:text-[#f0a65a]"
          >
            ← Зарплата Км · статистика
          </HardNavLink>
        </p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold md:text-3xl">Отчёт · {stats.name}</h1>
            <p className="mt-1 max-w-2xl text-sm text-[var(--aura-muted)]">
              Смены, ЗП и что продал за {monthLabel.toLowerCase()}. На смене с несколькими Км —
              полные позиции смены каждому; % — доля в его чашах.
            </p>
          </div>
          <HardNavLink
            href={`/stash/${slug}/shifts?${monthQ}`}
            className="stash-hit inline-flex h-11 min-w-[7.5rem] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm md:h-10"
          >
            <ClipboardPen className="size-3.5" aria-hidden />
            К сменам
          </HardNavLink>
        </div>
      </header>

      <div className="sticky top-14 z-20 -mx-4 border-b border-white/8 bg-[#0b0b0b]/92 px-4 py-2 backdrop-blur md:top-0 md:mx-0 md:rounded-xl md:border md:border-white/10 md:px-3">
        <ShiftMonthTabs
          tabs={monthTabs}
          active={month}
          basePath={`/stash/${slug}/shifts/staff/${kmStaffSlug(stats.name)}`}
        />
      </div>

      {stats.shiftCount === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#121110]/85 px-6 py-10 text-center">
          <BarChart3 className="size-9 text-[var(--aura-muted)]" aria-hidden />
          <p className="font-semibold">Нет смен у {stats.name}</p>
          <p className="max-w-xs text-sm text-[var(--aura-muted)]">
            В {monthLabel.toLowerCase()} этот Км не попал в отчёты — смените месяц или сохраните
            смену с его именем.
          </p>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <Tile label="Смен" value={String(stats.shiftCount)} />
            <Tile label="ЗП всего" value={money(stats.totalSalaryRub)} accent />
            <Tile label="Ср. за смену" value={money(avgSalaryRub)} accent />
            <Tile label="Кальянов" value={String(stats.totalHookahs)} />
            <Tile label="Сумма по меню" value={money(stats.totalMenuAmountRub)} />
          </section>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-5">
            <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-3 py-2.5 sm:px-4">
                <h2 className="text-sm font-semibold">Что продал</h2>
                <p className="text-[11px] text-[var(--aura-muted)]">
                  {stats.items.length} поз · % от чаш Км
                </p>
              </div>
              {stats.items.length === 0 ? (
                <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Позиций нет</p>
              ) : (
                <ul className="grid sm:grid-cols-2 xl:grid-cols-3">
                  {stats.items.map((item) => (
                    <li
                      key={item.label}
                      className="border-b border-white/6 px-3 py-2 sm:px-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium leading-snug">
                            {item.label}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-[var(--aura-muted)]">
                            {item.qty} шт · {formatSharePct(item.share)}
                            {item.priceRub != null
                              ? ` · ${money(item.priceRub)}`
                              : " · нет в меню"}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-[#f0a65a]">
                          {money(item.amountRub)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/8">
                        <div
                          className="h-full rounded-full bg-[#f0a65a]/75"
                          style={{
                            width: `${Math.max(4, (item.qty / maxItemQty) * 100)}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-white/8 px-3 py-2 text-[11px] text-[var(--aura-muted)] sm:px-4">
                На смене с несколькими Км каждому считаются полные позиции смены. % — доля в чашах
                этого Км за месяц.
              </p>
            </section>

            <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
              <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-3 py-2.5 sm:px-4">
                <h2 className="text-sm font-semibold">По сменам</h2>
                <p className="text-[11px] text-[var(--aura-muted)]">{stats.shifts.length} см</p>
              </div>
              <ul className="divide-y divide-white/6 text-sm">
                {stats.shifts.map((s) => (
                  <li key={s.id} className="px-3 py-2.5 sm:px-4">
                    <div className="flex items-center justify-between gap-3">
                      <HardNavLink
                        href={`/stash/${slug}/shifts/${s.id}`}
                        className="stash-hit -mx-1 min-h-10 rounded-lg px-1 font-medium hover:text-[#f0a65a]"
                      >
                        {formatShiftDate(s.shiftDate)}
                      </HardNavLink>
                      <span className="font-semibold tabular-nums text-[#f0a65a]">
                        {money(s.salaryRub)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--aura-muted)]">
                      {s.hookahShare} кал · меню {money(s.menuAmountRub)}
                      {s.kmOnShift > 1 ? ` · в смене ${s.kmOnShift} Км` : ""}
                    </p>
                    {s.topItems.length > 0 ? (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--aura-muted)]">
                        {s.topItems.map((item) => `${item.label} ${item.qty}`).join(" · ")}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Tile({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#121110]/85 px-2.5 py-2.5 sm:px-3">
      <p className="text-[11px] leading-tight text-[var(--aura-muted)]">{label}</p>
      <p
        className={`mt-1 text-base font-semibold tabular-nums sm:text-lg ${
          accent ? "text-[#f0a65a]" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}
