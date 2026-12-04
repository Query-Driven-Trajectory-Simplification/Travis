"use client";

import { useEffect, useState } from "react";
import { WeekSlider } from "@/components/analysis/week-slider";
import { Checkbox } from "@/components/ui/checkbox";
import { HEATMAP_COLORS } from "@/components/map/constants";
import { useView } from "@/components/view/view-context";
import { AnalysisSection } from "@/components/analysis/analysis-section";
import { Notice } from "@/components/section";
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
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetchHeatmap()
      .then(setHeatmap)
      .catch(() => setFailed(true));
  }, []);
  const range = heatmap?.ranges.get(week);

  return (
    <AnalysisSection
      title="Heatmap"
      description="How many trajectories pass through each map cell. Always computed on Original."
      exploreLabel="Weeks"
      focus={null}
      compare={null}
      notice={
        failed ? (
          <Notice tone="error">
            Could not load the heatmap. Check BACKEND_HEATMAP_FILE in
            .env.local, then reload.
          </Notice>
        ) : (
          !heatmap && <Notice tone="loading">Loading heatmap…</Notice>
        )
      }
      explore={
        heatmap &&
        heatmap.weeks.length > 0 && (
          <>
            <WeekSlider
              weeks={heatmap.weeks}
              week={week}
              onChange={(week) => change({ queryHeatmapWeek: week })}
            />
            {week !== null && (
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={view.trajectoryWeekOnly}
                  onCheckedChange={(checked) =>
                    change({ trajectoryWeekOnly: checked === true })
                  }
                />
                Only draw trajectories from this week
              </label>
            )}
            {range && (
              <div className="flex flex-col gap-2 border-t pt-4">
                <span className="text-xs text-muted-foreground">
                  Trajectories per cell
                  {week === null
                    ? ", all weeks"
                    : `, week of ${formatDay(week)}`}
                </span>
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span>{formatNumber(range.min)}</span>
                  <span
                    aria-hidden
                    className="h-2 flex-1 rounded-full"
                    style={{
                      background: `linear-gradient(to right, ${HEATMAP_COLORS.join(", ")})`,
                    }}
                  />
                  <span>{formatNumber(range.max)}</span>
                </div>
              </div>
            )}
          </>
        )
      }
    />
  );
}
