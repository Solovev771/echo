"use client";

import { stashFetch } from "@/stash/client-fetch";
import { Check, Copy, Download, Loader2 } from "lucide-react";
import { useState } from "react";

/** Keep in sync with ORDER_LIST_MAX_GRAMS in stash/order-list.ts */
const ORDER_MAX_G = 100;

export function OrderListCard({
  venueSlug,
  total,
  brandCount,
  brandId,
  brandName,
  dense = false,
}: {
  venueSlug: string;
  total: number;
  brandCount: number;
  /** When set, list is only this brand. */
  brandId?: string;
  brandName?: string;
  /** Phone brand shelf: shorter copy; keep CTAs at h-11 (≥44). */
  dense?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);

  const query =
    `/api/stash/order-list?venue=${encodeURIComponent(venueSlug)}` +
    (brandId ? `&brand=${encodeURIComponent(brandId)}` : "");

  const title = brandName ? `Заказ · ${brandName}` : "Заказ по точке";
  const hint = brandName
    ? `Только этот бренд: остаток ${ORDER_MAX_G} г и меньше.`
    : `Вся точка: всё с остатком ${ORDER_MAX_G} г и меньше, бренд за брендом.`;

  async function loadText() {
    const res = await stashFetch(query);
    if (!res.ok) throw new Error("Не удалось получить список");
    return res.text();
  }

  async function copyAll() {
    setError("");
    setBusy(true);
    try {
      const text = preview ?? (await loadText());
      await navigator.clipboard.writeText(text);
      // Preview + label only after clipboard succeeds (phone QA: avoid silent «spinner → same icon»).
      if (!preview) setPreview(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3500);
    } catch {
      setError("Не удалось скопировать — скачайте файл");
    } finally {
      setBusy(false);
    }
  }

  async function showPreview() {
    if (busy) return;
    if (preview) {
      setPreview(null);
      return;
    }
    setError("");
    setBusy(true);
    try {
      setPreview(await loadText());
    } catch {
      setError("Не удалось открыть список");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="zakaz"
      className={`scroll-mt-24 overflow-hidden border border-[#f0a65a]/35 bg-[#121110]/85 ${
        dense ? "rounded-xl" : "rounded-2xl"
      }`}
    >
      <div className={`border-b border-white/8 ${dense ? "px-3 py-2" : "px-4 py-3.5"}`}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={`font-semibold ${dense ? "text-sm" : ""}`}>{title}</h2>
          <p className="shrink-0 text-xs text-[var(--aura-muted)] tabular-nums">
            {total === 0
              ? "пусто"
              : brandId
                ? `${total} поз.`
                : `${total} · ${brandCount} бр.`}
          </p>
        </div>
        {dense ? null : <p className="mt-1 text-sm text-[var(--aura-muted)]">{hint}</p>}
      </div>
      <div className={`flex flex-wrap gap-1.5 ${dense ? "px-2.5 py-2" : "gap-2 px-4 py-3"}`}>
        <button
          type="button"
          onClick={copyAll}
          disabled={busy || total === 0}
          className="stash-hit inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-transparent bg-[var(--aura-glow)] px-3 text-sm font-semibold text-black hover:brightness-110 disabled:opacity-50 sm:flex-none"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : copied ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {copied ? "Скопировано" : "Скопировать"}
        </button>
        <a
          href={query}
          download
          aria-label="Скачать список на заказ в формате txt"
          className="stash-hit inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-3 text-sm font-medium sm:flex-none"
        >
          <Download className="size-4" aria-hidden />
          Скачать .txt
        </a>
        {total > 0 ? (
          <button
            type="button"
            onClick={showPreview}
            disabled={busy}
            aria-expanded={Boolean(preview)}
            className="stash-hit inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-transparent px-3 text-sm text-[var(--aura-muted)] disabled:opacity-50 sm:w-auto"
          >
            {preview ? "Скрыть текст" : "Показать текст"}
          </button>
        ) : null}
      </div>
      {error ? <p className="px-3 pb-2 text-sm text-red-400 md:px-4">{error}</p> : null}
      {preview ? (
        <pre className="max-h-80 overflow-auto border-t border-white/8 bg-black/35 px-3 py-2.5 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-[var(--aura-white)]/90 md:px-4 md:py-3">
          {preview}
        </pre>
      ) : null}
    </section>
  );
}
