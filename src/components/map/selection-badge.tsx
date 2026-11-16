"use client";

import { X } from "lucide-react";
import { activeAnalysis, type TrajectoryRow } from "@/lib/dataset";
import { formatNumber } from "@/lib/utils";
import { useSelect, useView } from "@/components/view/view-context";
import { showAllClearsSelection } from "@/components/map/map-controls";

export function SelectionBadge({ selected }: { selected: TrajectoryRow }) {
  const select = useSelect();
  const { view } = useView();
  // There, the map's "Show all trajectories" button clears the selection
  const clearable = !showAllClearsSelection(activeAnalysis(view));
  return (
    <div
      className={`absolute top-4 left-4 z-20 flex items-center gap-2 rounded-lg border bg-background/85 py-1 pl-3 text-xs text-foreground shadow-[0_2px_8px_rgb(0_0_0/0.35)] backdrop-blur-sm ${clearable ? "pr-1" : "pr-3"}`}
    >
      <span className="tabular-nums">
        <span className="font-medium">Trajectory #{selected.id}</span>
        <span className="text-muted-foreground">
          {" "}
          · {formatNumber(selected.points)} points
        </span>
      </span>
      {clearable && (
        <button
          type="button"
          onClick={() => select(null)}
          aria-label="Clear selection"
          title="Clear selection (Esc)"
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}
