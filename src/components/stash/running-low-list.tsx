"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { StockBadge, StockStepper, useStockAdjust } from "@/components/stash/stock-controls";
import type { RunningLowRow } from "@/stash/stock-summary";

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
  rows,
  lowGrams,
}: {
  venueSlug: string;
  title: string;
  hint: string;
  rows: RunningLowRow[];
  lowGrams: number;
}) {
  const { adjust, busy } = useStockAdjust(venueSlug);
  const [shown, setShown] = useState(PAGE);
  const [local, setLocal] = useState(rows);

  useEffect(() => {
    setLocal(rows);
  }, [rows]);

  const groups = useMemo(() => {
    const out: BrandGroup[] = [];
    for (const row of local.slice(0, shown)) {
      const last = out[out.length - 1];
      if (!last || last.brandId !== row.brandId) {
        out.push({ brandId: row.brandId, brandName: row.brandName, rows: [row] });
      } else {
        last.rows.push(row);
      }
    }
    return out;
  }, [local, shown]);
  const hasMore = shown < local.length;

  async function step(row: RunningLowRow, delta: number) {
    const previous = row.grams;
    setLocal((list) =>
      list.map((r) =>
        r.flavorId === row.flavorId ? { ...r, grams: Math.max(0, r.grams + delta) } : r,
      ),
    );
    const ok = await adjust(row.flavorId, delta, (grams) => {
      setLocal((list) => list.map((r) => (r.flavorId === row.flavorId ? { ...r, grams } : r)));
    });
    if (!ok) {
      setLocal((list) =>
        list.map((r) => (r.flavorId === row.flavorId ? { ...r, grams: previous } : r)),
      );
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
      <div className="flex items-baseline justify-between gap-3 border-b border-white/8 px-4 py-3">
        <h2 className="font-semibold">
          {title} <span className="text-sm font-normal text-[var(--aura-muted)]">{local.length}</span>
        </h2>
        <p className="text-xs text-[var(--aura-muted)]">{hint}</p>
      </div>
      <ul>
        {groups.map((group, gi) => (
          <li key={group.brandId} className={gi > 0 ? "border-t border-white/10" : ""}>
            <div className="flex items-center justify-between gap-2 bg-white/[0.03] px-4 py-2">
              <Link
                href={`/stash/${venueSlug}/${group.brandId}`}
                className="stash-hit -mx-1 truncate rounded-md border border-transparent px-1 text-[11px] font-semibold tracking-[0.12em] text-[#f0a65a] uppercase"
              >
                {group.brandName}
              </Link>
              <span className="text-[11px] text-[var(--aura-muted)] tabular-nums">{group.rows.length}</span>
            </div>
            <ul>
              {group.rows.map((row) => (
                <li
                  key={row.flavorId}
                  className="stash-row flex items-center gap-2 border-t border-white/5 px-4 py-2"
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
            onClick={() => setShown((n) => n + PAGE)}
            className="stash-hit w-full rounded-xl border border-white/12 bg-white/5 py-2.5 text-sm"
          >
            Ещё {Math.min(PAGE, local.length - shown)} из {local.length - shown}
          </button>
        </div>
      ) : null}
    </section>
  );
}
