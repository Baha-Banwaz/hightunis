import { notFound } from "next/navigation";

// Any /fr address that is not one of the French pages: the French 404, inside
// the French layout, rather than the English global one.
export default function FrenchUnknownPage() {
  notFound();
}
