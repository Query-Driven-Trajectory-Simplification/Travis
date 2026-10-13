import type {
  DataDrivenPropertyValueSpecification,
  FilterSpecification,
  Map,
} from "maplibre-gl";
import { DEFAULT_VIEW, tilesUrl, type Dataset } from "@/lib/mlsimp";
import {
  DATASET_COLORS,
  END_COLOR,
  HOVER_COLOR,
  NONE,
  START_COLOR,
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
const NO_TRAJECTORY: FilterSpecification = ["==", ["get", "id"], -1];

// Per dataset: a source with its lines, a hover highlight and its points. Which ones
// are visible, and the file each source reads, is set in use-layer-settings.
function addDatasetLayers(map: Map, dataset: Dataset) {
  map.addSource(dataset, {
    type: "vector",
    url: tilesUrl(dataset, DEFAULT_VIEW.rate),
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

  // The trajectory's points: tiny when zoomed out, clear dots up close
  map.addLayer({
    id: `${dataset}-points`,
    type: "circle",
    source: dataset,
    "source-layer": "points",
    paint: {
      "circle-color": DATASET_COLORS[dataset],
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
}

export function addTrackLayers(map: Map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === "symbol") {
      map.setLayoutProperty(layer.id, "visibility", "none");
    }
  }

  for (const dataset of DATASETS) addDatasetLayers(map, dataset);

  // Start and end of the selected trajectory. Every version shares its first and last
  // point, so the original's are used, whichever datasets are shown.
  map.addLayer({
    id: "endpoints",
    type: "circle",
    source: "original",
    "source-layer": "points",
    filter: NO_TRAJECTORY,
    paint: {
      "circle-color": [
        "case",
        ["==", ["get", "index"], 0],
        START_COLOR,
        END_COLOR,
      ],
      "circle-radius": 7,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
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
