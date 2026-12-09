import { formatSharePct, type KmSoldItem } from "@/stash/shift-attribution";

type SoldLine = Pick<KmSoldItem, "label" | "qty" | "share">;

/**
 * Secondary in-place preview of sold positions (optional).
 * Primary UX is `KmStaffReportButton` → dedicated staff report page.
 */
export function KmSoldExpand({
  items,
  emptyText = "Позиций нет",
}: {
  items: SoldLine[];
  emptyText?: string;
}) {
  if (items.length === 0) {
    return <p className="text-[12px] text-[var(--aura-muted)]">{emptyText}</p>;
  }
  return (
    <details className="rounded-xl border border-white/10 bg-black/20 px-3 py-2">
      <summary className="cursor-pointer list-none text-[12px] text-[var(--aura-muted)] outline-none [&::-webkit-details-marker]:hidden">
        Быстрый список позиций (на смене)
      </summary>
      <ul className="mt-2 space-y-1 text-[12px] text-[var(--aura-muted)]">
        {items.map((item) => (
          <li key={item.label} className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate">{item.label}</span>
            <span className="shrink-0 tabular-nums">
              {item.qty} шт · {formatSharePct(item.share)}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
