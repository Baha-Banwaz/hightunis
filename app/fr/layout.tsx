import { RootDocument } from "@/app/_shell/RootDocument";
import { SiteShell } from "@/app/_shell/SiteShell";
import { rootMetadata } from "@/app/_shell/metadata";

// The French site's root layout: <html lang="fr">, French metadata defaults,
// the same shell as the English site.
export const metadata = rootMetadata("fr");

export default function FrenchLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <RootDocument locale="fr">
      <SiteShell locale="fr">{children}</SiteShell>
    </RootDocument>
  );
}
