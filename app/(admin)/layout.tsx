import { RootDocument } from "@/app/_shell/RootDocument";
import { rootMetadata } from "@/app/_shell/metadata";

// The admin's root layout: the same document as the English site, without
// the site's navigation (app/(admin)/admin/layout.tsx adds noindex).
export const metadata = rootMetadata("en");

export default function AdminRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <RootDocument locale="en">{children}</RootDocument>;
}
