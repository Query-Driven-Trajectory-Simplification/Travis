import type { FilterSpecification } from "maplibre-gl";

export const HOVER_COLOR = "#ffffff";
export const HOVER_HIGHLIGHT = false;
export const START_COLOR = "#22c55e";
export const END_COLOR = "#ef4444";

export const NONE: FilterSpecification = ["==", ["get", "id"], ""];
export const onlyId = (id: string | number): FilterSpecification => [
  "==",
  ["get", "id"],
  id,
];

export const MAP_CENTER: [number, number] = [116.35, 39.95];
export const TRACK_COLOR = "#e4e4e7";
export const RAW_COLOR = "#f59e0b";
export const HEATMAP_COLORS = ["#3b0764", "#a21caf", "#f43f5e", "#fde047"];
export const QUERY_RANGE_COLOR = "#fb923c";
export const RANGE_HIT_COLOR = "#38bdf8";
export const RANGE_HIT_GRADIENT =
  "linear-gradient(to right, hsl(190, 85%, 62%), hsl(300, 85%, 62%), hsl(60, 85%, 62%))";
export const rangeHitColor = (index: number, count: number) =>
  `hsl(${Math.round(190 + (index * 230) / Math.max(1, count - 1)) % 360}, 85%, 62%)`;
export const KNN_QUERY_COLOR = "#facc15";
export const KNN_NEIGHBOUR_COLOR = "#2dd4bf";
// Neighbours on Original that a simplified dataset no longer finds
export const KNN_LOST_COLOR = "#a1a1aa";
// rank 0 is the query; neighbours fade from 1 (nearest) to 0.4 (5th)
export const knnOpacity = (rank: number) =>
  rank === 0 ? 1 : Math.max(0.4, 1 - (rank - 1) * 0.15);
