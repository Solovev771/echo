import { AlertTriangle, ArrowLeft, ChevronLeft, ChevronRight, Package, Scale } from "lucide-react";
import { redirect } from "next/navigation";
import { BrandMenu } from "@/components/stash/brand-admin";
import { BrandPanel } from "@/components/stash/brand-panel";
import { OrderListCard } from "@/components/stash/order-list-card";
import { StatCard } from "@/components/stash/stat-card";
import { requireVenueAccess } from "@/stash/access";
import { raw } from "@/stash/db";
import { loadOrderListStats } from "@/stash/order-list";
import { formatGrams } from "@/stash/stock-summary";
import { isLowStockGrams, LOW_STOCK_GRAMS, stockLevel } from "@/stash/stock-level";

export default async function BrandPage({
  params,
}: {
  params: Promise<{ venue: string; brand: string }>;
}) {
  const { venue: slug, brand: brandId } = await params;
  const { user, venue } = await requireVenueAccess(slug);

  // Brands with stock at this venue only (for prev/next) + this brand's shelf in parallel.
  const [navResult, shelfResult, brandResult, orderStats] = await Promise.all([
    raw().execute({
      sql: `
        SELECT DISTINCT b.id AS id, b.name AS name, b.sort_order AS sort_order
        FROM brands b
        JOIN flavors f ON f.brand_id = b.id
        JOIN stock s ON s.flavor_id = f.id AND s.venue_id = ?
        ORDER BY b.sort_order, b.name
      `,
      args: [venue.id],
    }),
    raw().execute({
      sql: `
        SELECT f.id AS id, f.name AS name, f.pack_grams AS pack_grams,
          f.price_kopecks AS price_kopecks, s.grams AS grams,
          COALESCE(l.name, '') AS line_name
        FROM stock s
        JOIN flavors f ON f.id = s.flavor_id
        LEFT JOIN lines l ON l.id = f.line_id AND f.line_id != ''
        WHERE s.venue_id = ? AND f.brand_id = ?
        ORDER BY f.name
      `,
      args: [venue.id, brandId],
    }),
    raw().execute({
      sql: `SELECT id, name FROM brands WHERE id = ? LIMIT 1`,
      args: [brandId],
    }),
    loadOrderListStats(venue.id, brandId),
  ]);

  const brandRow = brandResult.rows[0];
  if (!brandRow) redirect(`/stash/${slug}`);
  const brand = { id: String(brandRow.id), name: String(brandRow.name) };

  const nav = navResult.rows.map((r) => ({ id: String(r.id), name: String(r.name) }));
  let index = nav.findIndex((b) => b.id === brandId);
  // Brand may exist but have no stock yet (admin just added) — still show it.
  if (index === -1) {
    nav.push(brand);
    index = nav.length - 1;
  }
  const prev = nav[index - 1] ?? null;
  const next = nav[index + 1] ?? null;

  const rows = shelfResult.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name ?? ""),
    grams: Number(r.grams ?? 0),
    lineName: String(r.line_name ?? ""),
    packGrams: Number(r.pack_grams ?? 0),
    priceKopecks: r.price_kopecks == null ? null : Number(r.price_kopecks),
  }));

  const lowGrams = isLowStockGrams(venue.lowGrams) ? venue.lowGrams : LOW_STOCK_GRAMS;
  const totalGrams = rows.reduce((sum, r) => sum + r.grams, 0);
  const attention = rows.filter((r) => stockLevel(r.grams, lowGrams) !== "ok").length;

  return (
    <div className="space-y-3 md:space-y-6">
      <header className="space-y-2 md:space-y-3">
        <div className="flex items-center justify-between gap-2">
          <a
            href={`/stash/${slug}`}
            className="stash-hit -ml-2 flex h-11 items-center gap-1.5 rounded-lg border border-transparent px-2 text-sm text-[var(--aura-muted)] transition hover:text-[var(--aura-white)] md:h-9"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Склад
          </a>
          <div className="flex gap-1.5">
            {user.role === "admin" ? (
              <BrandMenu
                venueSlug={slug}
                brand={{ id: brand.id, name: brand.name }}
                flavorCount={rows.length}
              />
            ) : null}
            <BrandArrow
              href={prev ? `/stash/${slug}/${prev.id}` : null}
              label={prev ? `Предыдущий бренд: ${prev.name}` : "Нет предыдущего"}
            >
              <ChevronLeft className="size-4" aria-hidden />
            </BrandArrow>
            <BrandArrow
              href={next ? `/stash/${slug}/${next.id}` : null}
              label={next ? `Следующий бренд: ${next.name}` : "Нет следующего"}
            >
              <ChevronRight className="size-4" aria-hidden />
            </BrandArrow>
          </div>
        </div>
        <div>
          <p className="text-[10px] tracking-[0.22em] text-[#f0a65a] uppercase md:text-[11px] md:tracking-[0.28em]">
            {venue.name}
          </p>
          <h1 className="mt-0.5 text-xl font-semibold md:mt-1 md:text-3xl">{brand.name}</h1>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-1.5 md:gap-3">
        <StatCard icon={Package} label="Позиций" value={String(rows.length)} dense />
        <StatCard
          icon={Scale}
          label="На складе"
          value={formatGrams(totalGrams)}
          tone="green"
          dense
        />
        <StatCard
          icon={AlertTriangle}
          label="Мало / нет"
          value={String(attention)}
          tone="amber"
          href={`#zakaz`}
          dense
        />
      </div>

      <OrderListCard
        venueSlug={slug}
        brandId={brand.id}
        brandName={brand.name}
        total={orderStats.total}
        brandCount={orderStats.brandCount}
        dense
      />
      <p className="-mt-1 flex justify-center text-[11px] text-[var(--aura-muted)] md:text-xs">
        <a
          href={`/stash/${slug}/low#zakaz`}
          className="stash-hit inline-flex min-h-11 items-center gap-1 rounded-lg border border-transparent px-2 text-[#f0a65a] hover:bg-white/5"
        >
          <span className="text-[var(--aura-muted)]">Общий заказ —</span>
          Заканчивается → Заказ
        </a>
      </p>

      <BrandPanel venueSlug={slug} brandId={brand.id} initialFlavors={rows} lowGrams={lowGrams} />
    </div>
  );
}

function BrandArrow({
  href,
  label,
  children,
}: {
  href: string | null;
  label: string;
  children: React.ReactNode;
}) {
  const base =
    "flex size-11 items-center justify-center rounded-lg border border-white/12 md:size-9";
  if (!href) {
    return (
      <span className={`${base} opacity-30`} aria-label={label}>
        {children}
      </span>
    );
  }
  return (
    <a href={href} aria-label={label} title={label} className={`stash-hit ${base}`}>
      {children}
    </a>
  );
}
