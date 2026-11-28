"use client";

import { Check, Copy, Download, Loader2 } from "lucide-react";
import { useState } from "react";

export function OrderListCard({
  venueSlug,
  total,
  brandCount,
}: {
  venueSlug: string;
  total: number;
  brandCount: number;
}) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<string | null>(null);

  async function loadText() {
    const res = await fetch(`/api/stash/order-list?venue=${encodeURIComponent(venueSlug)}`);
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
        <h2 className="font-semibold">Список на заказ</h2>
        <p className="mt-1 text-sm text-[var(--aura-muted)]">
          Автоматически: всё с остатком 100 г и меньше, бренд за брендом. Скопируйте или скачайте
          файл.
        </p>
        <p className="mt-2 text-xs text-[var(--aura-muted)]">
          {total === 0
            ? "Сейчас заказывать нечего"
            : `${total} поз. · ${brandCount} бренд.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 px-4 py-3">
        <button
          type="button"
          onClick={copyAll}
          disabled={busy || total === 0}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--aura-glow)] px-3 text-sm font-semibold text-black active:scale-[0.98] disabled:opacity-50 sm:flex-none"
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
          href={`/api/stash/order-list?venue=${encodeURIComponent(venueSlug)}`}
          download
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-3 text-sm font-medium transition hover:bg-white/10 active:scale-[0.98] sm:flex-none"
        >
          <Download className="size-4" aria-hidden />
          Скачать .txt
        </a>
        {total > 0 && !preview ? (
          <button
            type="button"
            onClick={showPreview}
            disabled={busy}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-transparent px-3 text-sm text-[var(--aura-muted)] transition hover:bg-white/5 disabled:opacity-50 sm:w-auto"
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
