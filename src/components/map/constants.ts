import type { FilterSpecification } from "maplibre-gl";
import type { Dataset } from "@/lib/mlsimp";

export const HOVER_COLOR = "#ffffff";
export const HOVER_HIGHLIGHT = false; // set to true to highlight the hovered trajectory
export const START_COLOR = "#22c55e";
export const END_COLOR = "#ef4444";

export const NONE: FilterSpecification = ["==", ["get", "id"], ""];
export const onlyId = (id: string | number): FilterSpecification => [
  "==",
  ["get", "id"],
  id,
];

export const MAP_CENTER: [number, number] = [116.35, 39.95]; // Beijing
// One colour per variant, so data and gau can be told apart when drawn together
export const DATASET_COLORS: Record<Dataset, string> = {
  data: "#38bdf8",
  gau: "#f472b6",
  original: "#e4e4e7",
};
