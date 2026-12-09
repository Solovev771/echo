import { formatSharePct } from "@/stash/shift-attribution";

export type KmSoldPositionRow = {
  key: string;
  name: string;
  qty: number;
  share: number;
  priceRub: number | null;
  amountRub: number;
  amountLabel?: string;
};

/**
 * Amber stash sold-positions grid (staff «Что продал», /my sales, stats «Отданные»).
 * Caps at 3 columns so leftover cells don’t leave a wide empty pocket.
 */
export function KmSoldPositionsGrid({
  items,
  formatMoney,
  emptyText = "Позиций нет",
}: {
  items: KmSoldPositionRow[];
  formatMoney: (n: number) => string;
  emptyText?: string;
}) {
  if (items.length === 0) {
    return <p className="px-4 py-6 text-sm text-[var(--aura-muted)]">{emptyText}</p>;
  }

  const maxQty = Math.max(...items.map((i) => i.qty), 1);

  return (
    <ul className="grid grid-cols-2 md:grid-cols-3">
      {items.map((item) => {
        const amountText =
          item.amountLabel ??
          (item.amountRub > 0 ? formatMoney(item.amountRub) : "—");
        return (
          <li
            key={item.key}
            className="min-w-0 border-b border-r border-white/6 px-2.5 py-2 sm:px-3 sm:py-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-medium leading-snug" title={item.name}>
                {item.name}
              </span>
              <span className="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums text-[#f0a65a]">
                {amountText}
              </span>
            </div>
            {/* Full cell width so qty/%/price don’t wrap under a squeezed name column */}
            <p className="mt-0.5 text-[13px] leading-snug text-[var(--aura-muted)] sm:text-sm">
              {item.qty} · {formatSharePct(item.share)}
              {item.priceRub != null ? ` · ${formatMoney(item.priceRub)}` : ""}
            </p>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/8">
              <div
                className="h-full rounded-full bg-[#f0a65a]/75"
                style={{
                  width: `${Math.max(4, (item.qty / maxQty) * 100)}%`,
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
