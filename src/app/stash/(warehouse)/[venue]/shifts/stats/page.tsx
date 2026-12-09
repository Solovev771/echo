import { BarChart3, ClipboardPen } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import {
  formatKopecksAsRub,
  formatRub,
} from "@/stash/shift-parse";
import { formatMonthLabel, formatSharePct, loadShiftStatsPage } from "@/stash/shifts";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { ShiftMonthTabs } from "@/components/stash/shift-month-tabs";

export const dynamic = "force-dynamic";

function money(n: number) {
  return formatRub(Math.round(n));
}

function pct(share: number) {
  return formatSharePct(share);
}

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
    <div className="max-w-3xl space-y-6">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Статистика смен</h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              По отчётам за {monthLabel.toLowerCase()}.
            </p>
          </div>
          <HardNavLink
            href={`/stash/${slug}/shifts?month=${encodeURIComponent(month)}`}
            className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm"
          >
            <ClipboardPen className="size-3.5" aria-hidden />
            К отчётам
          </HardNavLink>
        </div>
      </header>

      <ShiftMonthTabs
        tabs={monthTabs}
        active={month}
        basePath={`/stash/${slug}/shifts/stats`}
      />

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
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatTile label="Смен" value={String(stats.shiftCount)} />
            <StatTile label="Средняя касса" value={money(stats.avgCashRub)} accent />
            <StatTile
              label="Ср. кальянная касса"
              value={stats.avgHookahCashRub == null ? "—" : money(stats.avgHookahCashRub)}
              accent
            />
            <StatTile
              label="Ср. цена кальяна"
              value={stats.avgHookahPriceRub == null ? "—" : money(stats.avgHookahPriceRub)}
            />
            <StatTile
              label="Кальянов всего"
              value={stats.totalHookahCount.toLocaleString("ru-RU")}
            />
            <StatTile
              label="Кальянная касса всего"
              value={formatKopecksAsRub(stats.totalHookahCashKopecks)}
            />
          </section>

          <p className="text-xs text-[var(--aura-muted)]">
            Сумма касс {money(stats.totalCashRub)}. Ср. кальянная касса = сумма «Итого кальяны» ÷
            число смен
            {stats.avgHookahCashRub != null ? ` → ${money(stats.avgHookahCashRub)}` : ""}. Ср. цена
            кальяна = кальянная касса ÷ отданные кальяны
            {stats.avgHookahPriceRub != null ? ` → ${money(stats.avgHookahPriceRub)}` : ""}.
          </p>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">
              Зарплата Км
            </h2>
            {stats.km.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Нет данных по мастерам</p>
            ) : (
              <ul className="divide-y divide-white/6 text-sm">
                {stats.km.map((k) => (
                  <li key={k.name} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block font-medium">{k.name}</span>
                        <span className="block text-[11px] text-[var(--aura-muted)]">
                          {k.shifts}{" "}
                          {k.shifts === 1 ? "смена" : k.shifts < 5 ? "смены" : "смен"} · ср.{" "}
                          {money(k.avgSalaryRub)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right font-semibold tabular-nums text-[#f0a65a]">
                        {money(k.totalSalaryRub)}
                      </span>
                    </div>
                    {k.items.length > 0 ? (
                      <ul className="mt-2 space-y-1 text-[12px] text-[var(--aura-muted)]">
                        {k.items.map((item) => (
                          <li
                            key={item.label}
                            className="flex items-center justify-between gap-3"
                          >
                            <span className="min-w-0 truncate">{item.label}</span>
                            <span className="shrink-0 tabular-nums">
                              {item.qty} шт · {pct(item.share)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-[11px] text-[var(--aura-muted)]">Позиций нет</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-white/8 px-4 py-2.5 text-[11px] text-[var(--aura-muted)]">
              На смене с несколькими Км позиции делятся поровну. % — доля позиции в продажах
              этого мастера за месяц (сумма по его чашам = 100%).
            </p>
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">
              Отданные позиции
            </h2>
            {stats.items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">Позиций в отчётах нет</p>
            ) : (
              <>
                <ul className="divide-y divide-white/6 text-sm">
                  {stats.items.map((item) => (
                    <li key={item.name} className="px-4 py-3">
                      <div className="mb-1.5 flex items-center justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block font-medium">{item.name}</span>
                          <span className="block text-[11px] text-[var(--aura-muted)]">
                            {item.qty} шт · {pct(item.share)}
                            {item.priceRub != null ? ` · меню ${money(item.priceRub)}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums font-medium text-[#f0a65a]">
                          {item.amountRub > 0 ? money(item.amountRub) : "—"}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                        <div
                          className="h-full rounded-full bg-[#f0a65a]/80"
                          style={{ width: `${Math.max(4, (item.qty / maxItemQty) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
                {stats.menuRevenueRub > 0 ? (
                  <p className="border-t border-white/8 px-4 py-2.5 text-[11px] text-[var(--aura-muted)]">
                    Сумма по меню: {money(stats.menuRevenueRub)}. Цены: классика 2400 · 10% 2160 ·
                    15% 1920 · 20% 1936 · 30% 1680 · электронная 2400 · грейпфрут 3100 · chef mix
                    2600 · cigar/perfume mix 3000 · Deus 4000
                  </p>
                ) : null}
              </>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">
              Касса по дням недели
            </h2>
            <p className="border-b border-white/6 px-4 py-2 text-[11px] text-[var(--aura-muted)]">
              Средняя общая касса за смены в этот день · сколько смен учтено
            </p>
            <ul className="divide-y divide-white/6 text-sm">
              {stats.weekdays.map((w) => (
                <li key={w.weekday} className="px-4 py-3">
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <span className="capitalize">{w.label}</span>
                    <span className="text-right tabular-nums">
                      {w.shifts === 0 ? (
                        <span className="text-[var(--aura-muted)]">—</span>
                      ) : (
                        <>
                          <span className="font-semibold text-[#f0a65a]">{money(w.avgCashRub)}</span>
                          <span className="ml-2 text-[11px] text-[var(--aura-muted)]">
                            {w.shifts} см · кальяны ср. {money(w.avgHookahCashRub)}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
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
    <div className="rounded-2xl border border-white/10 bg-[#121110]/85 px-3 py-3">
      <p className="text-[11px] text-[var(--aura-muted)]">{label}</p>
      <p
        className={`mt-1 text-lg font-semibold tabular-nums ${accent ? "text-[#f0a65a]" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}
