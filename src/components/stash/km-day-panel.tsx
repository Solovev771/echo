"use client";

import { useMemo, useState } from "react";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { KmSoldPositionsGrid } from "@/components/stash/km-sold-positions-grid";
import { finalizeKmSoldItems, type RawKmSold } from "@/stash/shift-attribution";
import { formatRub, formatShiftDate } from "@/stash/shift-parse";

export type KmDayShift = {
  id: string;
  shiftDate: string;
  salaryRub: number;
  hookahShare: number;
  menuAmountRub: number;
  kmOnShift: number;
  items: Array<{
    label: string;
    qty: number;
    priceRub: number | null;
    amountRub: number;
  }>;
  topItems: Array<{ label: string; qty: number }>;
};

const WEEKDAYS = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"] as const;

function money(n: number) {
  return formatRub(Math.round(n));
}

function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return 0;
  return new Date(Date.UTC(y, m, 0, 12)).getUTCDate();
}

/** Monday-first index of the 1st (0=Mon … 6=Sun). */
function mondayFirstOffset(monthKey: string): number {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return 0;
  const sun0 = new Date(Date.UTC(y, m - 1, 1, 12)).getUTCDay();
  return (sun0 + 6) % 7;
}

function isoDay(monthKey: string, day: number): string {
  return `${monthKey}-${String(day).padStart(2, "0")}`;
}

export function aggregateKmShifts(shifts: KmDayShift[]) {
  const itemAgg = new Map<string, RawKmSold>();
  let totalSalaryRub = 0;
  let totalHookahs = 0;
  let totalMenuAmountRub = 0;

  for (const s of shifts) {
    totalSalaryRub += s.salaryRub;
    totalHookahs += s.hookahShare;
    totalMenuAmountRub += s.menuAmountRub;
    for (const item of s.items) {
      const key = item.label.toLowerCase();
      const cur = itemAgg.get(key) ?? {
        label: item.label,
        qty: 0,
        priceRub: item.priceRub,
        amountRub: 0,
      };
      cur.qty += item.qty;
      cur.amountRub += item.amountRub;
      if (cur.priceRub == null && item.priceRub != null) cur.priceRub = item.priceRub;
      itemAgg.set(key, cur);
    }
  }

  return {
    shiftCount: shifts.length,
    totalSalaryRub,
    totalHookahs: Math.round(totalHookahs * 10) / 10,
    totalMenuAmountRub: Math.round(totalMenuAmountRub),
    items: finalizeKmSoldItems([...itemAgg.values()]),
  };
}

type Props = {
  month: string;
  monthLabel: string;
  shifts: KmDayShift[];
  /**
   * Admin staff report: prefix for per-shift links (`{shiftBasePath}/{id}`).
   * Must be a string — server components cannot pass functions into client trees.
   */
  shiftBasePath?: string;
  /** Layout variant: personal cabinet vs admin staff report. */
  variant: "my-sales" | "my-shifts" | "admin";
  /** Shown in empty state (admin: KM name). */
  personName?: string;
};

