"use client";

import { stashFetch } from "@/stash/client-fetch";
import { useMemo, useState } from "react";
import { StockBadge, StockStepper, useStockAdjust } from "@/components/stash/stock-controls";
import type { RunningLowKind, RunningLowRow } from "@/stash/stock-summary";

type BrandGroup = {
  brandId: string;
  brandName: string;
  rows: RunningLowRow[];
};

const PAGE = 20;

export function RunningLowList({
  venueSlug,
  title,
  hint,
  kind,
  initialRows,
  total,
  lowGrams,
}: {
  venueSlug: string;
  title: string;
  hint: string;
  kind: RunningLowKind;
  initialRows: RunningLowRow[];
  total: number;
  lowGrams: number;
}) {
  const { adjust, busy } = useStockAdjust(venueSlug);
  const [local, setLocal] = useState(initialRows);
  const [loaded, setLoaded] = useState(initialRows.length);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");

  const groups = useMemo(() => {
    const out: BrandGroup[] = [];
    for (const row of local) {
      const last = out[out.length - 1];
      if (!last || last.brandId !== row.brandId) {
        out.push({ brandId: row.brandId, brandName: row.brandName, rows: [row] });
      } else {
        last.rows.push(row);
      }
    }
    return out;
  }, [local]);
  const hasMore = loaded < total;

  async function loadMore() {
    if (fetching || !hasMore) return;
    setFetching(true);
    setError("");
    try {
      const res = await stashFetch(
        `/api/stash/running-low?venue=${encodeURIComponent(venueSlug)}&kind=${kind}&offset=${loaded}&limit=${PAGE}`,
      );
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; rows?: RunningLowRow[]; total?: number; error?: string }
        | null;
      if (!res.ok || !data?.rows) {
        setError(data?.error || "Не удалось подгрузить");
        return;
      }
      setLocal((prev) => {
        const seen = new Set(prev.map((r) => r.flavorId));
        return [...prev, ...data.rows!.filter((r) => !seen.has(r.flavorId))];
      });
      setLoaded((n) => n + data.rows!.length);
    } catch {
      setError("Нет связи");
    } finally {
      setFetching(false);
    }
  }

  async function step(row: RunningLowRow, delta: number) {
    const previous = row.grams;
    setLocal((list) =>
      list.map((r) =>
        r.flavorId === row.flavorId ? { ...r, grams: Math.max(0, r.grams + delta) } : r,
      ),
    );
    const result = await adjust(row.flavorId, delta, (grams) => {
      setLocal((list) => list.map((r) => (r.flavorId === row.flavorId ? { ...r, grams } : r)));
    });
    if (!result.ok) {
      setLocal((list) =>
        list.map((r) => (r.flavorId === row.flavorId ? { ...r, grams: previous } : r)),
      );
      // Deleted elsewhere — drop the ghost row without a full page reload.
      if (/не найден/i.test(result.error)) {
        setLocal((list) => list.filter((r) => r.flavorId !== row.flavorId));
      }
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
      <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-4 py-3">
        <h2 className="font-semibold">
          {title} <span className="text-sm font-normal text-[var(--aura-muted)]">{total}</span>
        </h2>
        <p className="text-xs text-[var(--aura-muted)]">{hint}</p>
      </div>
      <ul>
        {groups.map((group, gi) => (
          <li key={group.brandId} className={gi > 0 ? "border-t border-white/10" : ""}>
            <div className="flex items-center justify-between gap-2 bg-white/[0.03] px-4 py-1.5">
              <a
                href={`/stash/${venueSlug}/${group.brandId}`}
                className="stash-hit -mx-1 flex min-h-11 min-w-0 flex-1 items-center truncate rounded-lg border border-transparent px-2 text-[11px] font-semibold tracking-[0.12em] text-[#f0a65a] uppercase"
              >
                {group.brandName}
              </a>
              <span className="text-[11px] text-[var(--aura-muted)] tabular-nums">{group.rows.length}</span>
            </div>
            <ul>
              {group.rows.map((row) => (
                <li
                  key={row.flavorId}
                  className="stash-row flex items-center gap-2 border-t border-white/5 px-4 py-2.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm font-medium break-words">{row.flavorName}</span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <StockBadge grams={row.grams} lowGrams={lowGrams} />
                      {row.packGrams ? (
                        <span className="text-[11px] text-[var(--aura-muted)]">{row.packGrams} г пачка</span>
                      ) : null}
                    </span>
                  </span>
                  <StockStepper
                    disabled={busy === row.flavorId}
                    packGrams={row.packGrams}
                    grams={row.grams}
                    onAdjust={(delta) => step(row, delta)}
                  />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {hasMore ? (
        <div className="border-t border-white/8 px-4 py-3">
          <button
            type="button"
            disabled={fetching}
            onClick={loadMore}
            className="stash-hit flex min-h-11 w-full items-center justify-center rounded-xl border border-white/12 bg-white/5 px-3 text-sm disabled:opacity-50"
          >
            {fetching ? "Загружаю…" : `Ещё ${Math.min(PAGE, total - loaded)} из ${total - loaded}`}
          </button>
          {error ? <p className="mt-2 text-center text-sm text-red-400">{error}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
