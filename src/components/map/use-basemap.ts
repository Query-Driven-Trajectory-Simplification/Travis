import type { Map } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import { DATASETS } from "./layers";

const OWN_SOURCES = new Set<string>([...DATASETS, "playback"]);

export function useBasemap(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  visible: boolean,
) {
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
