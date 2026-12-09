import { BarChart3, ClipboardPen } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import {
  formatKopecksAsRub,
  formatRub,
} from "@/stash/shift-parse";
import { formatMonthLabel, formatSharePct, loadShiftStatsPage } from "@/stash/shifts";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { KmStaffReportButton } from "@/components/stash/km-staff-report-button";
import { ShiftMonthTabs } from "@/components/stash/shift-month-tabs";

export const dynamic = "force-dynamic";

function money(n: number) {
  return formatRub(Math.round(n));
}

function pct(share: number) {
  return formatSharePct(share);
}

const WEEKDAY_SHORT: Record<string, string> = {
  понедельник: "пн",
  вторник: "вт",
  среда: "ср",
  четверг: "чт",
  пятница: "пт",
  суббота: "сб",
  воскресенье: "вс",
};

export default async function ShiftStatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ venue: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const [{ venue: slug }, { month: monthParam }] = await Promise.all([params, searchParams]);
  const { venue } = await requireVenueAccess(slug);
  const { tabs: monthTabs, month, stats } = await loadShiftStatsPage(venue.id, monthParam);
  const monthLabel = formatMonthLabel(month);
  const maxWeekCash = Math.max(...stats.weekdays.map((w) => w.avgCashRub), 1);
  const maxItemQty = Math.max(...stats.items.map((i) => i.qty), 1);

  return (
    <div className="w-full space-y-3 md:space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold leading-tight sm:text-2xl md:text-3xl">
              Статистика смен
            </h1>
            <p className="mt-0.5 text-[12px] text-[var(--aura-muted)] sm:text-sm">
              {monthLabel}
            </p>
          </div>
          <HardNavLink
            href={`/stash/${slug}/shifts?month=${encodeURIComponent(month)}`}
            className="stash-hit inline-flex h-11 min-w-[7rem] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm md:h-10"
          >
            <ClipboardPen className="size-3.5" aria-hidden />
            К отчётам
          </HardNavLink>
        </div>
      </header>

      <div className="sticky top-14 z-20 -mx-4 border-b border-white/8 bg-[#0b0b0b]/92 px-4 py-1.5 backdrop-blur md:top-0 md:mx-0 md:rounded-xl md:border md:border-white/10 md:px-3 md:py-2">
        <ShiftMonthTabs
          tabs={monthTabs}
          active={month}
          basePath={`/stash/${slug}/shifts/stats`}
        />
      </div>

      {stats.shiftCount === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#121110]/85 px-6 py-10 text-center">
          <BarChart3 className="size-9 text-[var(--aura-muted)]" aria-hidden />
          <p className="font-semibold">В {monthLabel.toLowerCase()} нечего считать</p>
          <p className="max-w-xs text-sm text-[var(--aura-muted)]">
            Сохраните хотя бы одну смену в этом месяце — здесь появятся ЗП, позиции и средние.
          </p>
          <HardNavLink
            href={`/stash/${slug}/shifts?month=${encodeURIComponent(month)}`}
            className="mt-2 text-sm text-[#f0a65a] hover:underline"
          >
            Добавить отчёт
          </HardNavLink>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-3 gap-1.5 sm:grid-cols-3 md:grid-cols-6 md:gap-2">
            <StatTile label="Смен" value={String(stats.shiftCount)} />
            <StatTile label="Ср. касса" value={money(stats.avgCashRub)} accent />
            <StatTile
              label="Ср. кальян."
              value={stats.avgHookahCashRub == null ? "—" : money(stats.avgHookahCashRub)}
              accent
            />
            <StatTile
              label="Ср. цена"
              value={stats.avgHookahPriceRub == null ? "—" : money(stats.avgHookahPriceRub)}
            />
            <StatTile
              label="Кальянов"
              value={stats.totalHookahCount.toLocaleString("ru-RU")}
            />
            <StatTile
              label="Кал. касса"
              value={formatKopecksAsRub(stats.totalHookahCashKopecks)}
            />
          </section>

          <p className="hidden text-xs text-[var(--aura-muted)] sm:block">
            Сумма касс {money(stats.totalCashRub)}. Ср. кальянная касса = сумма «Итого кальяны» ÷
            число смен
            {stats.avgHookahCashRub != null ? ` → ${money(stats.avgHookahCashRub)}` : ""}. Ср. цена
            кальяна = кальянная касса ÷ отданные кальяны
            {stats.avgHookahPriceRub != null ? ` → ${money(stats.avgHookahPriceRub)}` : ""}.
          </p>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-2.5 py-2 text-sm font-semibold sm:px-4 sm:py-3">
              Зарплата Км
            </h2>
            {stats.km.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Нет данных по мастерам</p>
            ) : (
              <ul className="grid grid-cols-1 gap-1.5 px-2 py-2 sm:grid-cols-2 sm:gap-2 sm:px-3 sm:py-3 xl:grid-cols-3">
                {stats.km.map((k) => (
                  <li key={k.name} className="min-w-0">
                    <KmStaffReportButton
                      venueSlug={slug}
                      name={k.name}
                      salaryLabel={money(k.totalSalaryRub)}
                      subtitle={`${k.shifts} ${
                        k.shifts === 1 ? "смена" : k.shifts < 5 ? "смены" : "смен"
                      } · ср. ${money(k.avgSalaryRub)}`}
                      month={month}
                    />
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-white/8 px-2.5 py-1.5 text-[10px] text-[var(--aura-muted)] sm:px-4 sm:py-2.5 sm:text-[11px]">
              «Отчёт» — смены, ЗП и продажи Км. Несколько Км на смене — полные позиции каждому.
            </p>
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-2.5 py-2 text-sm font-semibold sm:px-4 sm:py-3">
              Отданные позиции
            </h2>
            {stats.items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Позиций в отчётах нет</p>
            ) : (
              <>
                <ul className="grid grid-cols-2 text-sm md:grid-cols-3 2xl:grid-cols-4">
                  {stats.items.map((item) => (
                    <li
                      key={item.name}
                      className="min-w-0 border-b border-r border-white/6 px-2 py-1.5 sm:px-3 sm:py-2"
                    >
                      <div className="mb-1 flex items-start justify-between gap-1.5">
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium sm:text-sm">
                            {item.name}
                          </span>
                          <span className="block text-[10px] text-[var(--aura-muted)] sm:text-[11px]">
                            {item.qty} · {pct(item.share)}
                            {item.priceRub != null ? ` · ${money(item.priceRub)}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap tabular-nums font-medium text-[#f0a65a]">
                          {item.amountRub > 0 ? money(item.amountRub) : "—"}
                        </span>
                      </div>
                      <div className="h-0.5 overflow-hidden rounded-full bg-white/8 sm:h-1">
                        <div
                          className="h-full rounded-full bg-[#f0a65a]/80"
                          style={{ width: `${Math.max(4, (item.qty / maxItemQty) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
                {stats.menuRevenueRub > 0 ? (
                  <p className="border-t border-white/8 px-2.5 py-1.5 text-[10px] text-[var(--aura-muted)] sm:px-4 sm:py-2.5 sm:text-[11px]">
                    Меню: {money(stats.menuRevenueRub)}. Классика 2400 · 10% 2160 · 15% 1920 · 20%
                    1936 · 30% 1680 · эл. 2400 · грейпфрут 3100 · chef 2600 · cigar/perfume 3000 ·
                    Deus 4000
                  </p>
                ) : null}
              </>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-2.5 py-2 text-sm font-semibold sm:px-4 sm:py-3">
              Касса по дням недели
            </h2>
            <p className="hidden border-b border-white/6 px-4 py-2 text-[11px] text-[var(--aura-muted)] sm:block">
              Средняя общая касса за смены в этот день · сколько смен учтено
            </p>
            <ul className="grid grid-cols-2 text-sm md:grid-cols-3 xl:grid-cols-7">
              {stats.weekdays.map((w) => (
                <li
                  key={w.weekday}
                  className="min-w-0 border-b border-r border-white/6 px-2 py-1.5 sm:px-3 sm:py-2.5"
                >
                  <div className="mb-1 flex flex-col gap-0.5 xl:gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate capitalize text-[13px] sm:text-sm">
                        <span className="xl:hidden">{w.label}</span>
                        <span className="hidden xl:inline">
                          {WEEKDAY_SHORT[w.label] ?? w.label.slice(0, 2)}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums text-[#f0a65a]">
                        {w.shifts === 0 ? (
                          <span className="font-normal text-[var(--aura-muted)]">—</span>
                        ) : (
                          money(w.avgCashRub)
                        )}
                      </span>
                    </div>
                    {w.shifts > 0 ? (
                      <p className="text-[10px] leading-tight text-[var(--aura-muted)] sm:text-[11px]">
                        <span className="xl:hidden">
                          {w.shifts} см · кальяны ср. {money(w.avgHookahCashRub)}
                        </span>
                        <span className="hidden xl:inline">
                          {w.shifts} см · кал. {money(w.avgHookahCashRub)}
                        </span>
                      </p>
                    ) : null}
                  </div>
                  <div className="h-0.5 overflow-hidden rounded-full bg-white/8 sm:h-1.5">
                    <div
                      className="h-full rounded-full bg-white/35"
                      style={{
                        width: w.shifts === 0 ? "0%" : `${Math.max(4, (w.avgCashRub / maxWeekCash) * 100)}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

function StatTile({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-[#121110]/85 px-2 py-2 sm:px-3 sm:py-2.5">
      <p className="text-[10px] leading-tight text-[var(--aura-muted)] sm:text-[11px]">{label}</p>
      <p
        className={`mt-0.5 max-w-full overflow-hidden text-[12px] font-semibold text-ellipsis whitespace-nowrap tabular-nums sm:mt-1 sm:text-base md:text-lg ${
          accent ? "text-[#f0a65a]" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}
