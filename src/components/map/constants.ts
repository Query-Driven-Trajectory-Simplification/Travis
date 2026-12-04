import type { FilterSpecification } from "maplibre-gl";

export const HOVER_COLOR = "#ffffff";
export const HOVER_HIGHLIGHT = false;
// Start and end stay off the red-to-yellow score colours: white and grey
export const START_COLOR = "#ffffff";
export const END_COLOR = "#71717a";

export const NONE: FilterSpecification = ["==", ["get", "id"], ""];
export const onlyId = (id: string | number): FilterSpecification => [
  "==",
  ["get", "id"],
  id,
];

export const MAP_CENTER: [number, number] = [116.35, 39.95];
export const MAP_ZOOM = 10;
// The floating buttons in the map's corner
export const MAP_BUTTON =
  "flex items-center gap-1.5 rounded-lg border bg-background/85 px-2.5 py-1.5 text-xs text-foreground shadow-[0_2px_8px_rgb(0_0_0/0.35)] backdrop-blur-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50";
export const TRACK_COLOR = "#e4e4e7";
export const RAW_COLOR = "#f59e0b";
export const HEATMAP_COLORS = ["#3b0764", "#a21caf", "#f43f5e", "#fde047"];
export const QUERY_RANGE_COLOR = "#fb923c";
export const RANGE_HIT_COLOR = "#38bdf8";
// The score scale, shared by every tab: how much of Original a simplification
// keeps, from none (dark red) to all (bright yellow). Lightness rises the whole
// way, so it still reads without colour vision. Used by the query dots and list bars.
export const RANGE_LOST_COLOR = "#dc2626";
export const RANGE_HALF_COLOR = "#f97316";
export const RANGE_KEPT_COLOR = "#fde047";
export const SCORE_GRADIENT = `linear-gradient(to right, ${RANGE_LOST_COLOR}, ${RANGE_HALF_COLOR}, ${RANGE_KEPT_COLOR})`;
// Colour on that scale for a share from 0 to 1
export function scoreColor(share: number): string {
  const t = Math.min(1, Math.max(0, share));
  const [from, to, local] =
    t < 0.5
      ? [RANGE_LOST_COLOR, RANGE_HALF_COLOR, t * 2]
      : [RANGE_HALF_COLOR, RANGE_KEPT_COLOR, (t - 0.5) * 2];
  const channel = (hex: string, i: number) =>
    parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const mixed = [0, 1, 2].map((i) =>
    Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * local),
  );
  return `rgb(${mixed.join(", ")})`;
}
// Something Original finds that a simplification loses: dashed, in every tab
export const LOST_COLOR = "#e4e4e7";
export const LOST_DASH = (color = LOST_COLOR) =>
  `repeating-linear-gradient(to right, ${color} 0 3px, transparent 3px 5px)`;
// Kept for the map layers' names
export const RANGE_LOST_LINE_COLOR = LOST_COLOR;
// Something a simplification finds that Original doesn't
export const RANGE_EXTRA_COLOR = "#c084fc";
export const KNN_QUERY_COLOR = "#facc15";
export const KNN_NEIGHBOUR_COLOR = "#2dd4bf";
export const FOCUS_CASING_COLOR = "#09090b";
export const POINT_STROKE_COLOR = FOCUS_CASING_COLOR;
// Neighbours of a cluster's medoid that an earlier cluster claimed first
export const TAKEN_COLOR = "#fb923c";
// Neighbours on Original that a simplified dataset no longer finds
export const KNN_LOST_COLOR = LOST_COLOR;
// rank 0 is the query; neighbours fade from 1 (nearest) to 0.4 (5th)
export const knnOpacity = (rank: number) =>
  rank === 0 ? 1 : Math.max(0.4, 1 - (rank - 1) * 0.15);
