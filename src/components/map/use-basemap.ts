import type { Map } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import { DATASETS } from "./layers";

// Sources added by addTrackLayers; everything else belongs to the base style
const OWN_SOURCES = new Set<string>([...DATASETS, "playback"]);

// Shows or hides the background map (streets, land, water). The style's background
// colour stays, so the trajectories are drawn on a plain dark surface when it's off.
export function useBasemap(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  visible: boolean,
) {
  // The base style's own visible layers, captured once so hiding and showing again
  // doesn't turn on layers the style (or addTrackLayers) keeps hidden
  const baseLayersRef = useRef<string[] | null>(null);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;

    baseLayersRef.current ??= map
      .getStyle()
      .layers.filter(
        (layer) =>
          layer.type !== "background" &&
          !("source" in layer && OWN_SOURCES.has(layer.source)) &&
          map.getLayoutProperty(layer.id, "visibility") !== "none",
      )
      .map((layer) => layer.id);

    for (const id of baseLayersRef.current) {
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    }
  }, [mapRef, loaded, visible]);
}
