"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { MlsimpRow, MlsimpView } from "@/lib/mlsimp";
import type { SelectedTracks } from "@/lib/tracks";
import { Playback } from "./playback";
import { SelectionBadge } from "./selection-badge";
import { useBasemap } from "./use-basemap";
import { useApplyLayerSettings } from "./use-layer-settings";
import { useMap } from "./use-map";
import { useSelectedTrack } from "./use-selected-track";
import { useSelection } from "./use-selection";

export default function MapView({
  view,
  selected,
  selectedTracks,
}: {
  view: MlsimpView;
  selected: MlsimpRow | null;
  // The selected trajectory's timed points in each shown file, for playback
  selectedTracks: SelectedTracks | null;
}) {
  const select = useSelection();
  const { containerRef, mapRef, loaded } = useMap(select);
  useApplyLayerSettings(mapRef, loaded, view, selected?.id ?? null);
  useSelectedTrack(mapRef, loaded, selected);
  useBasemap(mapRef, loaded, view.basemap);

  return (
    <div className="relative h-full w-full">
      {/* Sized explicitly: maplibre-gl.css forces position: relative on the container */}
      <div ref={containerRef} className="h-full w-full" />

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
