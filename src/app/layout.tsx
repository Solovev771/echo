import type { Metadata } from "next";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SiteHelpers } from "@/components/site-helpers";
import { SiteJsonLd } from "@/components/site-json-ld";
import { cn } from "@/lib/utils";
import {
  SITE_BRAND,
  SITE_NAME,
  SITE_URL,
  clarityProjectId,
  niuexaAutofixToken,
} from "@/lib/site-helpers";
import "./globals.css";

const display = localFont({
  src: [
    { path: "../../assets/fonts/Onest-Regular.woff2", weight: "400" },
    { path: "../../assets/fonts/Onest-Medium.woff2", weight: "500" },
    { path: "../../assets/fonts/Onest-SemiBold.woff2", weight: "600" },
    { path: "../../assets/fonts/Onest-Bold.woff2", weight: "700" },
  ],
  variable: "--font-display",
  display: "swap",
  preload: false,
  fallback: ["system-ui", "Segoe UI", "sans-serif"],
});

const story = localFont({
  src: [{ path: "../../assets/fonts/CoFoRobert-RegularIt.woff2", weight: "400", style: "italic" }],
  variable: "--font-story",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_BRAND} · Меню | ${SITE_NAME}`,
    template: `%s | ${SITE_BRAND}`,
  },
  description:
    "Меню HookahPlace Aura — классика зала и авторские Special-миксы. Точки в Москве (Широкая) и Королёве (Стрекалова).",
  applicationName: SITE_BRAND,
  keywords: [
    "HookahPlace Aura",
    "Аура кальян",
    "меню кальянов",
    "ChefsMix",
    "Медведково",
    "Королёв",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_BRAND} · Меню`,
    description:
      "Классика зала и авторские Special-миксы HookahPlace Aura.",
  },
  twitter: {
    card: "summary",
    title: `${SITE_BRAND} · Меню`,
    description: "Классика зала и авторские Special-миксы HookahPlace Aura.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const clarityId = clarityProjectId();
  const niuexaToken = niuexaAutofixToken();

  return (
    <html
      lang="ru"
      className={cn(display.variable, story.variable)}
      style={{ backgroundColor: "#0b0b0b", colorScheme: "dark" }}
    >
      <body
        className="font-[family-name:var(--font-body)]"
        style={{ margin: 0, backgroundColor: "#0b0b0b", color: "#f5f5f5" }}
      >
        <SiteJsonLd />
        {children}
        <SiteHelpers clarityId={clarityId} niuexaToken={niuexaToken} />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
