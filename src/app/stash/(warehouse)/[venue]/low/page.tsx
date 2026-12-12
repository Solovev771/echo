import { CheckCircle2 } from "lucide-react";
import { LowThresholdSwitch } from "@/components/stash/low-threshold";
import { OrderListCard } from "@/components/stash/order-list-card";
import { RunningLowList } from "@/components/stash/running-low-list";
import { requireVenueAccess } from "@/stash/access";
import { loadOrderListStats } from "@/stash/order-list";
import { isLowStockGrams, LOW_STOCK_GRAMS } from "@/stash/stock-level";
import { loadRunningLowSlice } from "@/stash/stock-summary";

const FIRST_PAGE = 20;

export default async function RunningLowPage({
  params,
}: {
  params: Promise<{ venue: string }>;
}) {
  const { venue: slug } = await params;
  const { venue } = await requireVenueAccess(slug);
  const lowGrams = isLowStockGrams(venue.lowGrams) ? venue.lowGrams : LOW_STOCK_GRAMS;
  // First page only — full shelf on Strekalova was ~126KB and stalled phones.
  const [lowPage, outPage, orderStats] = await Promise.all([
    loadRunningLowSlice(venue.id, "low", FIRST_PAGE, 0),
    loadRunningLowSlice(venue.id, "out", FIRST_PAGE, 0),
    loadOrderListStats(venue.id),
  ]);
  const empty = lowPage.total === 0 && outPage.total === 0;

  return (
    <div className="space-y-5 md:space-y-6">
      <header>
        <p className="text-[11px] tracking-[0.28em] text-[#f0a65a] uppercase">{venue.name}</p>
        <h1 className="mt-1 text-2xl font-semibold md:text-3xl">Заканчивается</h1>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Общий заказ по точке и ароматы, которых меньше {lowGrams} г или нет совсем. Внутри бренда
          тоже есть свой «Заказ».
        </p>
      </header>

      <OrderListCard
        venueSlug={venue.slug}
        total={orderStats.total}
        brandCount={orderStats.brandCount}
      />

      <LowThresholdSwitch venueSlug={venue.slug} value={lowGrams} />

      {empty ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-[#121110]/85 px-6 py-12 text-center">
          <CheckCircle2 className="size-10 text-emerald-300" aria-hidden />
          <p className="font-semibold">Всё в наличии</p>
          <p className="max-w-xs text-sm text-[var(--aura-muted)]">
            Ни один аромат не опустился ниже {lowGrams} г.
          </p>
          <a
            href={`/stash/${venue.slug}`}
            className="stash-hit mt-2 flex h-11 items-center justify-center rounded-xl border border-transparent bg-white/8 px-4 text-sm transition hover:bg-white/12"
          >
            К складу
          </a>
        </div>
      ) : (
        <div className="space-y-4">
          {lowPage.total > 0 ? (
            <RunningLowList
              venueSlug={venue.slug}
              title="Мало"
              hint={`меньше ${lowGrams} г`}
              kind="low"
              initialRows={lowPage.rows}
              total={lowPage.total}
              lowGrams={lowGrams}
            />
          ) : null}
          {outPage.total > 0 ? (
            <RunningLowList
              venueSlug={venue.slug}
              title="Закончились"
              hint="0 г"
              kind="out"
              initialRows={outPage.rows}
              total={outPage.total}
              lowGrams={lowGrams}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
