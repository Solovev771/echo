import { AlertTriangle, ClipboardCheck, ClipboardList, Layers, Package, Plus, Scale } from "lucide-react";
import { AddBrandButton } from "@/components/stash/brand-admin";
import { BrandTable, type BrandRow } from "@/components/stash/brand-table";
import { StatCard } from "@/components/stash/stat-card";
import { requireVenueAccess } from "@/stash/access";
import { raw } from "@/stash/db";
import { formatGrams, isLowStockGrams, LOW_STOCK_GRAMS } from "@/stash/stock-summary";

export default async function VenueBrandsPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { user, venue } = await requireVenueAccess(slug);
  const lowGrams = isLowStockGrams(venue.lowGrams) ? venue.lowGrams : LOW_STOCK_GRAMS;

  // One SQL: brands that have stock at this venue + strip aggregates.
  const result = await raw().execute({
    sql: `
      SELECT b.id AS id, b.name AS name,
        COUNT(s.id) AS flavor_count,
        COALESCE(SUM(s.grams), 0) AS total_grams,
        SUM(CASE
          WHEN s.grams > 0 AND s.grams < CASE
            WHEN v.low_grams IN (50, 100, 200) THEN v.low_grams
            ELSE 50
          END THEN 1 ELSE 0 END) AS low_count,
        SUM(CASE WHEN s.grams <= 0 THEN 1 ELSE 0 END) AS out_count,
        SUM(CASE WHEN s.grams <= 100 THEN 1 ELSE 0 END) AS order_count
      FROM brands b
      JOIN flavors f ON f.brand_id = b.id
      JOIN stock s ON s.flavor_id = f.id AND s.venue_id = ?
      JOIN venues v ON v.id = ?
      GROUP BY b.id
      HAVING COUNT(s.id) > 0
      ORDER BY b.sort_order, b.name
    `,
    args: [venue.id, venue.id],
  });

  const rows: BrandRow[] = [];
  let brandCount = 0;
  let flavorCount = 0;
  let totalGrams = 0;
  let lowCount = 0;
  let outCount = 0;

  for (const row of result.rows) {
    const fc = Number(row.flavor_count ?? 0);
    const grams = Number(row.total_grams ?? 0);
    const low = Number(row.low_count ?? 0);
    const out = Number(row.out_count ?? 0);
    const orderCount = Number(row.order_count ?? 0);
    brandCount += 1;
    flavorCount += fc;
    totalGrams += grams;
    lowCount += low;
    outCount += out;
    rows.push({
      id: String(row.id),
      name: String(row.name),
      flavorCount: fc,
      totalGrams: grams,
      attention: low + out,
      orderCount,
    });
  }

  const attention = lowCount + outCount;

  return (
    <div className="space-y-3 md:space-y-6">
      <header>
        <p className="text-[10px] tracking-[0.22em] text-[#f0a65a] uppercase md:text-[11px] md:tracking-[0.28em]">
          {venue.name}
        </p>
        <div className="mt-0.5 flex flex-col gap-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:justify-between md:mt-1 md:gap-3">
          <h1 className="text-xl font-semibold md:text-3xl">Склад</h1>
          <div className="flex flex-wrap gap-2">
            {user.role === "admin" ? <AddBrandButton venueSlug={venue.slug} /> : null}
            {/* Phone: Инвентаризация / Заказ live in Ещё — keep header to Поставка only. */}
            <a
              href={`/stash/${venue.slug}/inventory`}
              className="stash-hit hidden h-11 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-4 text-sm font-semibold md:flex md:h-10"
            >
              <ClipboardCheck className="size-4" aria-hidden />
              Инвентаризация
            </a>
            <a
              href={`/stash/${venue.slug}/low#zakaz`}
              className="stash-hit hidden h-11 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-4 text-sm font-semibold md:flex md:h-10"
            >
              <ClipboardList className="size-4" aria-hidden />
              Заказ
            </a>
            <a
              href={`/stash/${venue.slug}/supplies/new`}
              className="stash-hit flex h-11 items-center gap-1.5 rounded-xl border border-transparent bg-[var(--aura-glow)] px-4 text-sm font-semibold text-black hover:brightness-110 md:h-10"
            >
              <Plus className="size-4" aria-hidden />
              Поставка
            </a>
          </div>
        </div>
        <p className="mt-1 hidden text-sm text-[var(--aura-muted)] md:block">
          Остатки табака по брендам. Откройте бренд, чтобы списать или пополнить.
          {lowGrams ? ` «Мало» — меньше ${lowGrams} г.` : ""}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-1.5 md:grid-cols-4 md:gap-3">
        <StatCard icon={Layers} label="Брендов" value={String(brandCount)} dense />
        <StatCard
          icon={Package}
          label="Позиций"
          value={flavorCount.toLocaleString("ru-RU")}
          dense
        />
        <StatCard
          icon={Scale}
          label="На складе"
          value={formatGrams(totalGrams)}
          tone="green"
          dense
        />
        <StatCard
          icon={AlertTriangle}
          label="Заканчивается"
          value={attention.toLocaleString("ru-RU")}
          tone="amber"
          href={`/stash/${venue.slug}/low`}
          dense
        />
      </div>

      <BrandTable venueSlug={venue.slug} rows={rows} />
    </div>
  );
}
