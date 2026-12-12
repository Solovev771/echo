"use client";

import {
  ArrowDown,
  ArrowDownWideNarrow,
  ArrowUp,
  ArrowUpNarrowWide,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { compareStockGrams, type GramsSortDir } from "@/stash/grams-sort";
import { formatGrams } from "@/stash/stock-level";

export type BrandRow = {
  id: string;
  name: string;
  flavorCount: number;
  totalGrams: number;
  attention: number;
  orderCount: number;
};

type SortKey = "name" | "flavorCount" | "totalGrams" | "attention" | "orderCount";

const COLUMNS: { key: SortKey; label: string; align: "left" | "right" | "center" }[] = [
  { key: "name", label: "Бренд", align: "left" },
  { key: "flavorCount", label: "Позиций", align: "center" },
  { key: "totalGrams", label: "На складе", align: "right" },
  { key: "orderCount", label: "Заказ", align: "center" },
  { key: "attention", label: "Мало", align: "center" },
];

export function BrandTable({ venueSlug, rows }: { venueSlug: string; rows: BrandRow[] }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: GramsSortDir } | null>(null);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = needle
      ? rows.filter((r) => r.name.toLowerCase().includes(needle))
      : rows;
    if (!sort) return filtered;
    if (sort.key === "totalGrams") {
      // Mobile «Больше → меньше» / «Меньше → больше» and desktop column: grams only.
      return [...filtered].sort((a, b) =>
        compareStockGrams(a.totalGrams, b.totalGrams, sort.dir),
      );
    }
    return [...filtered].sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      const cmp =
        typeof av === "string"
          ? av.localeCompare(bv as string, "ru")
          : (av as number) - (bv as number);
      // Non-grams columns keep legacy 1 | -1 multiplier.
      return cmp * (sort.dir === "asc" ? 1 : -1);
    });
  }, [rows, q, sort]);

  function toggleSort(key: SortKey) {
    setSort((prev) => {
      const first: GramsSortDir = key === "name" ? "asc" : "desc";
      if (!prev || prev.key !== key) return { key, dir: first };
      if (prev.dir === first) return { key, dir: first === "asc" ? "desc" : "asc" };
      return null;
    });
  }

  function setGramsSort(dir: GramsSortDir) {
    setSort((prev) => {
      if (prev?.key === "totalGrams" && prev.dir === dir) return null;
      return { key: "totalGrams", dir };
    });
  }

  const gramsDesc = sort?.key === "totalGrams" && sort.dir === "desc";
  const gramsAsc = sort?.key === "totalGrams" && sort.dir === "asc";

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85">
      <div className="space-y-1.5 border-b border-white/8 p-2.5 md:space-y-0 md:p-4">
        <SearchInput value={q} onChange={setQ} placeholder="Поиск по бренду" />
        <div
          className="flex gap-1.5 md:hidden"
          role="group"
          aria-label="Сортировка по количеству на складе"
        >
          <button
            type="button"
            aria-pressed={gramsDesc}
            title="По убыванию количества"
            onClick={() => setGramsSort("desc")}
            className={`stash-hit flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border border-transparent px-1.5 text-xs leading-tight ${
              gramsDesc
                ? "border-[var(--aura-amber)]/35 bg-[var(--aura-amber)]/20 text-[#f0a65a] ring-1 ring-inset ring-[var(--aura-amber)]/40"
                : "bg-white/5 text-[var(--aura-white)]/75"
            }`}
          >
            <ArrowDownWideNarrow className="size-3.5 shrink-0" aria-hidden />
            <span className="text-center whitespace-normal">Больше → меньше</span>
          </button>
          <button
            type="button"
            aria-pressed={gramsAsc}
            title="По нарастанию количества"
            onClick={() => setGramsSort("asc")}
            className={`stash-hit flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border border-transparent px-1.5 text-xs leading-tight ${
              gramsAsc
                ? "border-[var(--aura-amber)]/35 bg-[var(--aura-amber)]/20 text-[#f0a65a] ring-1 ring-inset ring-[var(--aura-amber)]/40"
                : "bg-white/5 text-[var(--aura-white)]/75"
            }`}
          >
            <ArrowUpNarrowWide className="size-3.5 shrink-0" aria-hidden />
            <span className="text-center whitespace-normal">Меньше → больше</span>
          </button>
        </div>
      </div>

      <div className="hidden md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[11px] tracking-[0.12em] text-[var(--aura-muted)] uppercase">
              {COLUMNS.map((col) => {
                const active = sort?.key === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={`px-4 py-3 font-medium ${
                      col.align === "left"
                        ? "text-left"
                        : col.align === "right"
                          ? "text-right"
                          : "text-center"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className={`stash-hit inline-flex items-center gap-1 rounded-md border border-transparent px-1.5 py-1 uppercase ${
                        active ? "text-[#f0a65a]" : "text-[var(--aura-muted)]"
                      }`}
                    >
                      {col.label}
                      {active ? (
                        sort.dir === "asc" ? (
                          <ArrowUp className="size-3" aria-hidden />
                        ) : (
                          <ArrowDown className="size-3" aria-hidden />
                        )
                      ) : null}
                    </button>
                  </th>
                );
              })}
              <th className="w-10" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const href = `/stash/${venueSlug}/${row.id}`;
              const orderHref = `${href}#zakaz`;
              return (
                <tr key={row.id} className="stash-row border-t border-white/6">
                  <td className="px-4 py-3">
                    <a href={href} className="block font-semibold text-[var(--aura-white)] hover:text-[#f0a65a]">
                      {row.name}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-center tabular-nums text-[var(--aura-white)]/80">
                    <a href={href} className="block">
                      {row.flavorCount || "—"}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <a href={href} className="block">
                      {row.flavorCount ? formatGrams(row.totalGrams) : "—"}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <a href={orderHref} className="inline-flex justify-center" title="Заказ по бренду">
                      <AttentionBadge count={row.orderCount} />
                    </a>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <a href={href} className="inline-flex justify-center">
                      <AttentionBadge count={row.attention} />
                    </a>
                  </td>
                  <td className="pr-4 text-right">
                    <a
                      href={href}
                      aria-label={`Открыть ${row.name}`}
                      className="inline-flex rounded-md p-1 text-[var(--aura-muted)] hover:text-[#f0a65a]"
                    >
                      <ChevronRight className="size-4" />
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="md:hidden">
        {visible.map((row, i) => (
          <li key={row.id} className={i > 0 ? "border-t border-white/6" : undefined}>
            <div className="stash-row flex min-h-11 items-center gap-1.5 px-2.5 py-1">
              <a
                href={`/stash/${venueSlug}/${row.id}`}
                className="stash-hit flex min-h-11 min-w-0 flex-1 items-center rounded-lg border border-transparent px-1.5"
              >
                <span className="flex min-w-0 items-baseline gap-1.5">
                  <span className="truncate text-sm font-semibold">{row.name}</span>
                  <span className="shrink-0 text-[11px] text-[var(--aura-muted)] tabular-nums">
                    {row.flavorCount
                      ? `${row.flavorCount} · ${formatGrams(row.totalGrams)}`
                      : "пусто"}
                  </span>
                </span>
              </a>
              {row.orderCount > 0 ? (
                <a
                  href={`/stash/${venueSlug}/${row.id}#zakaz`}
                  className="stash-hit flex min-h-11 shrink-0 items-center rounded-lg border border-[#f0a65a]/35 bg-[var(--aura-amber)]/15 px-2.5 text-[11px] font-semibold text-[#f0a65a]"
                >
                  Заказ {row.orderCount}
                </a>
              ) : null}
              {row.attention > 0 ? (
                <a
                  href={`/stash/${venueSlug}/${row.id}`}
                  aria-label={`Мало / нет: ${row.attention}, открыть ${row.name}`}
                  className="stash-hit flex size-11 shrink-0 items-center justify-center rounded-lg border border-transparent"
                >
                  <AttentionBadge count={row.attention} />
                </a>
              ) : null}
              <a
                href={`/stash/${venueSlug}/${row.id}`}
                aria-label={`Открыть ${row.name}`}
                className="stash-hit flex size-11 shrink-0 items-center justify-center rounded-lg border border-transparent text-[var(--aura-muted)]"
              >
                <ChevronRight className="size-4" aria-hidden />
              </a>
            </div>
          </li>
        ))}
      </ul>

      {visible.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-[var(--aura-muted)]">
          {rows.length === 0
            ? "Пока пусто — брендов на складе нет."
            : q.trim()
              ? `Ничего не нашлось по запросу «${q.trim()}».`
              : "Ничего не нашлось."}
        </p>
      ) : null}

      <div className="border-t border-white/8 px-3 py-2 text-xs text-[var(--aura-muted)]">
        Всего: {visible.length}
        {visible.length !== rows.length ? ` из ${rows.length}` : ""}
      </div>
    </section>
  );
}

export function AttentionBadge({ count }: { count: number }) {
  if (count <= 0) {
    return <span className="inline-block w-7 text-center text-[var(--aura-muted)]/60">—</span>;
  }
  return (
    <span className="inline-flex min-w-7 items-center justify-center rounded-md bg-[var(--aura-amber)]/20 px-1.5 py-0.5 text-xs font-semibold text-[#f0a65a] tabular-nums ring-1 ring-inset ring-[var(--aura-amber)]/35">
      {count}
    </span>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative block md:max-w-xs">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--aura-muted)]"
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        enterKeyHint="search"
        className="h-11 w-full rounded-xl border border-white/12 bg-black/40 pr-12 pl-9 text-base outline-none placeholder:text-[var(--aura-muted)]/70 focus:border-[var(--aura-amber)] focus:ring-2 focus:ring-[#f0a65a]/35 md:h-10 md:pr-9 md:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="stash-hit absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg border border-transparent text-[var(--aura-muted)] md:right-2 md:size-8"
          aria-label="Очистить поиск"
        >
          <X className="size-4" aria-hidden />
        </button>
      ) : null}
    </label>
  );
}
