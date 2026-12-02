import { ArrowLeft } from "lucide-react";
import { HardNavLink } from "@/components/stash/hard-nav-link";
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
        <HardNavLink
          href={`/stash/${slug}/supplies`}
          className="-ml-2 mb-2 flex h-9 w-fit items-center gap-1.5 rounded-lg px-2 text-sm text-[var(--aura-muted)] transition hover:text-[var(--aura-white)]"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Поставки
        </HardNavLink>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Новая поставка</h1>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Три шага: загрузить бланк → проверить строки → отправить на одобрение. На полку
          попадёт после кнопки администратора.
        </p>
        <ol className="mt-3 flex flex-wrap gap-2 text-[11px] tracking-[0.06em] text-[var(--aura-muted)] uppercase">
          <li className="rounded-full border border-[var(--aura-amber)]/35 bg-[var(--aura-amber)]/10 px-2.5 py-1 text-[#f0a65a]">
            1 · Файл
          </li>
          <li className="rounded-full border border-white/12 bg-white/5 px-2.5 py-1">2 · Проверка</li>
          <li className="rounded-full border border-white/12 bg-white/5 px-2.5 py-1">3 · На одобрение</li>
        </ol>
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
