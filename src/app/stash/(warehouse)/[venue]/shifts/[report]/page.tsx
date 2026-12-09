import { notFound } from "next/navigation";
import { requireVenueAccess } from "@/stash/access";
import { moscowDate, moscowTime } from "@/stash/format";
import {
  formatKopecksAsRub,
  formatRub,
  formatShiftDate,
} from "@/stash/shift-parse";
import {
  attributeShiftItemsToPerson,
  formatSharePct,
  getShiftReport,
} from "@/stash/shifts";
import { ShiftDeleteButton } from "@/components/stash/shift-delete-button";

export const dynamic = "force-dynamic";

export default async function ShiftReportPage({
  params,
}: {
  params: Promise<{ venue: string; report: string }>;
}) {
  const { venue: slug, report: reportId } = await params;
  const { venue } = await requireVenueAccess(slug);
  const row = await getShiftReport(reportId, venue.id);
  if (!row) notFound();

  const km = row.staff.filter((s) => s.role === "km");
  const soldPerKm = attributeShiftItemsToPerson(
    row.items.map((item) => ({ name: item.name, qty: item.qty })),
    km.length,
  );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <p className="mt-2 text-sm">
          <a href={`/stash/${slug}/shifts`} className="text-[var(--aura-muted)] hover:text-[#f0a65a]">
            ← Все смены
          </a>
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">{formatShiftDate(row.shiftDate)}</h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              Внёс {row.userName} · {moscowDate(row.createdAt)}, {moscowTime(row.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/stash/${slug}/shifts/${row.id}/edit`}
              className="stash-hit inline-flex h-10 items-center rounded-xl border border-[var(--aura-amber)]/40 bg-[var(--aura-amber)]/10 px-3 text-sm text-[#f0a65a]"
            >
              Править
            </a>
            <ShiftDeleteButton
              venueSlug={slug}
              reportId={row.id}
              shiftLabel={formatShiftDate(row.shiftDate)}
            />
          </div>
        </div>
      </header>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
        <dl className="divide-y divide-white/6 text-sm">
          <Row label="Касса" value={formatRub(row.totalCashRub)} strong />
          <Row label="Баллы" value={row.points.toLocaleString("ru-RU")} />
          <Row label="Админ" value={row.adminName} />
          <Row
            label="Кальяны"
            value={`${row.hookahCount} шт · ${formatKopecksAsRub(row.hookahCashKopecks)}`}
          />
        </dl>
      </section>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
        <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">Команда и ЗП</h2>
        <ul className="divide-y divide-white/6 text-sm">
          <li className="flex items-center justify-between gap-3 px-4 py-3">
            <span>Админ · {row.adminName}</span>
            <span className="text-[var(--aura-muted)]">—</span>
          </li>
          {km.map((s) => (
            <li key={s.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <span>Км · {s.name}</span>
                <span className="font-semibold tabular-nums text-[#f0a65a]">
                  {formatRub(s.salaryRub)}
                </span>
              </div>
              {soldPerKm.length > 0 ? (
                <ul className="mt-2 space-y-1 text-[12px] text-[var(--aura-muted)]">
                  {soldPerKm.map((item) => (
                    <li key={item.label} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate">{item.label}</span>
                      <span className="shrink-0 tabular-nums">
                        {item.qty} шт · {formatSharePct(item.share)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="border-t border-white/8 px-4 py-2.5 text-[11px] text-[var(--aura-muted)]">
          {km.length === 1
            ? "Один Км: 13% от суммы «Итого кальяны», минимум 5 500 ₽. % — доля позиции в продажах этого Км."
            : "Двое и больше Км: по 5 500 ₽ каждому. Позиции делятся поровну; % — доля в продажах этого Км."}
        </p>
      </section>

      {row.items.length > 0 ? (
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
          <h2 className="border-b border-white/8 px-4 py-3 text-sm font-semibold">Позиции за день</h2>
          <ul className="divide-y divide-white/6 text-sm">
            {row.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span>{item.name}</span>
                <span className="tabular-nums">{item.qty} шт</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <details className="rounded-2xl border border-white/10 bg-[#121110]/85 px-4 py-3">
        <summary className="cursor-pointer text-sm text-[var(--aura-muted)]">Исходный текст</summary>
        <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap font-mono text-[12px] leading-relaxed text-[var(--aura-white)]/85">
          {row.rawText}
        </pre>
      </details>
    </div>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <dt className="text-[var(--aura-muted)]">{label}</dt>
      <dd className={`text-right tabular-nums ${strong ? "font-semibold text-[#f0a65a]" : ""}`}>
        {value}
      </dd>
    </div>
  );
}
