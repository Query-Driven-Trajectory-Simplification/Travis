import type { GeoJSONSource, Map } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import { shownDatasets, type MlsimpRow, type MlsimpView } from "@/lib/mlsimp";
import type { SelectedTracks } from "@/lib/tracks";
import { DATASET_COLORS } from "./constants";

const point = (coordinates: number[], properties: Record<string, string>) => ({
  type: "Feature" as const,
  properties,
  geometry: { type: "Point" as const, coordinates },
});

// Zooms to the selected trajectory and draws its points (every point of each shown
// version, from the parquet) and its start and end, plus the start and end of the raw
// GeoLife file it was cut from when raw is shown. The lines come from the tiles (see
// use-layer-settings).
export function useSelectedTrack(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  selected: MlsimpRow | null,
  tracks: SelectedTracks | null,
  view: MlsimpView,
  rawEnds: number[][] | null,
) {
  const shown = shownDatasets(view).join(",");
  const { raw } = view;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    // Every version shares its first and last point; tracks[0] is the original. Left out
    // when no version is shown.
    const ends = shown ? (tracks?.[0].points ?? []) : [];
    map.getSource<GeoJSONSource>("selected")?.setData({
      type: "FeatureCollection",
      features: [
        // First, so the selected trajectory's own markers draw on top where they meet
        ...(raw && rawEnds
          ? [
              point(rawEnds[0], { endpoint: "start", raw: "1" }),
              point(rawEnds[1], { endpoint: "end", raw: "1" }),
            ]
          : []),
        ...(tracks ?? [])
          .filter(({ dataset }) => shown.split(",").includes(dataset))
          .flatMap(({ dataset, points }) =>
            points.map((p) => point(p, { color: DATASET_COLORS[dataset] })),
          ),
        ...(ends.length > 0
          ? [
              point(ends[0], { endpoint: "start" }),
              point(ends[ends.length - 1], { endpoint: "end" }),
            ]
          : []),
      ],
    });
  }, [mapRef, loaded, tracks, shown, raw, rawEnds]);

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
