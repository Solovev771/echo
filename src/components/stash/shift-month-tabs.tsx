import type { ShiftMonthTab } from "@/stash/shifts";
import { HardNavLink } from "@/components/stash/hard-nav-link";

function hrefFor(basePath: string, month: string) {
  const sep = basePath.includes("?") ? "&" : "?";
  return `${basePath}${sep}month=${encodeURIComponent(month)}`;
}

export function ShiftMonthTabs({
  tabs,
  active,
  basePath,
}: {
  tabs: ShiftMonthTab[];
  active: string;
  /** Path without month query, e.g. `/stash/korolev/shifts` or `/stash/korolev/shifts/stats`. */
  basePath: string;
}) {
  if (tabs.length === 0) return null;

  return (
    <nav
      className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0"
      aria-label="Месяц отчётов"
      role="tablist"
    >
      {tabs.map((tab) => {
        const selected = tab.key === active;
        const href = hrefFor(basePath, tab.key);
        return (
          <HardNavLink
            key={tab.key}
            href={href}
            role="tab"
            aria-selected={selected}
            aria-current={selected ? "page" : undefined}
            className={`stash-hit flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-transparent px-4 text-sm md:h-9 ${
              selected
                ? "bg-[var(--aura-amber)]/20 text-[#f0a65a] ring-1 ring-inset ring-[var(--aura-amber)]/40"
                : "bg-white/5 text-[var(--aura-white)]/75"
            }`}
          >
            <span>{tab.label}</span>
            <span className="text-xs tabular-nums opacity-70">{tab.count}</span>
          </HardNavLink>
        );
      })}
    </nav>
  );
}
