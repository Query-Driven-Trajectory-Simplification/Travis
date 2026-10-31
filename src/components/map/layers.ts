import type { DataDrivenPropertyValueSpecification, Map } from "maplibre-gl";
import { RAW_TILES, tilesUrl, type Version } from "@/lib/dataset";
import {
  VERSION_COLORS,
  END_COLOR,
  HOVER_COLOR,
  NONE,
  RAW_COLOR,
  START_COLOR,
  BOX_COLOR,
  HEATMAP_COLORS,
} from "./constants";

export const VERSIONS: Version[] = ["original", "data"];

const POINT_RADIUS: DataDrivenPropertyValueSpecification<number> = [
  "interpolate",
  ["linear"],
  ["zoom"],
  8,
  0.8,
  12,
  2,
  16,
  4,
];

function addVersionLayers(map: Map, version: Version) {
  map.addSource(version, {
    type: "vector",
    url: tilesUrl(version, null),
  });

  map.addLayer({
    id: `${version}-line`,
    type: "line",
    source: version,
    "source-layer": "tracks",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: {
      "line-color": VERSION_COLORS[version],
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        8,
        0.6,
        12,
        1.2,
        16,
        2.5,
      ],
      "line-opacity": 0.8,
    },
  });

  map.addLayer({
    id: `${version}-hover`,
    type: "line",
    source: version,
    "source-layer": "tracks",
    filter: NONE,
    layout: { "line-join": "round", "line-cap": "round" },
    paint: {
      "line-color": HOVER_COLOR,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 2, 16, 5],
    },
  });
}

export function addTrackLayers(map: Map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === "symbol") {
      map.setLayoutProperty(layer.id, "visibility", "none");
    }
  }

  map.addSource("raw", { type: "vector", url: RAW_TILES });
  map.addLayer({
    id: "raw-line",
    type: "line",
    source: "raw",
    "source-layer": "tracks",
    layout: { "line-join": "round", "line-cap": "round", visibility: "none" },
    paint: {
      "line-color": RAW_COLOR,
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        8,
        0.6,
        12,
        1.2,
        16,
        2.5,
      ],
      "line-opacity": 0.6,
    },
  });

  map.addSource("heatmap", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "heatmap-fill",
    type: "fill",
    source: "heatmap",
    layout: { visibility: "none" },
    paint: {
      "fill-color": [
        "interpolate",
        ["linear"],
        ["get", "level"],
        ...HEATMAP_COLORS.flatMap((color, i) => [
          i / (HEATMAP_COLORS.length - 1),
          color,
        ]),
      ],
      "fill-opacity": 0.55,
    },
  });
  map.addLayer({
    id: "heatmap-hover",
    type: "line",
    source: "heatmap",
    filter: ["==", ["get", "key"], ""],
    layout: { visibility: "none" },
    paint: { "line-color": HOVER_COLOR, "line-width": 1.5 },
  });

  for (const version of VERSIONS) addVersionLayers(map, version);

  map.addSource("boxes", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "boxes-fill",
    type: "fill",
    source: "boxes",
    layout: { visibility: "none" },
    paint: { "fill-color": BOX_COLOR, "fill-opacity": 0.06 },
  });
  map.addLayer({
    id: "boxes-line",
    type: "line",
    source: "boxes",
    layout: { visibility: "none" },
    paint: { "line-color": BOX_COLOR, "line-width": 1.2, "line-opacity": 0.8 },
  });

  map.addSource("selected", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "selected-points",
    type: "circle",
    source: "selected",
    filter: ["!", ["has", "endpoint"]],
    paint: {
      "circle-color": ["get", "color"],
      "circle-radius": POINT_RADIUS,
      "circle-stroke-color": "#0f172a",
      "circle-stroke-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        10,
        0,
        14,
        1,
      ],
    },
  });
  map.addLayer({
    id: "endpoints",
    type: "circle",
    source: "selected",
    filter: ["has", "endpoint"],
    paint: {
      "circle-color": [
        "case",
        ["==", ["get", "endpoint"], "start"],
        START_COLOR,
        END_COLOR,
      ],
      "circle-radius": 7,
      "circle-stroke-color": ["case", ["has", "raw"], RAW_COLOR, "#ffffff"],
      "circle-stroke-width": ["case", ["has", "raw"], 3, 2],
    },
  });

  map.addSource("playback", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "playback-dots",
    type: "circle",
    source: "playback",
    paint: {
      "circle-color": ["get", "color"],
      "circle-radius": 7,
      "circle-stroke-color": "#0f172a",
      "circle-stroke-width": 2,
    },
  });
}
