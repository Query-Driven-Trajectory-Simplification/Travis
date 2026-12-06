import type { FilterSpecification } from "maplibre-gl";

export const HOVER_COLOR = "var(--map-hover)";
export const HOVER_HIGHLIGHT = false;
// Start and end stay off the red-to-yellow score colours: white and grey
export const START_COLOR = "var(--map-start)";
export const END_COLOR = "var(--map-end)";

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
  "flex items-center gap-1.5 rounded-lg border bg-background/85 px-2.5 py-1.5 text-xs text-foreground shadow-float backdrop-blur-sm transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50";
export const TRACK_COLOR = "var(--map-track)";
export const RAW_COLOR = "var(--map-raw)";
export const HEATMAP_COLORS = [
  "var(--map-heatmap-1)",
  "var(--map-heatmap-2)",
  "var(--map-heatmap-3)",
  "var(--map-heatmap-4)",
];
export const QUERY_RANGE_COLOR = "var(--map-query-range)";
export const RANGE_HIT_COLOR = "var(--map-range-hit)";
// The score scale, shared by every tab: how much of Original a simplification
// keeps, from none (dark red) to all (bright yellow). Lightness rises the whole
// way, so it still reads without colour vision. Used by the query dots and list bars.
export const RANGE_LOST_COLOR = "var(--map-range-lost)";
export const RANGE_HALF_COLOR = "var(--map-range-half)";
export const RANGE_KEPT_COLOR = "var(--map-range-kept)";
export const SCORE_GRADIENT = `linear-gradient(to right, ${RANGE_LOST_COLOR}, ${RANGE_HALF_COLOR}, ${RANGE_KEPT_COLOR})`;
// Colour on that scale for a share from 0 to 1
export function scoreColor(share: number): string {
  const t = Math.min(1, Math.max(0, share));
  const [from, to, local] =
    t < 0.5
      ? [RANGE_LOST_COLOR, RANGE_HALF_COLOR, t * 2]
      : [RANGE_HALF_COLOR, RANGE_KEPT_COLOR, (t - 0.5) * 2];
  return `color-mix(in srgb, ${to} ${Math.round(local * 100)}%, ${from})`;
}

// MapLibre can't read CSS variables, so the map gets their computed values
export function resolveTokens<T>(value: T): T {
  if (typeof value === "string") {
    const match = /^var\((--[\w-]+)\)$/.exec(value);
    return (
      match
        ? getComputedStyle(document.documentElement)
            .getPropertyValue(match[1])
            .trim()
        : value
    ) as T;
  }
  if (Array.isArray(value)) return value.map(resolveTokens) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, resolveTokens(entry)]),
    ) as T;
  return value;
}
// Something Original finds that a simplification loses: dashed, in every tab
const LOST_COLOR = "var(--map-lost)";
export const LOST_DASH = (color = LOST_COLOR) =>
  `linear-gradient(to right, ${color} 3px, transparent 3px) 0 0 / 5px 100% repeat-x`;
// Kept for the map layers' names
export const RANGE_LOST_LINE_COLOR = LOST_COLOR;
// Something a simplification finds that Original doesn't
export const RANGE_EXTRA_COLOR = "var(--map-range-extra)";
export const KNN_QUERY_COLOR = "var(--map-knn-query)";
export const KNN_NEIGHBOUR_COLOR = "var(--map-knn-neighbour)";
export const ENDPOINT_RING_COLOR = "var(--map-endpoint-ring)";
export const RAW_OTHER_COLOR = "var(--map-raw-other)";
export const FOCUS_CASING_COLOR = "var(--map-focus-casing)";
// Neighbours on Original that a simplified dataset no longer finds
export const KNN_LOST_COLOR = LOST_COLOR;
// rank 0 is the query; neighbours fade from 1 (nearest) to 0.4 (5th)
export const knnOpacity = (rank: number) =>
  rank === 0 ? 1 : Math.max(0.4, 1 - (rank - 1) * 0.15);
