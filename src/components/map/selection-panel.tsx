"use client";

import type { TrajectoryRow } from "@/lib/dataset";
import type { SelectedTracks } from "@/lib/tracks";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Playback } from "./playback";
import { useSelection } from "./use-selection";

export function SelectionPanel({
  selected,
  tracks,
}: {
  selected: TrajectoryRow;
  tracks: SelectedTracks | null;
}) {
  const select = useSelection();

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card px-4 mb-4  py-3 text-sm text-card-foreground">
      <div className="flex items-center justify-between gap-3">
        <span>
          Selected: <span className="font-semibold">#{selected.id}</span>
          <span className="ml-2 text-muted-foreground">
            {formatNumber(selected.points)} points
          </span>
        </span>
        <Button
          type="button"
          onClick={() => select(null)}
          variant="outline"
          size="sm"
        >
          Show all
        </Button>
      </div>
      {tracks && <Playback key={selected.id} tracks={tracks} />}
    </div>
  );
}
