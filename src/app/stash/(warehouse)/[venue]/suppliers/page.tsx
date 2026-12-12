import { Building2, Truck } from "lucide-react";
import { requireVenueAccess } from "@/stash/access";
import { loadSupplierStats } from "@/stash/suppliers";
import { HardNavLink } from "@/components/stash/hard-nav-link";
import { SupplierCards } from "@/components/stash/supplier-cards";

export const dynamic = "force-dynamic";

function formatRubPerGram(kopecksPerGram: number | null) {
  if (kopecksPerGram == null || !Number.isFinite(kopecksPerGram) || kopecksPerGram <= 0) {
    return "—";
  }
  const rubles = kopecksPerGram / 100;
  return `${rubles.toLocaleString("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ₽/г`;
}

export default async function SuppliersPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { venue } = await requireVenueAccess(slug);
  const suppliers = await loadSupplierStats(venue.id);
  const withGram = suppliers.filter((s) => s.avgPerGramKopecks != null);
  const avgGramAcross =
    withGram.length > 0
      ? Math.round(
          withGram.reduce((sum, s) => sum + (s.avgPerGramKopecks ?? 0), 0) / withGram.length,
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
              По полю «Поставщик»: бренды и цена за граммовку со счёта. Конкретные ароматы не
              показываем.
            </p>
          </div>
          <HardNavLink
            href={`/stash/${slug}/supplies`}
            className="stash-hit inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 text-sm md:h-10"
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
            Укажите имя в поле «Поставщик» при новой поставке — здесь появятся бренды и цены за
            граммовку по счёту.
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
              label="Ср. ₽/г по счёту"
              value={formatRubPerGram(avgGramAcross)}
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
