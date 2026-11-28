"use client";

import { Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LOW_STOCK_GRAMS, stockLevel } from "@/stash/stock-level";

export function useStockAdjust(venueSlug: string) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function adjust(
    flavorId: string,
    delta: number,
    onGrams?: (grams: number) => void,
  ): Promise<boolean> {
    setBusy(flavorId);
    setError("");
    try {
      const res = await fetch("/api/stash/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueSlug, flavorId, deltaGrams: delta }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; grams?: number };
      if (!res.ok) {
        setError(data.error || "Не удалось изменить остаток");
        return false;
      }
      if (typeof data.grams === "number") onGrams?.(data.grams);
      router.refresh();
      return true;
    } catch {
      setError("Нет связи с сервером");
      return false;
    } finally {
      setBusy(null);
    }
  }

  return { adjust, busy, error };
}

export function StockBadge({ grams, lowGrams = LOW_STOCK_GRAMS }: { grams: number; lowGrams?: number }) {
  const level = stockLevel(grams, lowGrams);
  const styles = {
    ok: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/25",
    low: "bg-[var(--aura-amber)]/20 text-[#f0a65a] ring-[var(--aura-amber)]/40",
    out: "bg-red-500/15 text-red-300 ring-red-400/25",
  }[level];
  return (
    <span
      className={`inline-flex min-w-[4.5rem] justify-center rounded-md px-2 py-1 text-xs font-semibold tabular-nums ring-1 ring-inset ${styles}`}
    >
      {grams.toLocaleString("ru-RU")} г
    </span>
  );
}

/** Fallback step when pack size is not filled in yet — better a working ± than a missing control. */
const DEFAULT_STEP_GRAMS = 50;

export function StockStepper({
  disabled,
  onAdjust,
  packGrams,
}: {
  disabled?: boolean;
  onAdjust: (delta: number) => void;
  /** When set, each tap adds or removes one pack of this size. */
  packGrams?: number;
}) {
  const fromPack = packGrams && packGrams > 0 ? packGrams : 0;
  const step = fromPack || DEFAULT_STEP_GRAMS;
  const labelUnit = fromPack ? `1 пачку, ${step} г` : `${step} г (грамовка не указана)`;
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onAdjust(-step)}
        className="stash-hit flex h-10 min-w-10 items-center justify-center gap-0.5 rounded-lg border border-white/20 bg-white/5 px-2 text-xs text-[var(--aura-white)]/90 disabled:opacity-40 md:h-8 md:min-w-8"
        aria-label={`Списать ${labelUnit}`}
      >
        <Minus className="size-3.5" aria-hidden />
        <span className="tabular-nums">{fromPack ? "1" : step}</span>
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onAdjust(step)}
        className="stash-hit flex h-10 min-w-10 items-center justify-center gap-0.5 rounded-lg border border-[var(--aura-amber)]/55 bg-[var(--aura-amber)]/15 px-2 text-xs font-medium text-[#f0a65a] disabled:opacity-40 md:h-8 md:min-w-8"
        aria-label={`Добавить ${labelUnit}`}
      >
        <Plus className="size-3.5" aria-hidden />
        <span className="tabular-nums">{fromPack ? "1" : step}</span>
      </button>
    </div>
  );
}
