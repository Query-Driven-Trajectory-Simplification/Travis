import type { GeoJSONSource, Map } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import type { TrajectoryRow, View } from "@/lib/dataset";
import type { SelectedTracks } from "@/lib/tracks";
import { resolveTokens, TRACK_COLOR } from "@/components/map/constants";

const EMPTY = { type: "FeatureCollection" as const, features: [] };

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
  original: SelectedTracks | null,
  view: View,
  rawEnds: number[][] | null,
) {
  const { raw } = view;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const ends = tracks ?? [];
    const kept = original !== null;
    map.getSource<GeoJSONSource>("selected-original")?.setData(
      original && original.length > 1
        ? {
            type: "Feature",
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: original.map(([lon, lat]) => [lon, lat]),
            },
          }
        : EMPTY,
    );
    map.getSource<GeoJSONSource>("selected")?.setData({
      type: "FeatureCollection",
      features: [
        ...(raw && rawEnds
          ? [
              point(rawEnds[0], { endpoint: "start", raw: "1" }),
              point(rawEnds[1], { endpoint: "end", raw: "1" }),
            ]
          : []),
        ...ends.map((p) =>
          point(p, {
            color: resolveTokens(TRACK_COLOR),
            ...(kept ? { kept: "1" } : {}),
          }),
        ),
        ...(ends.length > 0
          ? [
              point(ends[0], { endpoint: "start" }),
              point(ends[ends.length - 1], { endpoint: "end" }),
            ]
          : []),
      ],
    });
  }, [mapRef, loaded, tracks, original, raw, rawEnds]);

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
