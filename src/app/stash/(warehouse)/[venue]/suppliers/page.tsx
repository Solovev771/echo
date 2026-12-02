import { Building2, Truck } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import { formatPrice } from "@/stash/packs";
import { loadSupplierStats } from "@/stash/suppliers";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { SupplierCards } from "@/components/stash/supplier-cards";

export const dynamic = "force-dynamic";

export default async function SuppliersPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { venue } = await requireVenueAccess(slug);
  const suppliers = await loadSupplierStats(venue.id);
  const withPrices = suppliers.filter((s) => s.avgPackPriceKopecks != null);
  const avgAcross =
    withPrices.length > 0
      ? Math.round(
          withPrices.reduce((sum, s) => sum + (s.avgPackPriceKopecks ?? 0), 0) / withPrices.length,
        )
      : null;

  return (
    <div className="max-w-3xl space-y-5 md:space-y-6">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">Поставщики</h1>
            <p className="mt-1 text-sm text-[var(--aura-muted)]">
              Цены из поля «Поставщик» в поставках: средняя, мин/макс за пачку и разбивка по
              ароматам.
            </p>
          </div>
          <HardNavLink
            href={`/stash/${slug}/supplies`}
            className="stash-hit inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm"
          >
            <Truck className="size-3.5" aria-hidden />
            К поставкам
          </HardNavLink>
        </div>
      </header>

      {suppliers.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-[#121110]/85 px-6 py-12 text-center">
          <Building2 className="size-10 text-[var(--aura-muted)]" aria-hidden />
          <p className="font-semibold">Поставщиков пока нет</p>
          <p className="max-w-sm text-sm text-[var(--aura-muted)]">
            Укажите имя в поле «Поставщик» при новой поставке — здесь появятся средние цены пачек
            по каждому поставщику.
          </p>
          <HardNavLink
            href={`/stash/${slug}/supplies/new`}
            className="mt-1 text-sm text-[#f0a65a] hover:underline"
          >
            Новая поставка
          </HardNavLink>
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Tile label="Поставщиков" value={String(suppliers.length)} />
            <Tile
              label="Поставок"
              value={String(suppliers.reduce((n, s) => n + s.supplyCount, 0))}
            />
            <Tile
              label="Ср. цена пачки"
              value={avgAcross == null ? "—" : formatPrice(avgAcross)}
              accent
            />
          </section>

          <SupplierCards suppliers={suppliers} venueSlug={slug} />
        </>
      )}
    </div>
  );
}

function Tile({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#121110]/85 px-3 py-3">
      <p className="text-[10px] tracking-[0.14em] text-[var(--aura-muted)] uppercase">{label}</p>
      <p
        className={`mt-1 text-lg font-semibold tabular-nums ${
          accent ? "text-[#f0a65a]" : "text-[var(--aura-white)]"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
