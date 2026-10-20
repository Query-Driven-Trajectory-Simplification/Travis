import type { DataDrivenPropertyValueSpecification, Map } from "maplibre-gl";
import { RAW_TILES, tilesUrl, type Dataset } from "@/lib/mlsimp";
import {
  DATASET_COLORS,
  END_COLOR,
  HOVER_COLOR,
  NONE,
  RAW_COLOR,
  START_COLOR,
  BOX_COLOR,
  HEATMAP_COLORS,
} from "./constants";

// Drawn bottom to top: the original underneath, so the simplified lines sit on it
export const DATASETS: Dataset[] = ["original", "data"];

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

// Per dataset: a source with its lines and a hover highlight. Which ones
// are visible, and the file each source reads, is set in use-layer-settings (until then
// both read the original).
function addDatasetLayers(map: Map, dataset: Dataset) {
  map.addSource(dataset, {
    type: "vector",
    url: tilesUrl(dataset, null),
  });

  map.addLayer({
    id: `${dataset}-line`,
    type: "line",
    source: dataset,
    "source-layer": "tracks",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: {
      "line-color": DATASET_COLORS[dataset],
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
    id: `${dataset}-hover`,
    type: "line",
    source: dataset,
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

  // Raw GeoLife underneath everything; hidden until turned on (use-layer-settings)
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

  // The backend's heatmap under the trajectories; hidden until turned on and filled
  // when first shown (use-backend-print)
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
  // The hovered cell's outline (use-backend-print)
  map.addLayer({
    id: "heatmap-hover",
    type: "line",
    source: "heatmap",
    filter: ["==", ["get", "key"], ""],
    layout: { visibility: "none" },
    paint: { "line-color": HOVER_COLOR, "line-width": 1.5 },
  });

  for (const dataset of DATASETS) addDatasetLayers(map, dataset);

  // The backend's box queries over the trajectories, likewise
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

  // The selected trajectory's points, straight from the parquet (see use-selected-track):
  // tiny when zoomed out, clear dots up close, plus its start and end on top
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
      // Raw GeoLife's start and end get an outline in its colour
      "circle-stroke-color": ["case", ["has", "raw"], RAW_COLOR, "#ffffff"],
      "circle-stroke-width": ["case", ["has", "raw"], 3, 2],
    },
  });

  // Playback: one dot per shown version of the selected trajectory; see playback.tsx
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
