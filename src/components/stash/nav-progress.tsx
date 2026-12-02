"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV_STUCK_MS } from "@/stash/net";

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
      // Month tabs only change ?month= — still a real navigation for the progress bar.
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search &&
        url.hash === window.location.hash
      ) {
        return;
      }
      setLeaving({ from: window.location.pathname, at: Date.now() });
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [leaving]);

  useEffect(() => {
    setLeaving(null);
    setNow(0);
  }, [pathname]);

  if (!leaving || leaving.from !== pathname) return null;
  const elapsed = now ? now - leaving.at : 0;
  const stuck = elapsed >= NAV_STUCK_MS;
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px] overflow-hidden bg-[var(--aura-amber)]/15"
      >
        <div className="aura-nav-progress h-full w-1/3 bg-[var(--aura-glow)]" />
      </div>
      {stuck ? (
        <div
          role="status"
          className="fixed inset-x-0 top-3 z-[91] mx-auto w-[min(92vw,24rem)] rounded-xl border border-white/12 bg-[#171513]/95 px-3 py-2 text-center text-xs text-[var(--aura-muted)] shadow-lg backdrop-blur"
        >
          Долго грузится (VPN/сеть).{" "}
          <button
            type="button"
            className="font-medium text-[#f0a65a] underline-offset-2 hover:underline"
            onClick={() => window.location.reload()}
          >
            Обновить
          </button>
          {" · "}
          <a
            href="https://echo-inky-chi.vercel.app/stash"
            className="font-medium text-[#f0a65a] underline-offset-2 hover:underline"
          >
            запасной вход
          </a>
        </div>
      ) : null}
    </>
  );
}
