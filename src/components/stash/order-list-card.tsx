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
}: {
  venueSlug: string;
  total: number;
  brandCount: number;
  /** When set, list is only this brand. */
  brandId?: string;
  brandName?: string;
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
      if (!preview) setPreview(text);
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Не удалось скопировать — скачайте файл");
    } finally {
      setBusy(false);
    }
  }

  async function showPreview() {
    if (preview || busy) return;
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
      className="scroll-mt-24 overflow-hidden rounded-2xl border border-[#f0a65a]/35 bg-[#121110]/85"
    >
      <div className="border-b border-white/8 px-4 py-3.5">
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">{hint}</p>
        <p className="mt-2 text-xs text-[var(--aura-muted)]">
          {total === 0
            ? "Сейчас заказывать нечего"
            : brandId
              ? `${total} поз. в этом бренде`
              : `${total} поз. · ${brandCount} бренд.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 px-4 py-3">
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
        {total > 0 && !preview ? (
          <button
            type="button"
            onClick={showPreview}
            disabled={busy}
            className="stash-hit inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-transparent px-3 text-sm text-[var(--aura-muted)] disabled:opacity-50 sm:w-auto"
          >
            Показать текст
          </button>
        ) : null}
      </div>
      {error ? <p className="px-4 pb-2 text-sm text-red-400">{error}</p> : null}
      {preview ? (
        <pre className="max-h-80 overflow-auto border-t border-white/8 bg-black/35 px-4 py-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-[var(--aura-white)]/90">
          {preview}
        </pre>
      ) : null}
    </section>
  );
}
