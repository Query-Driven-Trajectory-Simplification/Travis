import type {
  DataDrivenPropertyValueSpecification,
  GeoJSONSource,
  Map,
} from "maplibre-gl";
import { useEffect, type RefObject } from "react";
import type { RawPiece } from "@/lib/raw";
import { RAW_COLOR } from "@/components/map/constants";

const OTHER_PIECE_COLOR = "#a78bfa";
const WIDTH: DataDrivenPropertyValueSpecification<number> = [
  "interpolate",
  ["linear"],
  ["zoom"],
  8,
  1,
  16,
  3,
];

export function useRawPieces(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  pieces: RawPiece[] | null,
  selectedId: number | null,
) {
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    if (!map.getSource("raw-pieces")) {
      map.addSource("raw-pieces", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer(
        {
          id: "raw-pieces-kept",
          type: "line",
          source: "raw-pieces",
          filter: ["==", ["get", "dropped"], false],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": [
              "case",
              ["get", "selected"],
              RAW_COLOR,
              OTHER_PIECE_COLOR,
            ],
            "line-width": WIDTH,
          },
        },
        "original-line",
      );
      map.addLayer(
        {
          id: "raw-pieces-dropped",
          type: "line",
          source: "raw-pieces",
          filter: ["==", ["get", "dropped"], true],
          paint: {
            "line-color": RAW_COLOR,
            "line-width": WIDTH,
            "line-dasharray": [2, 1.5],
          },
        },
        "original-line",
      );
    }
    map.getSource<GeoJSONSource>("raw-pieces")?.setData({
      type: "FeatureCollection",
      features: (pieces ?? []).map(({ id, coordinates }) => ({
        type: "Feature",
        properties: { id, dropped: id === null, selected: id === selectedId },
        geometry: { type: "LineString", coordinates },
      })),
    });
  }, [mapRef, loaded, pieces, selectedId]);
}
