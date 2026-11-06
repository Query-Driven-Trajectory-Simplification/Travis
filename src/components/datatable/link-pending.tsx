"use client";

import { LoaderCircle } from "lucide-react";
import { useLinkStatus } from "next/link";

export function LinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <LoaderCircle
      aria-label="Loading"
      className="ml-2 inline size-3.5 animate-spin align-[-2px] text-muted-foreground"
    />
  );
}
