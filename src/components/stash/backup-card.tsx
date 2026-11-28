"use client";

import { Download, HardDriveDownload, Loader2, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorText, PrimaryButton } from "@/components/stash/kit";

export type BackupItem = {
  id: string;
  createdAt: number;
  bytes: number;
  rows: number;
  source: string;
  note: string | null;
};

const whenFmt = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function sourceLabel(source: string) {
  if (source === "cron") return "по расписанию";
  if (source === "manual") return "вручную";
  return source;
}

export function BackupCard({ initial }: { initial: BackupItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = items[0] ?? null;

  async function runBackup() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/stash/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "Из раздела Сотрудники" }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; backup?: BackupItem; error?: string }
        | null;
      if (!res.ok || !data?.backup) {
        setError(data?.error || "Не удалось сделать бэкап");
        return;
      }
      setItems((prev) => [data.backup!, ...prev.filter((b) => b.id !== data.backup!.id)].slice(0, 21));
      router.refresh();
    } catch {
      setError("Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-[#121110]/85 p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] tracking-[0.2em] text-[var(--aura-muted)] uppercase">Резервные копии</p>
          <h2 className="mt-1 text-lg font-semibold">Чтобы не потерять склад</h2>
          <p className="mt-1 max-w-xl text-sm text-[var(--aura-muted)]">
            Каждую ночь в 06:00 по Москве сайт сам сохраняет снимок базы. Храним последние 21 день.
            Скачайте файл себе на компьютер — так копия будет и вне облака.
          </p>
        </div>
        <HardDriveDownload className="size-8 text-[#f0a65a]" aria-hidden />
      </div>

      <div className="mt-4 rounded-xl border border-white/8 bg-black/25 px-3 py-3">
        {latest ? (
          <>
            <p className="text-sm font-medium">
              Последний: {whenFmt.format(new Date(latest.createdAt))}{" "}
              <span className="text-[var(--aura-muted)]">(МСК)</span>
            </p>
            <p className="mt-1 text-xs text-[var(--aura-muted)]">
              {formatBytes(latest.bytes)} · {latest.rows} строк · {sourceLabel(latest.source)}
              {latest.note ? ` · ${latest.note}` : ""}
            </p>
          </>
        ) : (
          <p className="text-sm text-[var(--aura-muted)]">Пока копий нет — сделайте первую вручную.</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <PrimaryButton type="button" disabled={busy} onClick={runBackup} className="gap-2">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}
          {busy ? "Сохраняю…" : "Сделать сейчас"}
        </PrimaryButton>
        {latest ? (
          <a
            href={`/api/stash/backup/download?id=${encodeURIComponent(latest.id)}`}
            className="stash-hit inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-4 text-sm md:h-10"
          >
            <Download className="size-4" aria-hidden />
            Скачать последний
          </a>
        ) : null}
      </div>

      {error ? (
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      ) : null}

      {items.length > 1 ? (
        <ul className="mt-4 max-h-48 space-y-1.5 overflow-y-auto text-sm">
          {items.slice(0, 8).map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 border-t border-white/6 pt-1.5">
              <span className="min-w-0 truncate text-[var(--aura-muted)]">
                {whenFmt.format(new Date(item.createdAt))} · {formatBytes(item.bytes)}
              </span>
              <a
                href={`/api/stash/backup/download?id=${encodeURIComponent(item.id)}`}
                className="stash-hit shrink-0 rounded-lg px-2 py-1 text-xs text-[#f0a65a] hover:bg-white/5"
              >
                Скачать
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
