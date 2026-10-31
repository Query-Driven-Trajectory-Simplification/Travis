import type { GeoJSONSource, Map } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import { shownVersions, type TrajectoryRow, type View } from "@/lib/dataset";
import type { SelectedTracks } from "@/lib/tracks";
import { VERSION_COLORS } from "./constants";

const point = (coordinates: number[], properties: Record<string, string>) => ({
  type: "Feature" as const,
  properties,
  geometry: { type: "Point" as const, coordinates },
});

export function useSelectedTrack(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  selected: TrajectoryRow | null,
  tracks: SelectedTracks | null,
  view: View,
  rawEnds: number[][] | null,
) {
  const shown = shownVersions(view).join(",");
  const { raw } = view;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const ends = shown ? (tracks?.[0].points ?? []) : [];
    map.getSource<GeoJSONSource>("selected")?.setData({
      type: "FeatureCollection",
      features: [
        ...(raw && rawEnds
          ? [
              point(rawEnds[0], { endpoint: "start", raw: "1" }),
              point(rawEnds[1], { endpoint: "end", raw: "1" }),
            ]
          : []),
        ...(tracks ?? [])
          .filter(({ version }) => shown.split(",").includes(version))
          .flatMap(({ version, points }) =>
            points.map((p) => point(p, { color: VERSION_COLORS[version] })),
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
