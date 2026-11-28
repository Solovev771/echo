import { ChefsBoard } from "@/components/stash/chefs-board";
import { requireVenueAccess } from "@/stash/access";

export default async function ChefsMixPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { venue } = await requireVenueAccess(slug);

  return (
    <div className="space-y-5 md:space-y-6">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <h1 className="mt-1 text-2xl font-semibold md:text-3xl">ChefsMix</h1>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Авторская линейка по стихиям. Техническое имя для станции, имя гостю и доля в чаше.
        </p>
      </header>
      <ChefsBoard />
    </div>
  );
}
