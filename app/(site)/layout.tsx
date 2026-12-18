import { RootDocument } from "@/app/_shell/RootDocument";
import { SiteShell } from "@/app/_shell/SiteShell";
import { rootMetadata } from "@/app/_shell/metadata";

// The English site's root layout. The French site has its own (app/fr), so
// each sends the right <html lang>; the admin has a third.
export const metadata = rootMetadata("en");

export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <RootDocument locale="en">
      <SiteShell locale="en">{children}</SiteShell>
    </RootDocument>
  );
}
