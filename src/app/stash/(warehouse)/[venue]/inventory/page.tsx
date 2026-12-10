import { InventoryForm, type InventoryRow } from "@/components/stash/inventory-form";
import { requireVenueAccess } from "@/stash/access";
import { raw } from "@/stash/db";

export default async function InventoryPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { venue } = await requireVenueAccess(slug);

  const result = await raw().execute({
    sql: `
      SELECT f.id AS id, f.name AS name, f.pack_grams AS pack_grams, s.grams AS grams,
        b.id AS brand_id, b.name AS brand_name, COALESCE(l.name, '') AS line_name
      FROM stock s
      JOIN flavors f ON f.id = s.flavor_id
      JOIN brands b ON b.id = f.brand_id
      LEFT JOIN lines l ON l.id = f.line_id AND f.line_id != ''
      WHERE s.venue_id = ?
      ORDER BY b.sort_order, b.name, line_name, f.name
    `,
    args: [venue.id],
  });

  const rows: InventoryRow[] = result.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name ?? ""),
    brandId: String(r.brand_id),
    brandName: String(r.brand_name ?? ""),
    lineName: String(r.line_name ?? ""),
    packGrams: Number(r.pack_grams ?? 0),
    grams: Number(r.grams ?? 0),
  }));

  return (
    <div className="space-y-5">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Инвентаризация</h1>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Впишите, сколько граммов по факту на полке. Если оставить пустым — позиции нет, остаток
          станет 0&nbsp;г. Перед сохранением покажем, что обнулится. В журнал попадёт каждая
          исправленная позиция.
        </p>
      </header>
      <InventoryForm venueSlug={venue.slug} rows={rows} />
    </div>
  );
}