export function KmDayPanel({
  month,
  monthLabel,
  shifts,
  shiftBasePath,
  variant,
  personName,
}: Props) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

  const byDate = useMemo(() => {
    const map = new Map<string, KmDayShift[]>();
    for (const s of shifts) {
      const list = map.get(s.shiftDate) ?? [];
      list.push(s);
      map.set(s.shiftDate, list);
    }
    return map;
  }, [shifts]);

  const workDays = useMemo(() => new Set(byDate.keys()), [byDate]);

  const filtered = useMemo(() => {
    if (selected.size === 0) return shifts;
    return shifts.filter((s) => selected.has(s.shiftDate));
  }, [shifts, selected]);

  const stats = useMemo(() => aggregateKmShifts(filtered), [filtered]);
  const avgSalaryRub =
    stats.shiftCount > 0 ? Math.round(stats.totalSalaryRub / stats.shiftCount) : 0;

  const totalDays = daysInMonth(month);
  const offset = mondayFirstOffset(month);
  const cells = useMemo(() => {
    const out: Array<{ key: string; day: number | null; iso: string | null }> = [];
    for (let i = 0; i < offset; i += 1) out.push({ key: `pad-${i}`, day: null, iso: null });
    for (let d = 1; d <= totalDays; d += 1) {
      const iso = isoDay(month, d);
      out.push({ key: iso, day: d, iso });
    }
    while (out.length % 7 !== 0) {
      out.push({ key: `trail-${out.length}`, day: null, iso: null });
    }
    return out;
  }, [month, offset, totalDays]);

  function toggleDay(iso: string) {
    if (!workDays.has(iso)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(iso)) next.delete(iso);
      else next.add(iso);
      return next;
    });
  }

  function selectAllWorkDays() {
    setSelected(new Set(workDays));
  }

  function clearSelection() {
    setSelected(new Set());
  }

  const selectionLabel =
    selected.size === 0
      ? `весь ${monthLabel.toLowerCase()}`
      : selected.size === 1
        ? formatShiftDate([...selected][0]!)
        : `${selected.size} дн.`;

  const showSales = variant === "my-sales" || variant === "admin";
  const showShiftList = variant === "my-shifts" || variant === "admin";

  if (shifts.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#121110]/85 px-5 py-10 text-center">
        <p className="font-semibold">
          {personName ? `Нет смен у ${personName}` : "Пока нет смен"}
        </p>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          В {monthLabel.toLowerCase()} смен ещё нет — смените месяц или дождитесь закрытия.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 md:space-y-4">
      <section className="overflow-hidden rounded-2xl border border-[var(--aura-amber)]/30 bg-[#121110]/85">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-2.5 py-2 sm:px-3 sm:py-2.5">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#f0a65a]">Календарь смен</h2>
            <p className="text-[11px] text-[var(--aura-muted)]">
              Выбрано: {selectionLabel}
              {selected.size === 0 ? " · нажмите дни со сменами" : ""}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={selectAllWorkDays}
              className="stash-hit h-9 rounded-lg border border-white/12 bg-white/5 px-2.5 text-[12px] text-[var(--aura-muted)] hover:text-[var(--aura-white)] md:h-8"
            >
              Все смены
            </button>
            <button
              type="button"
              onClick={clearSelection}
              disabled={selected.size === 0}
              className="stash-hit h-9 rounded-lg border border-white/12 bg-white/5 px-2.5 text-[12px] text-[var(--aura-muted)] hover:text-[var(--aura-white)] disabled:opacity-40 md:h-8"
            >
              Месяц
            </button>
          </div>
        </div>

        <div className="px-2 py-2 sm:px-3 sm:py-2.5">
          <div className="mb-1 grid grid-cols-7 gap-0.5 text-center text-[10px] tracking-wide text-[var(--aura-muted)] uppercase sm:text-[11px]">
            {WEEKDAYS.map((d) => (
              <span key={d} className="py-0.5">
                {d}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
            {cells.map((cell) => {
              if (cell.day == null || cell.iso == null) {
                return <div key={cell.key} className="h-9 sm:h-10" />;
              }
              const hasShift = workDays.has(cell.iso);
              const isOn = selected.has(cell.iso);
              const count = byDate.get(cell.iso)?.length ?? 0;
              return (
                <button
                  key={cell.key}
                  type="button"
                  disabled={!hasShift}
                  onClick={() => toggleDay(cell.iso!)}
                  aria-pressed={isOn}
                  aria-label={
                    hasShift
                      ? `${cell.day}, ${count} ${count === 1 ? "смена" : "смены"}${isOn ? ", выбрано" : ""}`
                      : `${cell.day}, нет смены`
                  }
                  className={`stash-hit relative flex h-9 flex-col items-center justify-center rounded-lg text-sm tabular-nums transition sm:h-10 ${
                    !hasShift
                      ? "cursor-default text-[var(--aura-muted)]/35"
                      : isOn
                        ? "bg-[var(--aura-amber)]/30 font-semibold text-[#f0a65a] ring-1 ring-inset ring-[var(--aura-amber)]/70"
                        : "bg-[var(--aura-amber)]/10 font-medium text-[#f0a65a]/90 ring-1 ring-inset ring-[var(--aura-amber)]/25 hover:bg-[var(--aura-amber)]/18"
                  }`}
                >
                  <span className="leading-none">{cell.day}</span>
                  {hasShift ? (
                    <span
                      className={`mt-0.5 size-1 rounded-full ${isOn ? "bg-[#f0a65a]" : "bg-[#f0a65a]/70"}`}
                      aria-hidden
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section
        className={`grid gap-1.5 sm:gap-2 ${
          variant === "admin"
            ? "grid-cols-3 md:grid-cols-5"
            : "grid-cols-2 sm:grid-cols-4"
        }`}
      >
        <Tile label="Смен" value={String(stats.shiftCount)} />
        {variant === "my-sales" ? (
          <>
            <Tile label="Кальянов" value={String(stats.totalHookahs)} />
            <Tile label="Меню" value={money(stats.totalMenuAmountRub)} accent />
            <Tile label="ЗП" value={money(stats.totalSalaryRub)} accent />
          </>
        ) : (
          <>
            <Tile label="ЗП всего" value={money(stats.totalSalaryRub)} accent />
            <Tile label="Ср. смена" value={money(avgSalaryRub)} accent />
            <Tile label="Кальянов" value={String(stats.totalHookahs)} />
            {variant === "admin" ? (
              <Tile
                label="Меню"
                value={money(stats.totalMenuAmountRub)}
                className="col-span-2 md:col-span-1"
              />
            ) : null}
          </>
        )}
      </section>

      <div
        className={
          variant === "admin"
            ? "grid items-start gap-3 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)] xl:gap-5"
            : "contents"
        }
      >
        {showSales ? (
          <section className="overflow-hidden rounded-2xl border border-[var(--aura-amber)]/35 bg-[#121110]/85">
            <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-2.5 py-2 sm:px-4 sm:py-2.5">
              <h2 className="text-sm font-semibold text-[#f0a65a]">
                {variant === "admin" ? "Что продал" : "Мои продажи"}
              </h2>
              <p className="text-[11px] text-[var(--aura-muted)]">{stats.items.length} поз</p>
            </div>
            <KmSoldPositionsGrid
              formatMoney={money}
              items={stats.items.map((item) => ({
                key: item.label,
                name: item.label,
                qty: item.qty,
                share: item.share,
                priceRub: item.priceRub,
                amountRub: item.amountRub,
              }))}
            />
            <p className="border-t border-white/8 px-2.5 py-1.5 text-[10px] text-[var(--aura-muted)] sm:px-4 sm:text-[11px]">
              Статистика по выбранным дням. Несколько Км на смене — полные позиции каждому.
            </p>
          </section>
        ) : null}

        {showShiftList ? (
          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-2.5 py-2 sm:px-4 sm:py-2.5">
              <h2 className="text-sm font-semibold">По сменам</h2>
              <p className="text-[11px] text-[var(--aura-muted)]">{filtered.length} см</p>
            </div>
            <ul
              className={`grid grid-cols-1 text-sm ${
                variant === "admin" ? "sm:grid-cols-2 xl:grid-cols-1" : "sm:grid-cols-2 xl:grid-cols-3"
              }`}
            >
              {filtered.map((s) => (
                <li
                  key={s.id}
                  className={`min-w-0 border-b border-white/6 px-2.5 py-1.5 sm:border-r sm:px-4 sm:py-2 ${
                    variant === "admin" ? "xl:border-r-0" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    {shiftBasePath ? (
                      <HardNavLink
                        href={`${shiftBasePath}/${s.id}`}
                        className="stash-hit -mx-1 min-h-9 rounded-lg px-1 font-medium hover:text-[#f0a65a]"
                      >
                        {formatShiftDate(s.shiftDate)}
                      </HardNavLink>
                    ) : (
                      <span className="font-medium">{formatShiftDate(s.shiftDate)}</span>
                    )}
                    <span className="font-semibold whitespace-nowrap tabular-nums text-[#f0a65a]">
                      {money(s.salaryRub)}
                    </span>
                  </div>
                  <p className="mt-0 text-[10px] leading-tight text-[var(--aura-muted)] sm:text-[11px]">
                    {s.hookahShare} кал · {money(s.menuAmountRub)}
                    {s.kmOnShift > 1 ? ` · ${s.kmOnShift} Км` : ""}
                    {s.topItems.length > 0
                      ? ` · ${s.topItems
                          .slice(0, 2)
                          .map((item) => `${item.label} ${item.qty}`)
                          .join(", ")}`
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function Tile({
  label,
  value,
  accent,
  className = "",
}: {
  label: string;
  value: string;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`min-w-0 rounded-xl border border-white/10 bg-[#121110]/85 px-2 py-2 sm:px-3 sm:py-2.5 ${className}`}
    >
      <p className="text-[10px] leading-tight text-[var(--aura-muted)] sm:text-[11px]">{label}</p>
      <p
        className={`mt-0.5 max-w-full overflow-hidden text-[13px] font-semibold text-ellipsis whitespace-nowrap tabular-nums sm:mt-1 sm:text-base md:text-lg ${
          accent ? "text-[#f0a65a]" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}
