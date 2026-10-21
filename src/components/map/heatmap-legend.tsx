import { formatDay, heatmapLevel } from "@/lib/backend-print";
import { formatNumber } from "@/lib/utils";
import { HEATMAP_COLORS } from "./constants";
import type { HeatmapLegend, HoveredCell } from "./use-backend-print";

const GRADIENT = `linear-gradient(to right, ${HEATMAP_COLORS.join(", ")})`;

const CARD =
  "rounded-lg border bg-card/95 px-3 py-2 text-sm text-card-foreground shadow-md";

// The colour the map gives a level (0 to 1), as the fill-color interpolation does
function colorAt(level: number) {
  const stops = HEATMAP_COLORS.map((color) =>
    [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)),
  );
  const at = Math.min(Math.max(level, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(at), stops.length - 2);
  const t = at - i;
  const [r, g, b] = stops[i].map((c, j) =>
    Math.round(c + (stops[i + 1][j] - c) * t),
  );
  return `rgb(${r}, ${g}, ${b})`;
}

const coordinate = (from: number, to: number) =>
  `${from.toFixed(3)} – ${to.toFixed(3)}`;

// What the heatmap's colours mean: a log scale from 1 trajectory to the heaviest cell
// shown, with √max halfway (see heatmapLevel)
export function HeatmapLegendCard({
  legend: { set, max, week, position, weekCount },
  hoveredWeight,
}: {
  legend: HeatmapLegend;
  hoveredWeight: number | null;
}) {
  const ticks = max > 1 ? [1, Math.round(Math.sqrt(max)), max] : [max];
  return (
    <div className={`absolute top-3 right-3 flex w-64 flex-col gap-2 ${CARD}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">
          Heatmap <span className="text-muted-foreground">· {set}</span>
        </span>
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {week
            ? `${formatDay(week.start)} – ${formatDay(week.end)}`
            : "all weeks"}
        </span>
      </div>
      <span className="text-xs text-muted-foreground">
        {week === null
          ? `${weekCount} weeks summed`
          : position === -1
            ? "No cells this week"
            : `Week ${position + 1} of ${weekCount}`}
        {" · trajectories per cell"}
      </span>

      <div className="relative">
        <div className="h-2.5 rounded-full" style={{ background: GRADIENT }} />
        {/* The hovered cell's place on the scale */}
        {hoveredWeight !== null && (
          <div
            className="absolute -top-1 h-4.5 w-1 -translate-x-1/2 rounded-full border border-card bg-white"
            style={{ left: `${heatmapLevel(hoveredWeight, max) * 100}%` }}
          />
        )}
      </div>
      <div className="flex justify-between font-mono text-xs tabular-nums text-muted-foreground">
        {ticks.map((tick, i) => (
          <span key={i}>
            {formatNumber(tick)}
            {i === ticks.length - 1 && " trajectories"}
          </span>
        ))}
      </div>
    </div>
  );
}

// The hovered cell's values, next to the cursor
export function HeatmapHover({
  hovered: { x, y, cell },
}: {
  hovered: HoveredCell;
}) {
  return (
    <div
      className={`pointer-events-none absolute flex flex-col gap-1 ${CARD}`}
      style={{ left: x + 14, top: y + 14 }}
    >
      <span className="flex items-center gap-2">
        <span
          className="size-2.5 rounded-sm"
          style={{ backgroundColor: colorAt(cell.level) }}
        />
        <span className="font-semibold tabular-nums">
          {formatNumber(cell.weight)}
        </span>
        trajector{cell.weight === 1 ? "y" : "ies"}
      </span>
      {cell.weeks > 1 && (
        <span className="text-xs text-muted-foreground">
          over {cell.weeks} weeks
        </span>
      )}
      <span className="font-mono text-xs text-muted-foreground tabular-nums">
        lat {coordinate(cell.min_lat, cell.max_lat)}
        <br />
        lon {coordinate(cell.min_lon, cell.max_lon)}
      </span>
    </div>
  );
}
