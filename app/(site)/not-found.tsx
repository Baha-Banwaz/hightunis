import type { Metadata } from "next";
import { NotFoundView } from "@/app/_shell/NotFoundView";
import { NOT_FOUND_TEXT } from "@/lib/i18n/text/shell";

// An English page whose content is missing (notFound() in a stay, guide or
// post page). Addresses that match no page at all get app/global-not-found.
export const metadata: Metadata = {
  title: NOT_FOUND_TEXT.en.title,
  description: NOT_FOUND_TEXT.en.description,
};

export default function NotFound() {
  return <NotFoundView locale="en" />;
}
