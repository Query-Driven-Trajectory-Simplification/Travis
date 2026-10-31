"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { TrajectoryRow, View } from "@/lib/dataset";
import type { SelectedTracks } from "@/lib/tracks";
import type { RawPiece } from "@/lib/raw";
import type { Knn } from "@/lib/knn";
import { Playback } from "./playback";
import { useBasemap } from "./use-basemap";
import { useApplyLayerSettings } from "./use-layer-settings";
import { useMap } from "./use-map";
import { useQueries } from "./use-queries";
import { useSelectedTrack } from "./use-selected-track";
import { useRawPieces } from "./use-raw-pieces";
import { useSelection } from "./use-selection";

export default function MapView({
  view,
  selected,
  selectedTracks,
  rawEnds,
  rawPieces,
  knn,
}: {
  view: View;
  selected: TrajectoryRow | null;
  selectedTracks: SelectedTracks | null;
  rawEnds: number[][] | null;
  rawPieces: RawPiece[] | null;
  knn: Knn | null;
}) {
  const select = useSelection();
  const { containerRef, mapRef, loaded } = useMap(select);
  useApplyLayerSettings(mapRef, loaded, view, selected?.id ?? null);
  useSelectedTrack(mapRef, loaded, selected, selectedTracks, view, rawEnds);
  useRawPieces(mapRef, loaded, rawPieces, selected?.id ?? null);
  useBasemap(mapRef, loaded, view.basemap);
  useQueries(mapRef, loaded, view, knn);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
