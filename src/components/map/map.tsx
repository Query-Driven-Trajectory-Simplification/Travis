"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { MlsimpRow, MlsimpView } from "@/lib/mlsimp";
import type { SelectedTracks } from "@/lib/tracks";
import type { RawPiece } from "@/lib/raw";
import { HeatmapHover, HeatmapLegendCard } from "./heatmap-legend";
import { Playback } from "./playback";
import { SelectionBadge } from "./selection-badge";
import { useBackendPrint } from "./use-backend-print";
import { useBasemap } from "./use-basemap";
import { useApplyLayerSettings } from "./use-layer-settings";
import { useMap } from "./use-map";
import { useSelectedTrack } from "./use-selected-track";
import { useRawPieces } from "./use-raw-pieces";
import { useSelection } from "./use-selection";

export default function MapView({
  view,
  selected,
}: {
  view: MlsimpView;
  selected: MlsimpRow | null;
  selectedTracks,
  rawEnds,
  rawPieces,
}: {
  view: MlsimpView;
  selected: MlsimpRow | null;
  // The selected trajectory's timed points in each shown file, for playback
  selectedTracks: SelectedTracks | null;
  // First and last point of the raw GeoLife file the selected one was cut from (see
  // getRawEnds)
  rawEnds: number[][] | null;
  // REVERT: raw-pieces (see raw-pieces-note.md)
  rawPieces: RawPiece[] | null;
}) {
  const select = useSelection();
  const { containerRef, mapRef, loaded } = useMap(select);
  useApplyLayerSettings(mapRef, loaded, view, selected?.id ?? null);
  useSelectedTrack(mapRef, loaded, selected, selectedTracks, view, rawEnds);
  useRawPieces(mapRef, loaded, rawPieces, selected?.id ?? null);
  useBasemap(mapRef, loaded, view.basemap);
  const { legend, hovered } = useBackendPrint(mapRef, loaded, view);

  return (
    // Sized explicitly: maplibre-gl.css forces position: relative on the container
    <div ref={containerRef} className="h-full w-full" />
    <div className="relative h-full w-full">
      {/* Sized explicitly: maplibre-gl.css forces position: relative on the container */}
      <div ref={containerRef} className="h-full w-full" />

      {legend && (
        <HeatmapLegendCard
          legend={legend}
          hoveredWeight={hovered?.cell.weight ?? null}
        />
      )}
      {hovered && <HeatmapHover hovered={hovered} />}

      {selected && (
        <SelectionBadge selected={selected} onClear={() => select(null)} />
      )}

      {selected && selectedTracks && (
        // Keyed by trajectory, so a new selection starts playback from the beginning
        <Playback
          key={selected.id}
          mapRef={mapRef}
          loaded={loaded}
          tracks={selectedTracks}
        />
      )}
    </div>
  );
}
