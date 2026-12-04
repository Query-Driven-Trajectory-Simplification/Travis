"use client";

import { LoaderCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useMapContext } from "@/components/map/map-context";
import { useView } from "@/components/view/view-context";
import { cn } from "@/lib/utils";

export function PendingBadge() {
  const { pending: serverPending } = useView();
  const { loading } = useMapContext();
  const pending = serverPending || loading.length > 0;
  const current =
    loading.length > 0
      ? `Loading ${[...new Set(loading)].join(" and ")}…`
      : "Updating…";
  const [label, setLabel] = useState(current);
  if (pending && label !== current) setLabel(current);
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "pointer-events-none absolute top-4 right-4 z-20 flex items-center gap-2 rounded-full border bg-background/90 px-3 py-1.5 text-xs font-medium shadow-float backdrop-blur-sm transition-opacity duration-200",
        pending ? "opacity-100 delay-150" : "opacity-0",
      )}
    >
      <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
      <span aria-hidden={!pending}>{label}</span>
    </div>
  );
}

export function PendingDim({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { pending } = useView();
  return (
    <div
      aria-busy={pending}
      className={cn(
        "transition-opacity duration-200",
        pending && "opacity-60 delay-150",
        className,
      )}
    >
      {children}
    </div>
  );
}
