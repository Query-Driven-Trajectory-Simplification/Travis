import type { FilterSpecification } from "maplibre-gl";
import type { Dataset } from "@/lib/mlsimp";

export const HOVER_COLOR = "#ffffff";
export const HOVER_HIGHLIGHT = false; // set to true to highlight the hovered trajectory
export const HEATMAP_HOVER_HIGHLIGHT = false; // set to true to outline the hovered heatmap cell
export const START_COLOR = "#22c55e";
export const END_COLOR = "#ef4444";

export const NONE: FilterSpecification = ["==", ["get", "id"], ""];
export const onlyId = (id: string | number): FilterSpecification => [
  "==",
  ["get", "id"],
  id,
];

export const MAP_CENTER: [number, number] = [116.35, 39.95]; // Beijing
// One colour per dataset, so the simplification and the original can be told apart
export const DATASET_COLORS: Record<Dataset, string> = {
  data: "#38bdf8",
  original: "#e4e4e7",
};
export const RAW_COLOR = "#f59e0b";
// The backend's heatmap, from its lightest cells to its heaviest, and its box queries
export const HEATMAP_COLORS = ["#3b0764", "#a21caf", "#f43f5e", "#fde047"];
export const BOX_COLOR = "#a3e635";
