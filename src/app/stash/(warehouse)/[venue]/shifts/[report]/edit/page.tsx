import { notFound } from "next/navigation";
import { requireVenueAccess } from "@/stash/access";
import { formatShiftDate } from "@/stash/shift-parse";
import { getShiftReport } from "@/stash/shifts";
import { ShiftDeleteButton } from "@/components/stash/shift-delete-button";
import { ShiftForm } from "@/components/stash/shift-form";

export const dynamic = "force-dynamic";

export default async function EditShiftReportPage({
  params,
}: {
  params: Promise<{ venue: string; report: string }>;
}) {
  const { venue: slug, report: reportId } = await params;
  const { venue } = await requireVenueAccess(slug);
  const row = await getShiftReport(reportId, venue.id);
  if (!row) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <p className="mt-2 text-sm">
          <a
            href={`/stash/${slug}/shifts/${reportId}`}
            className="text-[var(--aura-muted)] hover:text-[#f0a65a]"
          >
            ← К отчёту
          </a>
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">
              Править · {formatShiftDate(row.shiftDate)}
            </h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              Поправьте текст и сохраните — касса, команда и ЗП пересчитаются заново.
            </p>
          </div>
          <ShiftDeleteButton
            venueSlug={slug}
            reportId={row.id}
            shiftLabel={formatShiftDate(row.shiftDate)}
          />
        </div>
      </header>

      <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4 md:p-5">
        <ShiftForm venueSlug={slug} reportId={row.id} initialText={row.rawText} />
      </section>
    </div>
  );
}
