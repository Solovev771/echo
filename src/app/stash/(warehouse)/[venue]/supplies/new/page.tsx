import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { SupplyForm } from "@/components/stash/supply-form";
import { requireVenueAccess } from "@/stash/access";
import { raw } from "@/stash/db";

export default async function NewSupplyPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { user, venue } = await requireVenueAccess(slug);

  const [brandResult, shelfResult] = await Promise.all([
    raw().execute({
      sql: `SELECT id, name FROM brands ORDER BY sort_order, name`,
      args: [],
    }),
    raw().execute({
      sql: `
        SELECT f.id AS id, f.name AS name, f.brand_id AS brand_id,
          f.pack_grams AS pack_grams, f.price_kopecks AS price_kopecks,
          s.grams AS grams, COALESCE(l.name, '') AS line_name
        FROM stock s
        JOIN flavors f ON f.id = s.flavor_id
        LEFT JOIN lines l ON l.id = f.line_id AND f.line_id != ''
        WHERE s.venue_id = ?
        ORDER BY f.name
      `,
      args: [venue.id],
    }),
  ]);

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
        brands={brandResult.rows.map((b) => ({ id: String(b.id), name: String(b.name) }))}
        canCreateBrand={user.role === "admin"}
        flavors={shelfResult.rows.map((f) => ({
          id: String(f.id),
          name: String(f.name ?? ""),
          brandId: String(f.brand_id),
          grams: Number(f.grams ?? 0),
          lineName: String(f.line_name ?? ""),
          packGrams: Number(f.pack_grams ?? 0),
          priceKopecks: f.price_kopecks == null ? null : Number(f.price_kopecks),
        }))}
      />
    </div>
  );
}
