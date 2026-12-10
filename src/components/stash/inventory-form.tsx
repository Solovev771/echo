"use client";

import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { AuraDialog, DangerButton, SecondaryButton } from "@/components/stash/kit";
import { formatGrams } from "@/stash/stock-level";

export type InventoryRow = {
  id: string;
  name: string;
  brandId: string;
  brandName: string;
  lineName: string;
  packGrams: number;
  grams: number;
};

const MAX_GRAMS = 100_000;
const BATCH = 100;

function parseGrams(raw: string): number | null {
  const text = raw.trim().replace(/\s/g, "");
  if (!text) return null;
  if (!/^\d+$/.test(text)) return NaN;
  const value = Number(text);
  return value > MAX_GRAMS ? NaN : value;
}

export function InventoryForm({ venueSlug, rows }: { venueSlug: string; rows: InventoryRow[] }) {
  const [current, setCurrent] = useState(() => new Map(rows.map((r) => [r.id, r.grams])));
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [brandId, setBrandId] = useState<string>("all");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedCount, setSavedCount] = useState(0);
  const [confirming, setConfirming] = useState(false);

  const brands = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of rows) if (!seen.has(r.brandId)) seen.set(r.brandId, r.brandName);
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [rows]);

  const changes = useMemo(() => {
    const list: { flavorId: string; grams: number }[] = [];
    const zeroed: InventoryRow[] = [];
    let invalid = 0;
    for (const row of rows) {
      // An empty field means the position is not on the shelf.
      const value = parseGrams(draft[row.id] ?? "") ?? 0;
      if (Number.isNaN(value)) {
        invalid += 1;
        continue;
      }
      if (value === current.get(row.id)) continue;
      list.push({ flavorId: row.id, grams: value });
      if (value === 0 && !(draft[row.id] ?? "").trim()) zeroed.push(row);
    }
    return { list, zeroed, invalid };
  }, [rows, draft, current]);

  const changedIds = useMemo(() => new Set(changes.list.map((c) => c.flavorId)), [changes]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (brandId !== "all" && r.brandId !== brandId) return false;
      if (onlyChanged && !changedIds.has(r.id)) return false;
      if (!needle) return true;
      return `${r.brandName} ${r.lineName} ${r.name}`.toLowerCase().includes(needle);
    });
  }, [rows, brandId, onlyChanged, changedIds, query]);

  const groups = useMemo(() => {
    const out: { brandId: string; brandName: string; items: InventoryRow[] }[] = [];
    for (const r of visible) {
      const last = out[out.length - 1];
      if (last && last.brandId === r.brandId) last.items.push(r);
      else out.push({ brandId: r.brandId, brandName: r.brandName, items: [r] });
    }
    return out;
  }, [visible]);

  function requestSave() {
    if (changes.list.length === 0 || changes.invalid > 0) return;
    if (changes.zeroed.length > 0) setConfirming(true);
    else void save();
  }

  async function save() {
    if (changes.list.length === 0 || changes.invalid > 0) return;
    setConfirming(false);
    setBusy(true);
    setError("");
    try {
      const next = new Map(current);
      const { stashJson } = await import("@/stash/client-fetch");
      for (let i = 0; i < changes.list.length; i += BATCH) {
        const result = await stashJson<{ error?: string; saved?: Record<string, number> }>(
          "/api/stash/inventory",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ venueSlug, counts: changes.list.slice(i, i + BATCH) }),
          },
          30_000,
        );
        if (!result.ok) throw new Error(result.error);
        for (const [id, grams] of Object.entries(result.data.saved ?? {})) next.set(id, grams);
      }
      setCurrent(next);
      setSavedCount(changes.list.length);
      setOnlyChanged(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Нет связи с сервером");
    } finally {
      setBusy(false);
    }
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-white/10 bg-black/30 px-4 py-6 text-sm text-[var(--aura-muted)]">
        На этой точке пока нет позиций. Добавьте их через поставку или в бренде.
      </p>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="space-y-2.5">
        <label className="relative block">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--aura-muted)]"
            aria-hidden
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск: бренд, линейка или вкус"
            className="h-11 w-full rounded-xl border border-white/12 bg-black/40 pr-3 pl-9 text-base outline-none placeholder:text-[var(--aura-muted)]/70 focus:border-[var(--aura-amber)] md:h-10 md:text-sm"
          />
        </label>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          <Chip active={brandId === "all" && !onlyChanged} onClick={() => { setBrandId("all"); setOnlyChanged(false); }}>
            Все · {rows.length}
          </Chip>
          {changes.list.length > 0 ? (
            <Chip active={onlyChanged} onClick={() => setOnlyChanged((v) => !v)}>
              Изменённые · {changes.list.length}
            </Chip>
          ) : null}
          {brands.map((b) => (
            <Chip key={b.id} active={brandId === b.id} onClick={() => setBrandId(b.id)}>
              {b.name}
            </Chip>
          ))}
        </div>
      </div>

      {savedCount > 0 && changes.list.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-500/12 px-4 py-3 text-sm text-emerald-300 ring-1 ring-inset ring-emerald-400/25">
          <Check className="size-4" aria-hidden />
          Сохранено позиций: {savedCount}. Видно в «Журнале».
        </p>
      ) : null}

      {groups.length === 0 ? (
        <p className="px-1 text-sm text-[var(--aura-muted)]">Ничего не нашлось.</p>
      ) : (
        groups.map((group) => (
          <section key={group.brandId} className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
            <h2 className="border-b border-white/8 px-4 py-2.5 text-sm font-semibold">{group.brandName}</h2>
            <ul>
              {group.items.map((row) => {
                const raw = draft[row.id] ?? "";
                const parsed = parseGrams(raw);
                const bad = parsed !== null && Number.isNaN(parsed);
                const changed = changedIds.has(row.id);
                const was = current.get(row.id) ?? 0;
                return (
                  <li
                    key={row.id}
                    className={`flex items-center gap-3 border-t border-white/6 px-4 py-2.5 first:border-t-0 ${
                      changed ? "bg-[var(--aura-amber)]/8" : ""
                    }`}
                  >
                    <label htmlFor={`inv-${row.id}`} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{row.name}</span>
                      <span className="block truncate text-xs text-[var(--aura-muted)]">
                        {[row.lineName, row.packGrams ? `${row.packGrams} г пачка` : ""].filter(Boolean).join(" · ") ||
                          "—"}
                        {" · сейчас "}
                        <span className="tabular-nums">{formatGrams(was)}</span>
                      </span>
                    </label>
                    <div className="relative w-28 shrink-0">
                      <input
                        id={`inv-${row.id}`}
                        type="text"
                        inputMode="numeric"
                        enterKeyHint="next"
                        autoComplete="off"
                        value={raw}
                        placeholder={was > 0 ? "нет" : "0"}
                        onChange={(e) => setDraft((d) => ({ ...d, [row.id]: e.target.value }))}
                        className={`h-11 w-full rounded-lg border bg-black/40 pr-8 pl-3 text-right text-base font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-[var(--aura-muted)]/60 focus:border-[var(--aura-amber)] md:h-10 ${
                          bad ? "border-red-400/70" : changed ? "border-[var(--aura-amber)]/60" : "border-white/12"
                        }`}
                      />
                      <span
                        className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[15px] font-black leading-none tracking-tight text-[#f0a65a]/90"
                        aria-hidden
                      >
                        Г
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-white/10 bg-[#0b0b0b]/95 px-4 py-3 backdrop-blur md:sticky md:bottom-0 md:mx-0 md:rounded-xl md:border md:px-4">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-[var(--aura-muted)]">
            {error ? (
              <span className="text-red-400">{error}</span>
            ) : changes.invalid > 0 ? (
              <span className="text-red-400">Только целые граммы, до 100 000</span>
            ) : changes.list.length > 0 ? (
              <>
                Изменится:{" "}
                <span className="font-semibold text-[var(--aura-white)] tabular-nums">{changes.list.length}</span>
                {changes.zeroed.length > 0 ? (
                  <span className="block text-xs">
                    из них «нет» (пусто): <span className="tabular-nums">{changes.zeroed.length}</span>
                  </span>
                ) : null}
              </>
            ) : (
              "Впишите факт. Пусто — нет на полке"
            )}
          </p>
          <button
            type="button"
            onClick={requestSave}
            disabled={busy || changes.list.length === 0 || changes.invalid > 0}
            className="h-11 shrink-0 rounded-xl bg-[var(--aura-glow)] px-5 text-sm font-semibold text-black transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50 md:h-10"
          >
            {busy ? "Сохраняю…" : "Сохранить"}
          </button>
        </div>
      </div>

      <AuraDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Обнулить ${changes.zeroed.length} ${plural(changes.zeroed.length)}?`}
        description="Оставили пустым — этих позиций нет на полке. Остаток станет 0 г."
      >
        <ul className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-black/30 p-3 text-sm">
          {changes.zeroed.slice(0, 60).map((r) => (
            <li key={r.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                <span className="text-[var(--aura-muted)]">{r.brandName} · </span>
                {r.name}
              </span>
              <span className="shrink-0 text-[var(--aura-muted)] tabular-nums">
                {formatGrams(current.get(r.id) ?? 0)} → 0
              </span>
            </li>
          ))}
          {changes.zeroed.length > 60 ? (
            <li className="text-[var(--aura-muted)]">и ещё {changes.zeroed.length - 60}…</li>
          ) : null}
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton type="button" onClick={() => setConfirming(false)}>
            Вернуться
          </SecondaryButton>
          <DangerButton type="button" onClick={() => void save()} disabled={busy}>
            Да, сохранить
          </DangerButton>
        </div>
      </AuraDialog>
    </div>
  );
}

function plural(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "позицию";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "позиции";
  return "позиций";
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-9 shrink-0 rounded-full border px-3 text-sm whitespace-nowrap transition ${
        active
          ? "border-[var(--aura-amber)]/60 bg-[var(--aura-amber)]/20 text-[#f0a65a]"
          : "border-white/12 bg-white/5 text-[var(--aura-white)]/80"
      }`}
    >
      {children}
    </button>
  );
}
