import { BarChart3, ClipboardPen, Eye, Pencil, Plus } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import { moscowDate } from "@/stash/format";
import {
  formatKopecksAsRub,
  formatRub,
  formatShiftDate,
} from "@/stash/shift-parse";
import { formatMonthLabel, loadShiftListPage } from "@/stash/shifts";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { ShiftDeleteButton } from "@/components/stash/shift-delete-button";
import { ShiftMonthTabs } from "@/components/stash/shift-month-tabs";

export const dynamic = "force-dynamic";

export default async function ShiftsPage({
  params,
  searchParams,
}: {
  params: Promise<{ venue: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const [{ venue: slug }, { month: monthParam }] = await Promise.all([params, searchParams]);
  const { venue } = await requireVenueAccess(slug);
  const { tabs: monthTabs, month, rows } = await loadShiftListPage(venue.id, monthParam);
  const monthLabel = formatMonthLabel(month);
  const monthQ = `month=${encodeURIComponent(month)}`;

  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Смены</h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              Отчёты за {monthLabel.toLowerCase()}. Новый — отдельной кнопкой, чтобы месяцы листались легче.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <HardNavLink
              href={`/stash/${slug}/shifts/new?${monthQ}`}
              className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--aura-amber)]/40 bg-[var(--aura-amber)]/10 px-3 text-sm text-[#f0a65a]"
            >
              <Plus className="size-3.5" aria-hidden />
              Новый
            </HardNavLink>
            <HardNavLink
              href={`/stash/${slug}/shifts/stats?${monthQ}`}
              className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm"
            >
              <BarChart3 className="size-3.5" aria-hidden />
              Статистика
            </HardNavLink>
          </div>
        </div>
      </header>

      <ShiftMonthTabs tabs={monthTabs} active={month} basePath={`/stash/${slug}/shifts`} />

      <section className="space-y-2.5">
        <h2 className="text-base font-semibold">Сохранённые · {monthLabel}</h2>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#121110]/85 px-6 py-10 text-center">
            <ClipboardPen className="size-9 text-[var(--aura-muted)]" aria-hidden />
            <p className="font-semibold">В {monthLabel.toLowerCase()} пока пусто</p>
            <p className="max-w-xs text-sm text-[var(--aura-muted)]">
              Добавьте отчёт кнопкой «Новый» — он попадёт в месяц по дате смены.
            </p>
            <a
              href={`/stash/${slug}/shifts/new?${monthQ}`}
              className="mt-1 text-sm text-[#f0a65a] hover:underline"
            >
              Создать отчёт
            </a>
          </div>
        ) : (
          <ul className="divide-y divide-white/8 overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            {rows.map((row) => {
              const salaryTotal = row.km.reduce((sum, k) => sum + k.salaryRub, 0);
              return (
                <li key={row.id} className="px-3 py-3 sm:px-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{formatShiftDate(row.shiftDate)}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--aura-muted)]">
                        {row.adminName}
                        {row.km.length
                          ? ` · ${row.km.map((k) => k.name).join(", ")}`
                          : ""}
                        {" · "}
                        {row.hookahCount} кальянов · {formatKopecksAsRub(row.hookahCashKopecks)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--aura-muted)]">
                        Внёс {row.userName} · {moscowDate(row.createdAt)}
                        {row.km.length
                          ? ` · ЗП ${formatRub(salaryTotal)}`
                          : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-[#f0a65a]">
                        {formatRub(row.totalCashRub)}
                      </p>
                      <p className="text-[11px] tabular-nums text-[var(--aura-muted)]">
                        баллы {row.points.toLocaleString("ru-RU")}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <a
                      href={`/stash/${slug}/shifts/${row.id}`}
                      className="stash-hit inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-2.5 text-sm"
                    >
                      <Eye className="size-3.5" aria-hidden />
                      Открыть
                    </a>
                    <a
                      href={`/stash/${slug}/shifts/${row.id}/edit`}
                      className="stash-hit inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--aura-amber)]/40 bg-[var(--aura-amber)]/10 px-2.5 text-sm text-[#f0a65a]"
                    >
                      <Pencil className="size-3.5" aria-hidden />
                      Править
                    </a>
                    <ShiftDeleteButton
                      venueSlug={slug}
                      reportId={row.id}
                      shiftLabel={formatShiftDate(row.shiftDate)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
