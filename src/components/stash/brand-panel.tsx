"use client";

import { stashFetch } from "@/stash/client-fetch";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SearchInput } from "@/components/stash/brand-table";
import { FlavorControls, PackPicker } from "@/components/stash/flavor-actions";
import { sortByStockGrams, type GramsSortDir } from "@/stash/grams-sort";
import { formatPerGram, formatPrice, parsePriceKopecks } from "@/stash/packs";
import { stockLevel, type StockLevel } from "@/stash/stock-level";

type FlavorRow = {
  id: string;
  name: string;
  grams: number;
  lineName: string;
  packGrams: number;
  priceKopecks: number | null;
};

type Filter = "all" | "order" | Exclude<StockLevel, "ok">;
/** Sort shelf by available grams — never by price. */
type GramsSort = "default" | GramsSortDir;

/** Keep in sync with ORDER_LIST_MAX_GRAMS */
const ORDER_MAX_G = 100;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Все" },
  { key: "order", label: "Заказ" },
  { key: "low", label: "Мало" },
  { key: "out", label: "Нет" },
];

const GRAMS_SORTS: { key: GramsSort; label: string; short: string; Icon: typeof ArrowDownWideNarrow }[] = [
  { key: "desc", label: "По убыванию количества", short: "Больше → меньше", Icon: ArrowDownWideNarrow },
  { key: "asc", label: "По нарастанию количества", short: "Меньше → больше", Icon: ArrowUpNarrowWide },
];

/** Page sizes. Default 10 fills a dense phone fold after chrome; 5 stays available. */
const PAGE_SIZES = [5, 10, 20, 50] as const;
const DEFAULT_PAGE_SIZE: (typeof PAGE_SIZES)[number] = 10;

