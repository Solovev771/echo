import { formatSharePct, type KmSoldItem } from "@/stash/shift-attribution";

type SoldLine = Pick<KmSoldItem, "label" | "qty" | "share">;

/**
 * KM name is the reporting control: tap to expand that person's sold positions.
 * Pure markup (`details`/`summary`) — works in SSR pages and the client shift form.
 */
export function KmSoldExpand({
  name,
  salaryLabel,
  subtitle,
  items,
  rolePrefix = "Км",
  emptyText = "Позиций нет",
}: {
  name: string;
  salaryLabel: string;
  subtitle?: string;
  items: SoldLine[];
  rolePrefix?: string;
  emptyText?: string;
}) {
  return (
    <details className="group">
      <summary className="stash-hit flex cursor-pointer list-none items-center justify-between gap-3 outline-none [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block">
            <span className="text-[var(--aura-muted)]">{rolePrefix} · </span>
            <span className="font-medium text-[#f0a65a] underline decoration-[#f0a65a]/55 decoration-dotted underline-offset-[3px] group-open:decoration-solid">
              {name}
            </span>
          </span>
          {subtitle ? (
            <span className="mt-0.5 block text-[11px] text-[var(--aura-muted)]">{subtitle}</span>
          ) : null}
          <span className="mt-0.5 block text-[11px] text-[var(--aura-muted)] group-open:hidden">
            Нажмите имя — что продал
          </span>
        </span>
        <span className="shrink-0 text-right font-semibold tabular-nums text-[#f0a65a]">
          {salaryLabel}
        </span>
      </summary>
      <div className="mt-2 border-t border-white/6 pt-2">
        <p className="mb-1.5 text-[11px] font-medium tracking-wide text-[var(--aura-muted)] uppercase">
          Что продал
        </p>
        {items.length === 0 ? (
          <p className="text-[12px] text-[var(--aura-muted)]">{emptyText}</p>
        ) : (
          <ul className="space-y-1 text-[12px] text-[var(--aura-muted)]">
            {items.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{item.label}</span>
                <span className="shrink-0 tabular-nums">
                  {item.qty} шт · {formatSharePct(item.share)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
