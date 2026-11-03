"use client";

import type { TrajectoryRow } from "@/lib/dataset";
import type { SelectedTracks } from "@/lib/tracks";
import { formatNumber } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/section";
import { Playback } from "@/components/selection/playback";
import { useSelect } from "@/components/view/view-context";

export function SelectionPanel({
  selected,
  tracks,
}: {
  selected: TrajectoryRow;
  tracks: SelectedTracks | null;
}) {
  const select = useSelect();

  return (
    <Section
      title={<>Trajectory #{selected.id}</>}
      description={`${formatNumber(selected.points)} points · press play to replay the trip`}
      actions={
        <Button
          type="button"
          onClick={() => select(null)}
          variant="outline"
          size="sm"
        >
          Clear selection
        </Button>
      }
      className="border-primary/30"
    >
      {tracks && <Playback key={selected.id} tracks={tracks} />}
    </Section>
  );
}
