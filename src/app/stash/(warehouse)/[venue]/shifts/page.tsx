import { ClipboardPen, Plus } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import { moscowDate } from "@/stash/format";
import {
  formatKopecksAsRub,
  formatRub,
  formatShiftDate,
} from "@/stash/shift-parse";
import { listShiftReports } from "@/stash/shifts";
import { ShiftForm } from "@/components/stash/shift-form";

export const dynamic = "force-dynamic";

export default async function ShiftsPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { venue } = await requireVenueAccess(slug);
  const rows = await listShiftReports(venue.id);

  return (
    <div className="max-w-3xl space-y-6">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Смены</h1>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Вставьте текст закрытия смены — сайт разберёт кассу, команду, ЗП и кальяны.
        </p>
      </header>

      <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4 md:p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
          <Plus className="size-4 text-[#f0a65a]" aria-hidden />
          Новый отчёт
        </h2>
        <ShiftForm venueSlug={slug} />
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Сохранённые</h2>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#121110]/85 px-6 py-10 text-center">
            <ClipboardPen className="size-9 text-[var(--aura-muted)]" aria-hidden />
            <p className="font-semibold">Пока пусто</p>
            <p className="max-w-xs text-sm text-[var(--aura-muted)]">
              После закрытия смены вставьте текст сверху — отчёт появится здесь.
            </p>
          </div>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            {rows.map((row, i) => (
              <li key={row.id} className={i > 0 ? "border-t border-white/6" : ""}>
                <a
                  href={`/stash/${slug}/shifts/${row.id}`}
                  className="stash-row flex items-center gap-3 px-4 py-3.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {formatShiftDate(row.shiftDate)}
                    </span>
                    <span className="block truncate text-xs text-[var(--aura-muted)]">
                      Админ {row.adminName}
                      {row.kmNames.length ? ` · Км ${row.kmNames.join(", ")}` : ""}
                      {" · "}
                      {moscowDate(row.createdAt)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums text-[#f0a65a]">
                      {formatRub(row.totalCashRub)}
                    </span>
                    <span className="block text-[11px] text-[var(--aura-muted)] tabular-nums">
                      {row.hookahCount} кал · {formatKopecksAsRub(row.hookahCashKopecks)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
