import { BarChart3, ClipboardPen, Eye, Pencil, Plus } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import { moscowDate } from "@/stash/format";
import {
  formatKopecksAsRub,
  formatRub,
  formatShiftDate,
} from "@/stash/shift-parse";
import {
  formatMonthLabel,
  listShiftMonthTabs,
  listShiftReports,
  resolveShiftMonth,
} from "@/stash/shifts";
import { ShiftDeleteButton } from "@/components/stash/shift-delete-button";
import { ShiftForm } from "@/components/stash/shift-form";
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
  const monthTabs = await listShiftMonthTabs(venue.id);
  const month = resolveShiftMonth(monthParam, monthTabs);
  const rows = await listShiftReports(venue.id, { month });
  const monthLabel = formatMonthLabel(month);

  return (
    <div className="max-w-3xl space-y-6">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Смены</h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              Вставьте текст закрытия смены — сайт разберёт кассу, команду, ЗП и кальяны.
            </p>
          </div>
          <a
            href={`/stash/${slug}/shifts/stats?month=${encodeURIComponent(month)}`}
            className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--aura-amber)]/40 bg-[var(--aura-amber)]/10 px-3 text-sm text-[#f0a65a]"
          >
            <BarChart3 className="size-3.5" aria-hidden />
            Статистика
          </a>
        </div>
      </header>

      <ShiftMonthTabs tabs={monthTabs} active={month} basePath={`/stash/${slug}/shifts`} />

      <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4 md:p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
          <Plus className="size-4 text-[#f0a65a]" aria-hidden />
          Новый отчёт
        </h2>
        <ShiftForm venueSlug={slug} />
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Сохранённые · {monthLabel}</h2>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#121110]/85 px-6 py-10 text-center">
            <ClipboardPen className="size-9 text-[var(--aura-muted)]" aria-hidden />
            <p className="font-semibold">В {monthLabel.toLowerCase()} пока пусто</p>
            <p className="max-w-xs text-sm text-[var(--aura-muted)]">
              После закрытия смены вставьте текст сверху — отчёт появится в этом месяце.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {rows.map((row) => {
              const salaryTotal = row.km.reduce((sum, k) => sum + k.salaryRub, 0);
              const itemsPreview = row.items
                .slice(0, 4)
                .map((item) => `${item.name} ${item.qty}`)
                .join(" · ");
              const moreItems = row.items.length > 4 ? ` · +${row.items.length - 4}` : "";
              return (
                <li
                  key={row.id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85"
                >
                  <div className="space-y-3 px-4 py-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{formatShiftDate(row.shiftDate)}</p>
                        <p className="mt-0.5 text-xs text-[var(--aura-muted)]">
                          Внёс {row.userName} · {moscowDate(row.createdAt)}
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

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px] sm:grid-cols-3">
                      <div>
                        <dt className="text-[var(--aura-muted)]">Админ</dt>
                        <dd className="font-medium">{row.adminName}</dd>
                      </div>
                      <div>
                        <dt className="text-[var(--aura-muted)]">Кальяны</dt>
                        <dd className="font-medium tabular-nums">
                          {row.hookahCount} шт · {formatKopecksAsRub(row.hookahCashKopecks)}
                        </dd>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <dt className="text-[var(--aura-muted)]">ЗП Км</dt>
                        <dd className="font-medium tabular-nums">
                          {row.km.length === 0
                            ? "—"
                            : `${formatRub(salaryTotal)}${row.km.length > 1 ? ` · ${row.km.length} чел.` : ""}`}
                        </dd>
                      </div>
                    </dl>

                    {row.km.length > 0 ? (
                      <p className="text-[12px] text-[var(--aura-white)]/85">
                        {row.km
                          .map((k) => `${k.name} ${formatRub(k.salaryRub)}`)
                          .join(" · ")}
                      </p>
                    ) : null}

                    {row.items.length > 0 ? (
                      <p className="text-[11px] leading-relaxed text-[var(--aura-muted)]">
                        {itemsPreview}
                        {moreItems}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap gap-2 border-t border-white/8 pt-3">
                      <a
                        href={`/stash/${slug}/shifts/${row.id}`}
                        className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm"
                      >
                        <Eye className="size-3.5" aria-hidden />
                        Открыть
                      </a>
                      <a
                        href={`/stash/${slug}/shifts/${row.id}/edit`}
                        className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--aura-amber)]/40 bg-[var(--aura-amber)]/10 px-3 text-sm text-[#f0a65a]"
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
