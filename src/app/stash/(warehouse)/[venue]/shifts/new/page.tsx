import { requireVenueAccess } from "@/stash/access";
import { ShiftForm } from "@/components/stash/shift-form";

export const dynamic = "force-dynamic";

export default async function NewShiftReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ venue: string }>;
  searchParams: Promise<{ month?: string }>;
}) {
  const [{ venue: slug }, { month }] = await Promise.all([params, searchParams]);
  const { venue } = await requireVenueAccess(slug);
  const back =
    month && /^\d{4}-\d{2}$/.test(month)
      ? `/stash/${slug}/shifts?month=${encodeURIComponent(month)}`
      : `/stash/${slug}/shifts`;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <p className="mt-2 text-sm">
          <a href={back} className="text-[var(--aura-muted)] hover:text-[#f0a65a]">
            ← К сменам
          </a>
        </p>
        <h1 className="mt-2 text-2xl font-semibold md:text-3xl">Новый отчёт</h1>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Вставьте текст закрытия смены — сайт разберёт кассу, команду, ЗП и кальяны.
        </p>
      </header>

      <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4 md:p-5">
        <ShiftForm venueSlug={slug} />
      </section>
    </div>
  );
}
