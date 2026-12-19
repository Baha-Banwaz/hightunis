import { supabase } from "@/lib/supabase";
import { SITE_CONFIG, SITE_URL } from "@/lib/site-config";
import { logQueryError } from "@/lib/query-log";
import { collectionItems } from "@/lib/hotels/queries";
import { getGuideIn, listGuides } from "@/lib/guides/queries";
import { frenchSection, type FrenchGuideLink } from "@/lib/i18n/llms";
import { frenchPathOf } from "@/lib/i18n/locales";

// llms.txt, served as a route rather than a static file so the property and
// journal lists stay in step with the database, exactly like sitemap.ts.
// Same revalidate window as the pages it describes.

export const revalidate = 3600;

export async function GET() {
  const { data: properties, error: propError } = await supabase
    .from("properties")
    .select("name, slug, category, location, description")
    .eq("published", true)
    .order("order", { ascending: true });
  logQueryError("properties", propError);

  const hotels = (await collectionItems()).flatMap((item) => (item.kind === "hotel" ? [item] : []));

  const { data: posts, error: postError } = await supabase
    .from("blog_posts")
    .select("title, slug, excerpt")
    .eq("published", true)
    .order("published_at", { ascending: false, nullsFirst: false });
  logQueryError("blog_posts", postError);

  const guides = await listGuides();
  // The guides already translated, with their French heading and description.
  const frenchGuides: FrenchGuideLink[] = (
    await Promise.all(
      guides.map(async (g) => {
        const fr = await getGuideIn("fr", g.slug);
        const path = frenchPathOf(`/guides/${g.slug}`);
        return fr && !fr.english && path
          ? [{ heading: fr.guide.heading, description: fr.guide.meta_description, path }]
          : [];
      })
    )
  ).flat();

  const lines: string[] = [
    `# ${SITE_CONFIG.name}`,
    "",
    `> ${SITE_CONFIG.description} ${SITE_CONFIG.name} curates Tunisia's best-rated hotels, dars and private villas in every region, and runs an agency division for hospitality brands. Based in ${SITE_CONFIG.headquarters.line1}, ${SITE_CONFIG.headquarters.line2}. Founded ${SITE_CONFIG.foundedYear}.`,
    "",
    "Enquiries are sent through a form on the site and answered by a person.",
    "Hotel and dar prices on the site are live. They are booked on our booking partner's site (the Book now link); villas and private residences are on request, through the concierge. No payment is taken on this website.",
    "",
    "## Pages",
    `- [Home](${SITE_URL}/): the collection at a glance and the agency division.`,
    `- [The Collection](${SITE_URL}/listings): every hotel, dar, villa and estate, filterable by region and kind of stay.`,
    `- [Agency](${SITE_URL}/services): digital curation, influencer placement and brand identity.`,
    `- [Journal](${SITE_URL}/blog): guides and notes on Tunisia's luxury scene.`,
    `- [Guides](${SITE_URL}/guides): where to stay, area by area.`,
    `- [About](${SITE_URL}/about): why the company exists, and who is behind it.`,
    `- [Inquire](${SITE_URL}/contact): concierge, partnership and press contacts.`,
  ];

  if (guides.length) {
    lines.push("", "## Guides");
    for (const g of guides) lines.push(`- [${g.heading}](${SITE_URL}/guides/${g.slug}): ${g.meta_description}`);
  }

  if (hotels.length) {
    lines.push("", "## Stays");
    for (const h of hotels) {
      lines.push(`- [${h.title}](${SITE_URL}/listings/${h.slug}): ${h.badge.toLowerCase()} in ${h.location}.`);
    }
  }

  if (properties?.length) {
    lines.push("", "## Properties");
    for (const p of properties) {
      const desc = (p.description ?? "").split(/(?<=\.)\s/)[0].slice(0, 160);
      lines.push(`- [${p.name}](${SITE_URL}/listings/${p.slug}): ${p.category} in ${p.location}. ${desc}`);
    }
  }

  if (posts?.length) {
    lines.push("", "## Journal");
    for (const p of posts) {
      lines.push(`- [${p.title}](${SITE_URL}/blog/${p.slug})${p.excerpt ? `: ${p.excerpt.slice(0, 160)}` : ""}`);
    }
  }

  lines.push("", ...frenchSection(SITE_URL, frenchGuides));

  lines.push(
    "",
    "## Optional",
    `- [Privacy](${SITE_URL}/privacy): what the site collects. It sets no cookies and runs no analytics.`,
    `- [Terms](${SITE_URL}/terms)`,
    `- [Cookies](${SITE_URL}/cookies)`,
    "",
    "## Notes for agents",
    "- /admin and /api are private and disallowed in robots.txt.",
    "- Prices shown are indicative starting points, not quotations.",
    "- Availability on a property page reflects recorded bookings and can change.",
    ""
  );

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
