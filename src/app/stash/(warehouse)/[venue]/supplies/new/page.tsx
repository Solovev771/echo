import { asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { SupplyForm } from "@/components/stash/supply-form";
import { requireVenueAccess } from "@/stash/access";
import { db } from "@/stash/db";
import { brands, flavors, stock } from "@/stash/schema";

export default async function NewSupplyPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { user, venue } = await requireVenueAccess(slug);

  const [brandRows, flavorRows, stockRows, lineRows] = await Promise.all([
    db().query.brands.findMany({ orderBy: [asc(brands.sortOrder), asc(brands.name)] }),
    db().query.flavors.findMany({ orderBy: [asc(flavors.name)] }),
    db().query.stock.findMany({ where: eq(stock.venueId, venue.id) }),
    db().query.lines.findMany(),
  ]);
  const gramsByFlavor = new Map(stockRows.map((s) => [s.flavorId, s.grams]));
  const lineName = new Map(lineRows.map((l) => [l.id, l.name]));

  return (
    <div className="max-w-3xl space-y-5 md:space-y-6">
      <header>
        <Link
          href={`/stash/${slug}/supplies`}
          className="-ml-2 mb-2 flex h-9 w-fit items-center gap-1.5 rounded-lg px-2 text-sm text-[var(--aura-muted)] transition hover:text-[var(--aura-white)]"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Поставки
        </Link>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Новая поставка</h1>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Можно прочитать бланк или собрать список вручную. Сначала отправка на одобрение
          администратора — на склад позиции попадут только после его кнопки.
        </p>
      </header>

      <SupplyForm
        venueSlug={slug}
        venueName={venue.name}
        brands={brandRows.map((b) => ({ id: b.id, name: b.name }))}
        canCreateBrand={user.role === "admin"}
        flavors={flavorRows.filter((f) => gramsByFlavor.has(f.id)).map((f) => ({
          id: f.id,
          name: f.name,
          brandId: f.brandId,
          grams: gramsByFlavor.get(f.id) ?? 0,
          lineName: lineName.get(f.lineId) ?? "",
          packGrams: f.packGrams,
          priceKopecks: f.priceKopecks,
        }))}
      />
    </div>
  );
}
