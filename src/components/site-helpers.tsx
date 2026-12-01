"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

/**
 * Public-only embeds — skip on `/stash` so VPN users do not pay for third-party
 * round trips while working the warehouse.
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
      <Analytics />
      <SpeedInsights />
      {niuexaToken ? (
        <Script
          id="niuexa-autofix"
          src={`https://aeo.niuexa.ai/api/v1/autofix/script/${encodeURIComponent(niuexaToken)}.js`}
          strategy="lazyOnload"
        />
      ) : null}
    </>
  );
}
