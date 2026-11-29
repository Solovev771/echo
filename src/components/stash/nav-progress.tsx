"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Thin top bar while a warehouse page is loading — pages arrive whole, with no placeholder. */
export function NavProgress() {
  const pathname = usePathname();
  const [leaving, setLeaving] = useState<{ from: string; at: number } | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname) return;
      setLeaving({ from: window.location.pathname, at: Date.now() });
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setNow(Date.now()), 20000);
    return () => clearTimeout(timer);
  }, [leaving]);

  const pending = leaving !== null && leaving.from === pathname && now - leaving.at < 20000;
  if (!pending) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px] overflow-hidden bg-[var(--aura-amber)]/15"
    >
      <div className="aura-nav-progress h-full w-1/3 bg-[var(--aura-glow)]" />
    </div>
  );
}
