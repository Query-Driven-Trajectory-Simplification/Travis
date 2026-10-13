"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { MlsimpRow, MlsimpView } from "@/lib/mlsimp";
import { useBasemap } from "./use-basemap";
import { useApplyLayerSettings } from "./use-layer-settings";
import { useMap } from "./use-map";
import { useSelectedTrack } from "./use-selected-track";
import { useSelection } from "./use-selection";

export default function MapView({
  view,
  selected,
}: {
  view: MlsimpView;
  selected: MlsimpRow | null;
}) {
  const select = useSelection();
  const { containerRef, mapRef, loaded } = useMap(select);
  useApplyLayerSettings(mapRef, loaded, view, selected?.id ?? null);
  useSelectedTrack(mapRef, loaded, selected);
  useBasemap(mapRef, loaded, view.basemap);

  return (
    // Sized explicitly: maplibre-gl.css forces position: relative on the container
    <div ref={containerRef} className="h-full w-full" />
  );
}
