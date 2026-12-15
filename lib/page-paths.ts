// Route patterns for revalidatePath. A pattern names the page's folder,
// route group included: the stay pages are tagged "/(site)/listings/[id]/page"
// in the cache, so "/listings/[id]" would refresh none of them.

/** Every stay and villa page (/listings/<slug>). */
export const STAY_PAGES = "/(site)/listings/[id]";

/** Every blog post (/blog/<slug>). */
export const BLOG_POST_PAGES = "/(site)/blog/[slug]";

/** Every region guide (/guides/<slug>). */
export const GUIDE_PAGES = "/(site)/guides/[slug]";
