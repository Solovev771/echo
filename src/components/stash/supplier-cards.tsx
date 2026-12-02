"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { moscowDate } from "@/stash/format";
import { formatPrice } from "@/stash/packs";
import type { SupplierStat } from "@/stash/suppliers";
import { HardNavLink } from "@/components/stash/hard-nav-link";

function suppliesWord(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} поставка`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} поставки`;
  return `${n} поставок`;
}

function packsWord(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} пачка`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} пачки`;
  return `${n} пачек`;
}

export function SupplierCards({
  suppliers,
  venueSlug,
}: {
  suppliers: SupplierStat[];
  venueSlug: string;
}) {
  const [openKey, setOpenKey] = useState<string | null>(suppliers[0]?.key ?? null);

  return (
    <ul className="space-y-3">
      {suppliers.map((supplier) => {
        const open = openKey === supplier.key;
        return (
          <li
            key={supplier.key}
            className="overflow-hidden rounded-2xl border border-white/10 bg-[#121110]/85"
          >
            <button
              type="button"
              onClick={() => setOpenKey(open ? null : supplier.key)}
              className="stash-hit flex w-full items-start gap-3 px-4 py-3.5 text-left"
              aria-expanded={open}
            >
              <span className="mt-0.5 text-[var(--aura-muted)]" aria-hidden>
                {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{supplier.name}</span>
                <span className="mt-0.5 block text-xs text-[var(--aura-muted)]">
                  {suppliesWord(supplier.supplyCount)}
                  {supplier.lastAt ? ` · последняя ${moscowDate(supplier.lastAt)}` : ""}
                  {supplier.packs > 0 ? ` · ${packsWord(supplier.packs)}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-semibold tabular-nums text-[#f0a65a]">
                  {formatPrice(supplier.avgPackPriceKopecks)}
                </span>
                <span className="block text-[11px] text-[var(--aura-muted)]">ср. за пачку</span>
              </span>
            </button>

            {open ? (
              <div className="border-t border-white/8 px-4 pt-3 pb-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Mini label="Потрачено" value={formatPrice(supplier.totalSpendKopecks)} />
                  <Mini label="Мин. пачка" value={formatPrice(supplier.minPackPriceKopecks)} />
                  <Mini label="Макс. пачка" value={formatPrice(supplier.maxPackPriceKopecks)} />
                  <Mini label="Позиций" value={String(supplier.lineCount)} />
                </div>

                {supplier.skus.length === 0 ? (
                  <p className="mt-3 text-sm text-[var(--aura-muted)]">
                    В поставках этого поставщика нет строк с ценой пачки.
                  </p>
                ) : (
                  <div className="mt-4">
                    <p className="text-[10px] tracking-[0.14em] text-[var(--aura-muted)] uppercase">
                      Цены по ароматам
                    </p>
                    <ul className="mt-2 divide-y divide-white/6 overflow-hidden rounded-xl border border-white/8">
                      {supplier.skus.slice(0, 40).map((sku) => {
                        const title = [sku.brandName, sku.lineName, sku.flavorName]
                          .filter(Boolean)
                          .join(" · ");
                        return (
                          <li
                            key={`${sku.brandName}|${sku.lineName}|${sku.flavorName}|${sku.packGrams}`}
                            className="flex items-start justify-between gap-3 px-3 py-2.5"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm">{title}</span>
                              <span className="block text-[11px] text-[var(--aura-muted)]">
                                {sku.packGrams > 0 ? `${sku.packGrams} г · ` : ""}
                                {packsWord(sku.packs)}
                                {sku.minPriceKopecks !== sku.maxPriceKopecks
                                  ? ` · ${formatPrice(sku.minPriceKopecks)}–${formatPrice(sku.maxPriceKopecks)}`
                                  : ""}
                              </span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span className="block text-sm font-semibold tabular-nums">
                                {formatPrice(sku.avgPriceKopecks)}
                              </span>
                              <span className="block text-[11px] text-[var(--aura-muted)]">
                                посл. {formatPrice(sku.lastPriceKopecks)}
                              </span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {supplier.skus.length > 40 ? (
                      <p className="mt-2 text-xs text-[var(--aura-muted)]">
                        Показаны первые 40 ароматов из {supplier.skus.length}.
                      </p>
                    ) : null}
                  </div>
                )}

                <HardNavLink
                  href={`/stash/${venueSlug}/supplies`}
                  className="mt-4 inline-flex text-sm text-[#f0a65a] hover:underline"
                >
                  Все поставки точки
                </HardNavLink>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/8 bg-black/20 px-2.5 py-2">
      <p className="text-[10px] text-[var(--aura-muted)]">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}
