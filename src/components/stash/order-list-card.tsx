"use client";

import { Check, Copy, Download } from "lucide-react";
import { useState } from "react";

export function OrderListCard({
  venueSlug,
  text,
  total,
  brandCount,
}: {
  venueSlug: string;
  text: string;
  total: number;
  brandCount: number;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function copyAll() {
    setError("");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Не удалось скопировать — скачайте файл");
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
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--aura-glow)] px-3 text-sm font-semibold text-black active:scale-[0.98] sm:flex-none"
        >
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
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
      </div>
      {error ? <p className="px-4 pb-2 text-sm text-red-400">{error}</p> : null}
      <pre className="max-h-80 overflow-auto border-t border-white/8 bg-black/35 px-4 py-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-[var(--aura-white)]/90">
        {text}
      </pre>
    </section>
  );
}
