import type { MetadataRoute } from "next";
import { supabase } from "@/lib/supabase";
import { SITE_URL } from "@/lib/site-config";
import { logQueryError } from "@/lib/query-log";
import { hotelSlugs } from "@/lib/hotels/queries";
import { hasFrenchGuide, listGuides } from "@/lib/guides/queries";
import { frenchPathOf } from "@/lib/i18n/locales";
import { pageEntries } from "@/lib/i18n/sitemap";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = // /privacy, /terms and /cookies are deliberately absent: they carry
  // robots: noindex while they are drafts, and listing a noindex page in a
  // sitemap tells search engines two contradictory things. Add them here once
  // the noindex comes off.
  // Each page with a French version is followed by it (/fr, /fr/a-propos...),
  // both naming each other. The journal is in English only.
  ["", "/listings", "/services", "/blog", "/guides", "/about", "/contact"].flatMap(
    (path) =>
      pageEntries(path, path === "/blog" ? null : frenchPathOf(path || "/"), {
        changeFrequency: "weekly",
        priority: path === "" ? 1 : 0.8,
      })
  );

  const { data, error: propertiesError } = await supabase
    .from("properties")
    .select("slug, created_at")
    .eq("published", true);

  logQueryError("properties", propertiesError);

  // Every stay has its French page at /fr/listings/<same slug>.
  const listingRoutes: MetadataRoute.Sitemap = (data ?? []).flatMap(({ slug, created_at }) =>
    pageEntries(`/listings/${slug}`, frenchPathOf(`/listings/${slug}`), {
      lastModified: created_at ?? undefined,
      changeFrequency: "weekly",
      priority: 0.6,
    })
  );

  const hotelRoutes: MetadataRoute.Sitemap = (await hotelSlugs()).flatMap(({ slug }) =>
    pageEntries(`/listings/${slug}`, frenchPathOf(`/listings/${slug}`), {
      changeFrequency: "weekly",
      priority: 0.6,
    })
  );

  const { data: posts, error: postsError } = await supabase
    .from("blog_posts")
    .select("slug, published_at, created_at")
    .eq("published", true);

  logQueryError("blog_posts", postsError);

  const blogRoutes: MetadataRoute.Sitemap = (posts ?? []).map(({ slug, published_at, created_at }) => ({
    url: `${SITE_URL}/blog/${slug}`,
    lastModified: published_at ?? created_at ?? undefined,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  // A guide's French page is listed once it is translated: until then it
  // shows the English guide under noindex, and names no English twin.
  const guideRoutes: MetadataRoute.Sitemap = (
    await Promise.all(
      (await listGuides()).map(async ({ slug, updated_at }) =>
        pageEntries(`/guides/${slug}`, (await hasFrenchGuide(slug)) ? frenchPathOf(`/guides/${slug}`) : null, {
          lastModified: updated_at,
          changeFrequency: "monthly",
          priority: 0.7,
        })
      )
    )
  ).flat();

  return [...staticRoutes, ...guideRoutes, ...hotelRoutes, ...listingRoutes, ...blogRoutes];
}
