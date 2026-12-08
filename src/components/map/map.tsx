"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { LoaderCircle } from "lucide-react";
import { useSelect, useView } from "@/components/view/view-context";
import { activeAnalysis, type TrajectoryRow, type View } from "@/lib/dataset";
import type { SelectedTracks } from "@/lib/tracks";
import type { RawPiece } from "@/lib/raw";
import type { Knn } from "@/lib/knn";
import type { Comparison } from "@/lib/comparison";
import { useComparison } from "@/components/map/hooks/use-comparison";
import { useBasemap } from "@/components/map/hooks/use-basemap";
import { useApplyLayerSettings } from "@/components/map/hooks/use-layer-settings";
import { useMap } from "@/components/map/hooks/use-map";
import { useQueries } from "@/components/map/hooks/use-queries";
import { useSelectedTrack } from "@/components/map/hooks/use-selected-track";
import { useRawPieces } from "@/components/map/hooks/use-raw-pieces";
import { useDeselect } from "@/components/map/hooks/use-deselect";

export default function MapView({
  view,
  selected,
  selectedTracks,
  selectedOriginal,
  rawEnds,
  rawPieces,
  knn,
  comparison,
  trajectoryWeekIds,
}: {
  view: View;
  selected: TrajectoryRow | null;
  selectedTracks: SelectedTracks | null;
  selectedOriginal: SelectedTracks | null;
  rawEnds: number[][] | null;
  rawPieces: RawPiece[] | null;
  knn: Knn | null;
  comparison: Comparison | null;
  trajectoryWeekIds: number[] | null;
}) {
  const select = useSelect();
  const { rawAvailable } = useView();
  const { containerRef, mapRef, loaded } = useMap(
    activeAnalysis(view) === "range" ? null : select,
    rawAvailable,
  );

  useApplyLayerSettings(
    mapRef,
    loaded,
    view,
    selected?.id ?? null,
    trajectoryWeekIds,
  );
  useSelectedTrack(
    mapRef,
    loaded,
    selected,
    selectedTracks,
    selectedOriginal,
    view,
    rawEnds,
  );
  useRawPieces(mapRef, loaded, rawPieces, selected?.id ?? null);
  useBasemap(mapRef, loaded, view.basemap);
  useQueries(mapRef, loaded, view, knn);
  useComparison(mapRef, loaded, view, comparison);
  useDeselect(selected);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {!loaded && (
        <div
          role="status"
          className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground"
        >
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          Loading map…
        </div>
      )}
    </div>
  );
}
