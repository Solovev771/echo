"use client";

import { ChevronRight } from "lucide-react";
import { kmStaffSlug } from "@/stash/shift-parse";
import { HardNavLink } from "@/components/stash/hard-nav-link";

/** Full-width amber CTA → dedicated KM report page (primary affordance). */
export function KmStaffReportButton({
  venueSlug,
  name,
  salaryLabel,
  subtitle,
  month,
}: {
  venueSlug: string;
  name: string;
  salaryLabel: string;
  subtitle?: string;
  month?: string | null;
}) {
  const staffSlug = kmStaffSlug(name);
  const monthQ = month ? `?month=${encodeURIComponent(month)}` : "";
  const href = `/stash/${venueSlug}/shifts/staff/${staffSlug}${monthQ}`;

  return (
    <HardNavLink
      href={href}
      className="stash-hit flex min-h-12 w-full items-center gap-2 rounded-xl border border-[var(--aura-amber)]/45 bg-[var(--aura-amber)]/12 px-2.5 py-2 text-left text-sm text-[#f0a65a] transition hover:bg-[var(--aura-amber)]/18 sm:min-h-14 sm:gap-3 sm:px-3 sm:py-2.5"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight text-[#f0a65a]">{name}</span>
        {subtitle ? (
          <span className="mt-0.5 block text-[10px] leading-tight text-[var(--aura-muted)] sm:text-[11px]">
            {subtitle}
          </span>
        ) : null}
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-semibold whitespace-nowrap tabular-nums text-[#f0a65a]">
          {salaryLabel}
        </span>
        <span className="mt-0.5 inline-flex items-center justify-end gap-0.5 text-[11px] text-[#f0a65a]/90">
          Отчёт
          <ChevronRight className="size-3.5" aria-hidden />
        </span>
      </span>
    </HardNavLink>
  );
}
