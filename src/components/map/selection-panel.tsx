"use client";

import type { TrajectoryRow } from "@/lib/dataset";
import type { SelectedTracks } from "@/lib/tracks";
import { formatNumber } from "@/lib/utils";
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
        <button
          type="button"
          onClick={() => select(null)}
          className="rounded-md border px-2 py-1 hover:bg-muted"
        >
          Show all
        </button>
      </div>
      {tracks && <Playback key={selected.id} tracks={tracks} />}
    </div>
  );
}