export function BrandPanel({
  venueSlug,
  brandId,
  initialFlavors,
  lowGrams,
}: {
  venueSlug: string;
  brandId: string;
  initialFlavors: FlavorRow[];
  lowGrams: number;
}) {
  const [shelf, setShelf] = useState(initialFlavors);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [gramsSort, setGramsSort] = useState<GramsSort>("default");
  const [name, setName] = useState("");
  const [lineName, setLineName] = useState("");
  const [pack, setPack] = useState(0);
  const [price, setPrice] = useState("");
  const [lineFilter, setLineFilter] = useState("all");
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  /** Phone: keep «Новая позиция» collapsed so shelf list is above the fold. */
  const [addOpen, setAddOpen] = useState(false);
  const syncing = useRef(false);
  const shelfRef = useRef(shelf);
  shelfRef.current = shelf;

  useEffect(() => {
    setShelf(initialFlavors);
  }, [initialFlavors]);

  // Drop ghost rows when another session deleted a flavor (or bfcache restored this page).
  useEffect(() => {
    async function syncShelf() {
      if (document.visibilityState !== "visible" || syncing.current) return;
      syncing.current = true;
      try {
        const res = await stashFetch(
          `/api/stash/flavors?venue=${encodeURIComponent(venueSlug)}&brand=${encodeURIComponent(brandId)}`,
        );
        const data = (await res.json().catch(() => null)) as
          | { ok?: boolean; rows?: FlavorRow[] }
          | null;
        if (!res.ok || !data?.ok || !Array.isArray(data.rows)) return;

        const next = data.rows;
        const nextIds = new Set(next.map((r) => r.id));
        const prev = shelfRef.current;
        const prevIds = new Set(prev.map((r) => r.id));
        const membershipChanged =
          nextIds.size !== prevIds.size || [...prevIds].some((id) => !nextIds.has(id));

        if (membershipChanged) {
          // Stats / заказ card above this panel are SSR — hard reload keeps them honest.
          window.location.reload();
          return;
        }

        const gramsChanged = next.some((row) => {
          const was = prev.find((f) => f.id === row.id);
          return !was || was.grams !== row.grams;
        });
        if (gramsChanged) setShelf(next);
      } catch {
        // Offline / VPN blip — keep the open shelf; next focus will retry.
      } finally {
        syncing.current = false;
      }
    }

    function onVisible() {
      void syncShelf();
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) void syncShelf();
    }

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("pageshow", onPageShow);
    // Stay-open shelf (QA: ghost row for >1 min) — light poll, no soft RSC.
    const timer = window.setInterval(onVisible, 20_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.clearInterval(timer);
    };
  }, [venueSlug, brandId]);

  const counts = useMemo(() => {
    const c = { all: shelf.length, order: 0, low: 0, out: 0 };
    for (const f of shelf) {
      if (f.grams <= ORDER_MAX_G) c.order += 1;
      const level = stockLevel(f.grams, lowGrams);
      if (level !== "ok") c[level] += 1;
    }
    return c;
  }, [shelf, lowGrams]);

  const lineOptions = useMemo(
    () =>
      [...new Set(shelf.map((f) => f.lineName).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "ru"),
      ),
    [shelf],
  );

  const flavors = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = shelf.filter((f) => {
      const levelOk =
        filter === "all"
          ? true
          : filter === "order"
            ? f.grams <= ORDER_MAX_G
            : stockLevel(f.grams, lowGrams) === filter;
      return (
        levelOk &&
        (lineFilter === "all" || f.lineName === lineFilter) &&
        (!needle || `${f.lineName} ${f.name}`.toLowerCase().includes(needle))
      );
    });
    if (gramsSort === "default") return filtered;
    // desc = high→low, asc = low→high (numeric grams only)
    return sortByStockGrams(filtered, (f) => f.grams, gramsSort);
  }, [shelf, q, filter, lineFilter, lowGrams, gramsSort]);

  function dropFlavor(flavorId: string) {
    setShelf((prev) => prev.filter((f) => f.id !== flavorId));
    // Reload so SSR заказ / stats above the list match the pruned shelf.
    window.location.reload();
  }

  const pageCount = Math.max(1, Math.ceil(flavors.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * pageSize;
  const visibleFlavors = flavors.slice(pageStart, pageStart + pageSize);

  function choosePageSize(next: (typeof PAGE_SIZES)[number]) {
    setPageSize(next);
    setPage(0);
  }

  const priceKopecks = parsePriceKopecks(price);
  const canCreate = Boolean(name.trim() && lineName.trim() && pack && priceKopecks !== null);

  async function addFlavor(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    setAddError("");
    try {
      const res = await stashFetch("/api/stash/flavors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueSlug,
          brandId,
          name,
          lineName,
          packGrams: pack,
          priceKopecks,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setAddError(data.error || "Не удалось добавить");
        return;
      }
      setName("");
      setPrice("");
      window.location.reload();
    } catch {
      setAddError("Нет связи с сервером");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-3 md:space-y-4">
      <div className="rounded-2xl border border-white/10 bg-[#121110]/85">
        <button
          type="button"
          aria-expanded={addOpen}
          onClick={() => setAddOpen((v) => !v)}
          className="stash-hit flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border border-transparent px-3 py-2.5 text-left md:hidden"
        >
          <span className="text-[11px] tracking-[0.16em] text-[var(--aura-muted)] uppercase">
            Новая позиция
          </span>
          <Plus
            className={`size-4 text-[#f0a65a] transition ${addOpen ? "rotate-45" : ""}`}
            aria-hidden
          />
        </button>
        <form
          onSubmit={addFlavor}
          className={`space-y-3 p-3 pt-0 md:block md:pt-3 ${addOpen ? "block" : "hidden"}`}
        >
          <p className="hidden px-1 text-[11px] tracking-[0.16em] text-[var(--aura-muted)] uppercase md:block">
            Новая позиция
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={lineName}
              onChange={(e) => setLineName(e.target.value)}
              placeholder="Линейка, например Core"
              list="brand-lines"
              required
              maxLength={40}
              className="h-11 rounded-xl border border-white/12 bg-black/40 px-3 text-base outline-none placeholder:text-[var(--aura-muted)]/70 focus:border-[var(--aura-amber)] md:h-10 md:text-sm"
            />
            <datalist id="brand-lines">
              {lineOptions.map((line) => (
                <option key={line} value={line} />
              ))}
            </datalist>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Аромат"
              required
              maxLength={80}
              className="h-11 rounded-xl border border-white/12 bg-black/40 px-3 text-base outline-none placeholder:text-[var(--aura-muted)]/70 focus:border-[var(--aura-amber)] md:h-10 md:text-sm"
            />
          </div>
          <PackPicker value={pack} onChange={setPack} />
          <div className="flex gap-2">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Цена за пачку</span>
              <input
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                inputMode="decimal"
                placeholder="Цена за 1 пачку"
                className="h-11 w-full rounded-xl border border-white/12 bg-black/40 px-3 pr-8 text-base outline-none placeholder:text-[var(--aura-muted)]/70 focus:border-[var(--aura-amber)] md:h-10 md:text-sm"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-[var(--aura-muted)]">
                ₽
              </span>
            </label>
            <button
              type="submit"
              disabled={adding || !canCreate}
              className="stash-hit flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-transparent bg-[var(--aura-glow)] px-4 text-sm font-semibold text-black transition hover:brightness-110 active:scale-95 disabled:opacity-50 md:h-10"
            >
              <Plus className="size-4" aria-hidden />
              <span className="hidden sm:inline">{adding ? "Добавляю…" : "Добавить"}</span>
            </button>
          </div>
        </form>
      </div>
      {addError ? <p className="text-sm text-red-400">{addError}</p> : null}

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
        <div className="flex flex-col gap-3 border-b border-white/8 p-3 md:flex-row md:items-center md:justify-between md:p-4">
          <SearchInput
            value={q}
            onChange={(value) => {
              setQ(value);
              setPage(0);
            }}
            placeholder="Поиск аромата"
          />
          <div className="flex gap-1.5" role="tablist" aria-label="Фильтр остатков">
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setFilter(f.key);
                    setPage(0);
                  }}
                  className={`stash-hit flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 text-sm md:h-9 md:flex-none ${
                    active
                      ? "border-[var(--aura-amber)]/35 bg-[var(--aura-amber)]/20 text-[#f0a65a] ring-1 ring-inset ring-[var(--aura-amber)]/40"
                      : "bg-white/5 text-[var(--aura-white)]/75"
                  }`}
                >
                  {f.label}
                  <span className="text-xs tabular-nums opacity-70">{counts[f.key]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="flex gap-1.5 border-b border-white/8 px-3 py-2"
          role="group"
          aria-label="Сортировка по количеству на складе"
        >
          {GRAMS_SORTS.map(({ key, label, short, Icon }) => {
            const active = gramsSort === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                title={label}
                onClick={() => {
                  setGramsSort((prev) => (prev === key ? "default" : key));
                  setPage(0);
                }}
                className={`stash-hit flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border border-transparent px-1.5 text-xs leading-tight md:h-9 md:flex-none md:gap-1.5 md:px-3 md:text-sm ${
                  active
                    ? "border-[var(--aura-amber)]/35 bg-[var(--aura-amber)]/20 text-[#f0a65a] ring-1 ring-inset ring-[var(--aura-amber)]/40"
                    : "bg-white/5 text-[var(--aura-white)]/75"
                }`}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden />
                <span className="text-center whitespace-normal">{short}</span>
              </button>
            );
          })}
        </div>

        {lineOptions.length > 0 ? (
          <div className="flex gap-1.5 overflow-x-auto border-b border-white/8 px-3 py-2">
            {["all", ...lineOptions].map((line) => {
              const active = lineFilter === line;
              return (
                <button
                  key={line}
                  type="button"
                  onClick={() => {
                    setLineFilter(line);
                    setPage(0);
                  }}
                  className={`stash-hit h-11 shrink-0 rounded-lg border border-transparent px-3 text-sm md:h-9 ${
                    active
                      ? "bg-white/12 text-[var(--aura-white)]"
                      : "text-[var(--aura-muted)]"
                  }`}
                >
                  {line === "all" ? "Все линейки" : line}
                </button>
              );
            })}
          </div>
        ) : null}

        {flavors.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-[var(--aura-muted)]">
            {shelf.length === 0
              ? "Ароматов пока нет — добавьте первый выше."
              : "Под фильтр ничего не попало."}
          </p>
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1fr)_6rem_auto] gap-4 px-4 pt-3 pb-2 text-[11px] tracking-[0.12em] text-[var(--aura-muted)] uppercase md:grid">
              <span>Аромат</span>
              <span className="text-center">Остаток</span>
              <span className="w-[9rem] text-right">Изменить</span>
            </div>
            <ul>
              {visibleFlavors.map((flavor) => (
                <li
                  key={flavor.id}
                  className="stash-row flex items-center gap-1.5 border-t border-white/6 px-3 py-1.5 md:grid md:grid-cols-[minmax(0,1fr)_6rem_auto] md:gap-4 md:px-4 md:py-2.5"
                >
                  <span className="min-w-0 flex-1">
                    {flavor.lineName ? (
                      <span className="mb-0.5 hidden truncate text-[11px] tracking-[0.08em] text-[var(--aura-muted)] uppercase md:block">
                        {flavor.lineName}
                      </span>
                    ) : (
                      <span className="mb-0.5 hidden text-[11px] text-[var(--aura-amber)] md:block">
                        Без линейки
                      </span>
                    )}
                    <span className="truncate text-sm font-medium">{flavor.name}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-[var(--aura-muted)] tabular-nums md:text-xs">
                      {flavor.lineName ? (
                        <span className="md:hidden">{flavor.lineName} · </span>
                      ) : (
                        <span className="text-[var(--aura-amber)] md:hidden">без лин. · </span>
                      )}
                      {flavor.packGrams ? (
                        <>
                          {flavor.packGrams}
                          <span className="ml-0.5 font-black tracking-tight text-[#f0a65a]/85">Г</span>
                        </>
                      ) : (
                        "грамовка ?"
                      )}
                      {" · "}
                      {formatPrice(flavor.priceKopecks)}
                      {flavor.priceKopecks != null && flavor.packGrams
                        ? ` · ${formatPerGram(flavor.priceKopecks, flavor.packGrams)}`
                        : ""}
                    </span>
                  </span>
                  <FlavorControls
                    venueSlug={venueSlug}
                    flavor={flavor}
                    lowGrams={lowGrams}
                    onFlavorGone={dropFlavor}
                  />
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex flex-col gap-2 border-t border-white/8 px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between md:gap-3 md:px-3 md:py-3">
          <p className="text-xs text-[var(--aura-muted)]">
            {flavors.length === 0
              ? "Нет позиций"
              : `${pageStart + 1}–${pageStart + visibleFlavors.length} из ${flavors.length}`}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-0.5" role="group" aria-label="Сколько позиций на странице">
              {PAGE_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={pageSize === size}
                  onClick={() => choosePageSize(size)}
                  className={`stash-hit h-11 min-w-11 rounded-lg border border-transparent px-2 text-sm tabular-nums md:h-10 md:min-w-10 ${
                    pageSize === size
                      ? "bg-[var(--aura-amber)]/20 text-[#f0a65a] ring-1 ring-inset ring-[var(--aura-amber)]/40"
                      : "bg-white/5 text-[var(--aura-muted)]"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
                className="stash-hit h-11 rounded-lg border border-transparent bg-white/5 px-3 text-sm disabled:opacity-40 md:h-10"
              >
                Назад
              </button>
              <span className="min-w-12 text-center text-xs text-[var(--aura-muted)] tabular-nums">
                {currentPage + 1}/{pageCount}
              </span>
              <button
                type="button"
                disabled={currentPage >= pageCount - 1}
                onClick={() => setPage(currentPage + 1)}
                className="stash-hit h-11 rounded-lg border border-transparent bg-white/5 px-3 text-sm disabled:opacity-40 md:h-10"
              >
                Дальше
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
