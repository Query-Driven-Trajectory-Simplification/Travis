import type {
  CircleLayerSpecification,
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  Map,
} from "maplibre-gl";
import { RAW_TILES, tilesUrl } from "@/lib/dataset";
import type { CellRange } from "@/lib/queries";
import {
  TRACK_COLOR,
  END_COLOR,
  HOVER_COLOR,
  NONE,
  RAW_COLOR,
  START_COLOR,
  HEATMAP_COLORS,
  KNN_LOST_COLOR,
  RANGE_LOST_LINE_COLOR,
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  QUERY_RANGE_COLOR,
  RANGE_HIT_COLOR,
  RANGE_KEPT_COLOR,
  RANGE_HALF_COLOR,
  RANGE_LOST_COLOR,
  FOCUS_CASING_COLOR,
  POINT_STROKE_COLOR,
} from "@/components/map/constants";

export const TRACK_LINE = "original-line";
export const TRACK_HOVER = "original-hover";
export const RANGE_HITS = "range-hits";
export const RANGE_HITS_FILTERED = "range-hits-filtered";
export const RANGE_POINTS = "query-range-points";
export const RANGE_LOST = "range-lost";
export const COMPARE_LOST = "compare-lost";
export const COMPARE_MEMBERS = "compare-members";
export const COMPARE_MEMBERS_SIMPLIFIED = "compare-members-simplified";
export const COMPARE_FOCUS = "compare-focus";
export const COMPARE_FOCUS_SIMPLIFIED = "compare-focus-simplified";
export const COMPARE_FOCUS_CASING = "compare-focus-casing";
export const COMPARE_FOCUS_SIMPLIFIED_CASING =
  "compare-focus-simplified-casing";
export const COMPARE_HOVER = "compare-hover";
export const COMPARE_POINTS = "compare-points";
export const COMPARE_TUBES = "compare-tubes";

// Query dots are coloured like the range query dots: red when a
// simplification keeps none of the answer, yellow when it keeps all
const TUBE_METRES = 300;
const METRES_PER_PIXEL_AT_16 =
  (156543.03 * Math.cos((40 * Math.PI) / 180)) / 2 ** 16;

const weighted = (from: number, to: number): ExpressionSpecification => [
  "+",
  from,
  ["*", to - from, ["coalesce", ["get", "weight"], 0]],
];

const queryDotPaint: CircleLayerSpecification["paint"] = {
  "circle-color": [
    "match",
    ["get", "kind"],
    "start",
    START_COLOR,
    "end",
    END_COLOR,
    // No score (Original, or a dataset from an older backend run): neutral grey
    [
      "case",
      ["==", ["typeof", ["get", "kept"]], "number"],
      [
        "interpolate",
        ["linear"],
        ["get", "kept"],
        0,
        RANGE_LOST_COLOR,
        0.5,
        RANGE_HALF_COLOR,
        1,
        RANGE_KEPT_COLOR,
      ],
      KNN_LOST_COLOR,
    ],
  ],
  // Zoom has to be the top-level input, so the kind is checked per stop
  "circle-radius": [
    "interpolate",
    ["linear"],
    ["zoom"],
    8,
    ["case", ["==", ["get", "kind"], "query"], 2, 7],
    12,
    ["case", ["==", ["get", "kind"], "query"], 4, 7],
    16,
    7,
  ],
  "circle-opacity": ["case", ["==", ["get", "kind"], "query"], 0.85, 1],
  "circle-stroke-color": POINT_STROKE_COLOR,
  "circle-stroke-width": ["case", ["==", ["get", "kind"], "query"], 0, 2],
};

// Log scale from the fewest (first colour) to the most (last colour)
// trajectories in a cell
export const heatmapColor = ({ min, max }: CellRange) => {
  const from = Math.log(1 + min);
  // interpolate needs rising stops, so a week where every cell is equal gets a range of 1
  const to = Math.max(Math.log(1 + max), from + 1);
  return [
    "interpolate",
    ["linear"],
    ["ln", ["+", 1, ["get", "trajectories"]]],
    ...HEATMAP_COLORS.flatMap((color, i) => [
      from + ((to - from) * i) / (HEATMAP_COLORS.length - 1),
      color,
    ]),
  ] as unknown as ExpressionSpecification;
};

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

function addOriginalLayers(map: Map) {
  map.addSource("original", {
    type: "vector",
    url: tilesUrl(),
  });

  map.addLayer({
    id: TRACK_LINE,
    type: "line",
    source: "original",
    "source-layer": "tracks",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: {
      "line-color": TRACK_COLOR,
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
    id: TRACK_HOVER,
    type: "line",
    source: "original",
    "source-layer": "tracks",
    filter: NONE,
    layout: { "line-join": "round", "line-cap": "round" },
    paint: {
      "line-color": HOVER_COLOR,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 2, 16, 5],
    },
  });
}

