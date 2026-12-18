// Which cached pages to rebuild after a change, in both languages. A stay
// shown, hidden or edited changes its English page and its French one (and
// both lists and both home pages), so every caller refreshes the pair.
//
// Server only (next/cache). The patterns are in page-paths.ts.

import { revalidatePath } from "next/cache";
import { BLOG_POST_PAGES, FR_GUIDE_PAGES, FR_STAY_PAGES, GUIDE_PAGES, STAY_PAGES } from "./page-paths.ts";

/** A stay or estate changed: both home pages, both lists, every stay page, the sitemap. */
export function refreshStayPages(): void {
  revalidatePath("/");
  revalidatePath("/listings");
  revalidatePath(STAY_PAGES, "page");
  revalidatePath("/fr");
  revalidatePath("/fr/listings");
  revalidatePath(FR_STAY_PAGES, "page");
  revalidatePath("/sitemap.xml");
}

/** A region guide changed: the guide pages and lists in both languages, the stay lists that link them, the sitemap. */
export function refreshGuidePagesBoth(): void {
  revalidatePath("/guides");
  revalidatePath(GUIDE_PAGES, "page");
  revalidatePath("/listings");
  revalidatePath("/fr/guides");
  revalidatePath(FR_GUIDE_PAGES, "page");
  revalidatePath("/fr/listings");
  revalidatePath("/sitemap.xml");
}

/** A service changed. */
export function refreshServicePages(): void {
  revalidatePath("/services");
  revalidatePath("/");
  revalidatePath("/fr/services");
  revalidatePath("/fr");
}

/** The team or testimonials changed. */
export function refreshAboutPages(): void {
  revalidatePath("/about");
  revalidatePath("/fr/a-propos");
}

/** A blog post changed (the blog is English only). */
export function refreshBlogPages(): void {
  revalidatePath("/blog");
  revalidatePath(BLOG_POST_PAGES, "page");
}
