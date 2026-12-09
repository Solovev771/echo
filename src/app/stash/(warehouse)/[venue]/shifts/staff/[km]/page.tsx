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

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <p className="mt-2 text-sm">
          <HardNavLink
            href={`/stash/${slug}/shifts/stats?${monthQ}`}
            className="text-[var(--aura-muted)] hover:text-[#f0a65a]"
          >
            ← Зарплата Км · статистика
          </HardNavLink>
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Отчёт · {stats.name}</h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              Смены, ЗП и что продал за {monthLabel.toLowerCase()}. На смене вдвоём каждому
              считаются полные позиции смены; % — доля в его чашах.
            </p>
          </div>
          <HardNavLink
            href={`/stash/${slug}/shifts?${monthQ}`}
            className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm"
          >
            <ClipboardPen className="size-3.5" aria-hidden />
            К сменам
          </HardNavLink>
        </div>
      </header>

      <ShiftMonthTabs
        tabs={monthTabs}
        active={month}
        basePath={`/stash/${slug}/shifts/staff/${kmStaffSlug(stats.name)}`}
      />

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
          <section className="grid grid-cols-2 gap-3">
            <Tile label="Смен" value={String(stats.shiftCount)} />
            <Tile label="ЗП всего" value={money(stats.totalSalaryRub)} accent />
            <Tile label="Ср. за смену" value={money(avgSalaryRub)} accent />
            <Tile label="Кальянов" value={String(stats.totalHookahs)} />
            <Tile label="Сумма по меню" value={money(stats.totalMenuAmountRub)} />
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">
              Что продал
            </h2>
            {stats.items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Позиций нет</p>
            ) : (
              <ul className="divide-y divide-white/6 text-sm">
                {stats.items.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{item.label}</span>
                      <span className="block text-[11px] text-[var(--aura-muted)]">
                        {item.qty} шт · {formatSharePct(item.share)}
                        {item.priceRub != null
                          ? ` · ${money(item.priceRub)}/шт`
                          : " · цена не в меню"}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-[#f0a65a]">
                      {money(item.amountRub)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-white/8 px-4 py-2.5 text-[11px] text-[var(--aura-muted)]">
              % — доля позиции в продажах этого Км за месяц (сумма по его чашам = 100%).
            </p>
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">По сменам</h2>
            <ul className="divide-y divide-white/6 text-sm">
              {stats.shifts.map((s) => (
                <li key={s.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <HardNavLink
                      href={`/stash/${slug}/shifts/${s.id}`}
                      className="font-medium hover:text-[#f0a65a]"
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
                    <p className="mt-0.5 text-[11px] text-[var(--aura-muted)]">
                      {s.topItems.map((item) => `${item.label} ${item.qty}`).join(" · ")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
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
    <div className="rounded-2xl border border-white/10 bg-[#121110]/85 px-3 py-3">
      <p className="text-[11px] text-[var(--aura-muted)]">{label}</p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${accent ? "text-[#f0a65a]" : ""}`}>
        {value}
      </p>
    </div>
  );
}