export function addTrackLayers(map: Map, { raw }: { raw: boolean }) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === "symbol") {
      map.setLayoutProperty(layer.id, "visibility", "none");
    }
  }

  if (raw) addRawLayer(map);
  addRestOfTrackLayers(map);
}

function addRawLayer(map: Map) {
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
}

function addRestOfTrackLayers(map: Map) {
  map.addSource("query-heatmap", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addSource("filtered", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addSource("filtered-points", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "filtered-points",
    type: "circle",
    source: "filtered-points",
    layout: { visibility: "none" },
    paint: {
      "circle-color": TRACK_COLOR,
      "circle-radius": POINT_RADIUS,
      "circle-stroke-color": POINT_STROKE_COLOR,
      "circle-stroke-width": 1,
    },
  });
  map.addLayer({
    id: "filtered-line",
    type: "line",
    source: "filtered",
    layout: { "line-join": "round", "line-cap": "round", visibility: "none" },
    paint: {
      "line-color": TRACK_COLOR,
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
    id: "query-heatmap-fill",
    type: "fill",
    source: "query-heatmap",
    layout: { visibility: "none" },
    paint: {
      "fill-color": heatmapColor({ min: 1, max: 1 }),
      "fill-opacity": 0.55,
    },
  });

  addOriginalLayers(map);

  const hitWidth: ExpressionSpecification = [
    "interpolate",
    ["linear"],
    ["zoom"],
    8,
    1.5,
    12,
    2.5,
    16,
    4,
  ];
  map.addLayer({
    id: RANGE_HITS,
    type: "line",
    source: "original",
    "source-layer": "tracks",
    filter: NONE,
    layout: { "line-join": "round", "line-cap": "round", visibility: "none" },
    paint: { "line-color": RANGE_HIT_COLOR, "line-width": hitWidth },
  });
  map.addLayer({
    id: RANGE_HITS_FILTERED,
    type: "line",
    source: "filtered",
    filter: NONE,
    layout: { "line-join": "round", "line-cap": "round", visibility: "none" },
    paint: { "line-color": RANGE_HIT_COLOR, "line-width": hitWidth },
  });
  // Matches on Original that the simplified dataset no longer finds. Above
  // the kept ones, since they often share the same roads.
  map.addLayer({
    id: RANGE_LOST,
    type: "line",
    source: "original",
    "source-layer": "tracks",
    filter: NONE,
    layout: { "line-join": "round", visibility: "none" },
    paint: {
      "line-color": RANGE_LOST_LINE_COLOR,
      "line-opacity": 0.95,
      "line-dasharray": [2, 1.5],
      "line-width": hitWidth,
    },
  });

  map.addSource("query-range", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "query-range-fill",
    type: "fill",
    source: "query-range",
    layout: { visibility: "none" },
    // Boxes only show for one week at a time
    paint: { "fill-color": QUERY_RANGE_COLOR, "fill-opacity": 0.08 },
  });
  map.addLayer({
    id: "query-range-line",
    type: "line",
    source: "query-range",
    layout: { visibility: "none" },
    paint: {
      "line-color": QUERY_RANGE_COLOR,
      "line-width": 2,
      "line-opacity": 0.9,
    },
  });
  // All weeks at once: one dot per query at its box's centre, since 20,000
  // overlapping boxes are unreadable. Coloured by how much is kept.
  map.addSource(RANGE_POINTS, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: RANGE_POINTS,
    type: "circle",
    source: RANGE_POINTS,
    layout: { visibility: "none" },
    paint: {
      "circle-color": QUERY_RANGE_COLOR,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        8,
        1.5,
        12,
        3.5,
        16,
        6,
      ],
      "circle-opacity": 0.85,
    },
  });
  map.addLayer({
    id: "query-range-active",
    type: "line",
    source: "query-range",
    filter: NONE,
    layout: { visibility: "none" },
    paint: {
      "line-color": QUERY_RANGE_COLOR,
      "line-width": 3,
      "line-opacity": 1,
    },
  });

  map.addLayer({
    id: "knn-lost",
    type: "line",
    source: "original",
    "source-layer": "tracks",
    filter: NONE,
    layout: { "line-join": "round", visibility: "none" },
    paint: {
      "line-color": KNN_LOST_COLOR,
      "line-opacity": 0.8,
      "line-dasharray": [2, 2],
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.2, 16, 3],
    },
  });
  for (const [id, color, width] of [
    ["knn-neighbours", KNN_NEIGHBOUR_COLOR, [1.5, 4]],
    ["knn-query", KNN_QUERY_COLOR, [3, 7]],
    ["knn-hover", HOVER_COLOR, [2.5, 6]],
  ] as const) {
    map.addLayer({
      id,
      type: "line",
      source: "original",
      "source-layer": "tracks",
      filter: NONE,
      layout: { "line-join": "round", "line-cap": "round", visibility: "none" },
      paint: {
        "line-color": color,
        "line-width": [
          "interpolate",
          ["linear"],
          ["zoom"],
          8,
          width[0],
          16,
          width[1],
        ],
      },
    });
  }

  // Neighbours on a simplified dataset, drawn from its simplified routes.
  // Kept under the query, which always comes from the original tiles.
  map.addLayer(
    {
      id: "knn-neighbours-simplified",
      type: "line",
      source: "filtered",
      filter: NONE,
      layout: { "line-join": "round", "line-cap": "round", visibility: "none" },
      paint: {
        "line-color": KNN_NEIGHBOUR_COLOR,
        "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.5, 16, 4],
      },
    },
    "knn-query",
  );

  map.addSource("knn-track-points", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "knn-track-points",
    type: "circle",
    source: "knn-track-points",
    layout: { visibility: "none" },
    paint: {
      "circle-color": [
        "case",
        ["==", ["get", "rank"], 0],
        KNN_QUERY_COLOR,
        KNN_NEIGHBOUR_COLOR,
      ],
      "circle-opacity": ["get", "opacity"],
      "circle-radius": POINT_RADIUS,
      "circle-stroke-color": POINT_STROKE_COLOR,
      "circle-stroke-width": 1,
    },
  });

  map.addSource("knn-points", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: "knn-points",
    type: "circle",
    source: "knn-points",
    layout: { visibility: "none" },
    paint: queryDotPaint,
  });

  const lineWidth = (from: number, to: number): ExpressionSpecification => [
    "interpolate",
    ["linear"],
    ["zoom"],
    8,
    from,
    16,
    to,
  ];
  map.addLayer({
    id: COMPARE_LOST,
    type: "line",
    source: "original",
    "source-layer": "tracks",
    filter: NONE,
    layout: { "line-join": "round", visibility: "none" },
    paint: {
      "line-color": KNN_LOST_COLOR,
      "line-opacity": 0.8,
      "line-dasharray": [2, 2],
      "line-width": lineWidth(1.2, 3),
    },
  });
  map.addLayer({
    id: COMPARE_TUBES,
    type: "line",
    source: "original",
    "source-layer": "tracks",
    filter: NONE,
    layout: { "line-join": "round", "line-cap": "round", visibility: "none" },
    paint: {
      "line-color": KNN_LOST_COLOR,
      "line-opacity": 0.45,
      "line-width": [
        "interpolate",
        ["exponential", 2],
        ["zoom"],
        8,
        3,
        10,
        3,
        16,
        TUBE_METRES / METRES_PER_PIXEL_AT_16,
        22,
        (TUBE_METRES / METRES_PER_PIXEL_AT_16) * 64,
      ],
    },
  });
  for (const [id, source, color, width] of [
    [COMPARE_MEMBERS, "original", KNN_NEIGHBOUR_COLOR, [1.5, 4]],
    [COMPARE_MEMBERS_SIMPLIFIED, "filtered", KNN_NEIGHBOUR_COLOR, [1.5, 4]],
    [COMPARE_FOCUS_CASING, "original", FOCUS_CASING_COLOR, [6, 12]],
    [COMPARE_FOCUS_SIMPLIFIED_CASING, "filtered", FOCUS_CASING_COLOR, [6, 12]],
    [COMPARE_FOCUS, "original", KNN_QUERY_COLOR, [3, 7]],
    [COMPARE_FOCUS_SIMPLIFIED, "filtered", KNN_QUERY_COLOR, [3, 7]],
    [COMPARE_HOVER, "original", HOVER_COLOR, [2.5, 6]],
  ] as const) {
    map.addLayer({
      id,
      type: "line",
      source,
      ...(source === "original" ? { "source-layer": "tracks" } : {}),
      filter: NONE,
      layout: { "line-join": "round", "line-cap": "round", visibility: "none" },
      paint: {
        "line-color": color,
        "line-width": lineWidth(width[0], width[1]),
      },
    });
  }
  map.addSource(COMPARE_POINTS, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
  });
  map.addLayer({
    id: COMPARE_POINTS,
    type: "circle",
    source: COMPARE_POINTS,
    layout: { visibility: "none" },
    paint: {
      ...queryDotPaint,
      "circle-radius": [
        "interpolate",
        ["linear"],
        ["zoom"],
        8,
        ["case", ["==", ["get", "kind"], "query"], weighted(2, 6), 7],
        12,
        ["case", ["==", ["get", "kind"], "query"], weighted(3, 9), 7],
        16,
        ["case", ["==", ["get", "kind"], "query"], weighted(5, 12), 7],
      ],
    },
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
      "circle-stroke-color": POINT_STROKE_COLOR,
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
}
