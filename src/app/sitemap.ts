import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-helpers";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    {
      url: SITE_URL,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/card`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${SITE_URL}/files`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];
}
