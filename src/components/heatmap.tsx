"use client";

import { useEffect, useState } from "react";
import { WeekSlider } from "@/components/map/layer-controls";
import { HEATMAP_COLORS } from "@/components/map/constants";
import { useView } from "@/components/view-context";
import {
  fetchHeatmap,
  formatDay,
  type CellRange,
  type QueryWeek,
} from "@/lib/queries";
import { formatNumber } from "@/lib/utils";

export function HeatmapCard() {
  const { view, change } = useView();
  const week = view.queryHeatmapWeek;
  const [heatmap, setHeatmap] = useState<{
    weeks: QueryWeek[];
    ranges: Map<number | null, CellRange>;
  } | null>(null);
  useEffect(() => {
    fetchHeatmap()
      .then(setHeatmap)
      .catch(() => {});
  }, []);
  const range = heatmap?.ranges.get(week);

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <span>Heatmap</span>
      {heatmap && heatmap.weeks.length > 0 && (
        <WeekSlider
          weeks={heatmap.weeks}
          week={week}
          onChange={(week) => change({ queryHeatmapWeek: week })}
        />
      )}
      {range && (
        <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          Trajectories per cell
          {week === null
            ? " over all weeks"
            : ` in the week of ${formatDay(week)}`}
          :
          <span
            className="size-2.5 rounded-sm"
            style={{ backgroundColor: HEATMAP_COLORS[0] }}
          />
          min {formatNumber(range.min)}
          <span
            className="h-2 w-12 rounded-full"
            style={{
              background: `linear-gradient(to right, ${HEATMAP_COLORS.join(", ")})`,
            }}
          />
          <span
            className="size-2.5 rounded-sm"
            style={{ backgroundColor: HEATMAP_COLORS.at(-1) }}
          />
          max {formatNumber(range.max)}
        </span>
      )}
    </div>
  );
}
