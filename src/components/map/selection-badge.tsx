"use client";

import { X } from "lucide-react";
import type { TrajectoryRow } from "@/lib/dataset";
import { formatNumber } from "@/lib/utils";
import { useSelect } from "@/components/view/view-context";

export function SelectionBadge({ selected }: { selected: TrajectoryRow }) {
  const select = useSelect();
  return (
    <div className="absolute top-4 left-4 z-20 flex items-center gap-2 rounded-lg border bg-background/85 py-1 pr-1 pl-3 text-xs text-foreground shadow-[0_2px_8px_rgb(0_0_0/0.35)] backdrop-blur-sm">
      <span className="tabular-nums">
        <span className="font-medium">Trajectory #{selected.id}</span>
        <span className="text-muted-foreground">
          {" "}
          · {formatNumber(selected.points)} points
        </span>
      </span>
      <button
        type="button"
        onClick={() => select(null)}
        aria-label="Clear selection"
        title="Clear selection (Esc)"
        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
