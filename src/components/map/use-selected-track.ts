import type { Map } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import type { MlsimpRow } from "@/lib/mlsimp";

// Zooms to the selected trajectory. The line, its points and the start/end markers are
// drawn from the tiles (see use-layer-settings), so they follow the slider on their own.
export function useSelectedTrack(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  selected: MlsimpRow | null,
) {
  // Which selection the camera last zoomed to, so paging the table or moving the
  // slider doesn't re-zoom
  const fittedIdRef = useRef<number | null>(null);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    if (!selected) {
      fittedIdRef.current = null;
      return;
    }
    if (fittedIdRef.current === selected.id) return;

    fittedIdRef.current = selected.id;
    const [west, south, east, north] = selected.bbox;
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding: 60, maxZoom: 16 },
    );
  }, [mapRef, loaded, selected]);
}
