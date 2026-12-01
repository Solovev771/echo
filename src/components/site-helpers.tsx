"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

/**
 * Public-only embeds from the helper shortlist that fit this Vercel/Next stack:
 * - Microsoft Clarity — UX heatmaps / session hints (not on /stash)
 * - NIUEXA Auto-Fix — browser meta/schema/a11y patch script (needs token from their scan)
 *
 * Vercel Analytics + Speed Insights mount separately in the root layout (no project id).
 */
export function SiteHelpers({
  clarityId,
  niuexaToken,
}: {
  clarityId: string;
  niuexaToken: string;
}) {
  const pathname = usePathname() || "/";
  const publicSurface = !pathname.startsWith("/stash");

  useEffect(() => {
    if (!publicSurface || !clarityId) return;
    let cancelled = false;
    void import("@microsoft/clarity").then((mod) => {
      if (cancelled) return;
      const Clarity = mod.default ?? mod;
      Clarity.init(clarityId);
    });
    return () => {
      cancelled = true;
    };
  }, [clarityId, publicSurface]);

  if (!publicSurface) return null;

  return (
    <>
      {niuexaToken ? (
        <Script
          id="niuexa-autofix"
          src={`https://aeo.niuexa.ai/api/v1/autofix/script/${encodeURIComponent(niuexaToken)}.js`}
          strategy="afterInteractive"
        />
      ) : null}
    </>
  );
}
