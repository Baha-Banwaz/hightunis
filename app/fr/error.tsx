"use client";

import { ErrorView, type ErrorProps } from "@/app/_shell/ErrorView";

export default function Error(props: ErrorProps) {
  return <ErrorView {...props} locale="fr" />;
}
