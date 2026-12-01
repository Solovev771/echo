import { SITE_BRAND, SITE_NAME, SITE_URL } from "@/lib/site-helpers";

/** Permanent structured data (better for crawlers than JS-only SEO overlays). */
export function SiteJsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: SITE_NAME,
        alternateName: SITE_BRAND,
        url: SITE_URL,
        logo: `${SITE_URL}/stash/icons/icon-192.png`,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: `${SITE_BRAND} · Меню`,
        publisher: { "@id": `${SITE_URL}/#organization` },
        inLanguage: "ru-RU",
      },
      {
        "@type": "FoodEstablishment",
        "@id": `${SITE_URL}/#venue-shirokaya`,
        name: `${SITE_NAME} · Широкая`,
        url: SITE_URL,
        servesCuisine: "Hookah",
        address: {
          "@type": "PostalAddress",
          addressLocality: "Москва",
          streetAddress: "ул. Широкая, 29",
          addressCountry: "RU",
        },
        parentOrganization: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "FoodEstablishment",
        "@id": `${SITE_URL}/#venue-strekalova`,
        name: `${SITE_NAME} · Стрекалова`,
        url: SITE_URL,
        servesCuisine: "Hookah",
        address: {
          "@type": "PostalAddress",
          addressLocality: "Королёв",
          streetAddress: "ул. Космонавта Стрекалова, 54",
          addressCountry: "RU",
        },
        parentOrganization: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      // Permanent fix path: crawlers that skip JS still see schema.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
