import type { Metadata } from "next";
import { RootDocument } from "@/app/_shell/RootDocument";
import { NotFoundView } from "@/app/_shell/NotFoundView";
import { SiteShell } from "@/app/_shell/SiteShell";
import { rootMetadata } from "@/app/_shell/metadata";
import { NOT_FOUND_TEXT } from "@/lib/i18n/text/shell";

// The 404 for an address no route matches. With one root layout per language
// (app/(site), app/fr, app/(admin)) there is no single layout to build it
// from, so Next renders this whole document on its own
// (experimental.globalNotFound in next.config.ts). French addresses get the
// French 404 from app/fr/not-found.tsx instead, through app/fr/[...rest].
// It has the site's menu and footer, like the 404s inside each language's
// root layout.

// No layout sits above this file, so the "%s | HighTunis" title template
// does not apply: the title is written out whole, as the 404 always had it.
export const metadata: Metadata = {
  ...rootMetadata("en"),
  title: `${NOT_FOUND_TEXT.en.title} | HighTunis`,
  description: NOT_FOUND_TEXT.en.description,
};

export default function GlobalNotFound() {
  return (
    <RootDocument locale="en">
      <SiteShell locale="en">
        <NotFoundView locale="en" />
      </SiteShell>
    </RootDocument>
  );
}
