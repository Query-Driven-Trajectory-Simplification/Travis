"use client";

import { useEffect, useState } from "react";
import { Slider } from "@/components/ui/slider";
import type { Knn } from "@/lib/knn";
import {
  fetchHeatmap,
  fetchRange,
  formatDay,
  type CellRange,
  type QueryWeek,
} from "@/lib/queries";
import { formatNumber } from "@/lib/utils";
import {
  DATASET,
  fileName,
  formatRate,
  shownVersions,
  type View,
} from "@/lib/dataset";
import {
  VERSION_COLORS,
  HEATMAP_COLORS,
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  knnOpacity,
  NONE,
  onlyId,
  QUERY_RANGE_COLOR,
  RAW_COLOR,
} from "./constants";
import { useMapContext } from "./map-context";
import { useSelection, useSetView } from "./use-selection";
import { OTHER_PIECE_COLOR } from "./use-raw-pieces";

function WeekSlider({
  weeks,
  week,
  onChange,
}: {
  weeks: QueryWeek[];
  week: number | null;
  onChange: (week: number | null) => void;
}) {
  const position =
    week === null
      ? 0
      : Math.max(
          0,
          weeks.findIndex(({ start }) => start === week),
        );
  const shown = weeks[position];
  return (
    <div className="flex basis-full flex-col gap-2 pl-6">
      <div className="flex items-baseline justify-between gap-4">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={week === null}
            onChange={(event) =>
              onChange(event.target.checked ? null : shown.start)
            }
            className="size-4 accent-primary"
          />
          All weeks
        </label>
        <span className="text-xs text-muted-foreground tabular-nums">
          {week === null
            ? `${weeks.length} weeks`
            : `${formatDay(shown.start)} – ${formatDay(shown.end)} (${position + 1} of ${weeks.length})`}
        </span>
      </div>
      {week !== null && (
        <Slider
          min={0}
          max={weeks.length - 1}
          step={1}
          value={[position]}
          onValueChange={(value) => {
            const start = weeks[Array.isArray(value) ? value[0] : value].start;
            if (start !== week) onChange(start);
          }}
        />
      )}
    </div>
  );
}

export function LayerControls({
  view: urlView,
  rates,
  knn,
}: {
  view: View;
  rates: string[];
  knn: Knn | null;
}) {
  const setUrlView = useSetView();
  const select = useSelection();
  const { mapRef } = useMapContext();
  const [view, setView] = useState(urlView);
  const [prevUrlView, setPrevUrlView] = useState(urlView);
  if (
    urlView.show !== prevUrlView.show ||
    urlView.rate !== prevUrlView.rate ||
    urlView.original !== prevUrlView.original ||
    urlView.raw !== prevUrlView.raw ||
    urlView.basemap !== prevUrlView.basemap ||
    urlView.queryHeatmap !== prevUrlView.queryHeatmap ||
    urlView.queryHeatmapWeek !== prevUrlView.queryHeatmapWeek ||
    urlView.queryRange !== prevUrlView.queryRange ||
    urlView.queryRangeWeek !== prevUrlView.queryRangeWeek ||
    urlView.queryKnn !== prevUrlView.queryKnn ||
    urlView.knnQuery !== prevUrlView.knnQuery
  ) {
    setPrevUrlView(urlView);
    setView(urlView);
  }

  const change = (patch: Partial<View>) => {
    const next = { ...view, ...patch };
    setView(next);
    setUrlView(next);
  };

  const {
    show,
    rate,
    original,
    raw,
    basemap,
    queryHeatmap,
    queryHeatmapWeek,
    queryRange,
    queryRangeWeek,
    queryKnn,
    knnQuery,
  } = view;

  const [heatmap, setHeatmap] = useState<{
    weeks: QueryWeek[];
    ranges: Map<number | null, CellRange>;
  } | null>(null);
  const [rangeWeeks, setRangeWeeks] = useState<QueryWeek[] | null>(null);
  useEffect(() => {
    if (!queryHeatmap) return;
    fetchHeatmap()
      .then(setHeatmap)
      .catch(() => {});
  }, [queryHeatmap]);
  useEffect(() => {
    if (!queryRange) return;
    fetchRange()
      .then((range) => setRangeWeeks(range.weeks))
      .catch(() => {});
  }, [queryRange]);
  const heatmapRange = heatmap?.ranges.get(queryHeatmapWeek);
  const activeKnn =
    knnQuery === "all" ? "all" : (knnQuery ?? knn?.queries[0]?.id ?? null);
  const hoverKnn = (id: number | null) => {
    const map = mapRef.current;
    if (map?.getLayer("knn-hover")) {
      map.setFilter("knn-hover", id === null ? NONE : onlyId(id));
    }
  };

  const files = shownVersions(view).map(
    (version) => `${fileName(version, rate)}.pmtiles`,
  );

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <span className="flex items-center gap-2 font-medium">
        {show && (
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: VERSION_COLORS.data }}
          />
        )}
        {DATASET}
      </span>

      <div className="flex items-baseline justify-between">
        <span className="text-muted-foreground">Compression rate</span>
        <span className="font-semibold tabular-nums">{formatRate(rate)}</span>
      </div>
      {rates.length > 1 && (
        <Slider
          min={0}
          max={rates.length - 1}
          step={1}
          value={[rate === null ? 0 : rates.indexOf(rate)]}
          onValueChange={(value) => {
            const index = Array.isArray(value) ? value[0] : value;
            if (rates[index] !== rate) change({ rate: rates[index] });
          }}
        />
      )}
      <span className="truncate font-mono text-xs text-muted-foreground">
        {files.length > 0 ? files.join(" + ") : "Nothing shown"}
      </span>

      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t pt-3">
        {rates.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={show}
              onChange={(event) => change({ show: event.target.checked })}
              className="size-4 accent-primary"
            />
            Show compressed trajectories
          </label>
        )}
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={basemap}
            onChange={(event) => change({ basemap: event.target.checked })}
            className="size-4 accent-primary"
          />
          Show background map
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={original}
            onChange={(event) => change({ original: event.target.checked })}
            className="size-4 accent-primary"
          />
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: VERSION_COLORS.original }}
          />
          Show filtered data (backend)
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={raw}
            onChange={(event) => change({ raw: event.target.checked })}
            className="size-4 accent-primary"
          />
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: RAW_COLOR }}
          />
          Show raw data (before backend filtering)
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={queryHeatmap}
            onChange={(event) => change({ queryHeatmap: event.target.checked })}
            className="size-4 accent-primary"
          />
          <span
            className="h-2 w-4 rounded-full"
            style={{
              background: `linear-gradient(to right, ${HEATMAP_COLORS.join(", ")})`,
            }}
          />
          Show heatmap (queries)
        </label>
        {queryHeatmap && heatmap && heatmap.weeks.length > 0 && (
          <WeekSlider
            weeks={heatmap.weeks}
            week={queryHeatmapWeek}
            onChange={(week) => change({ queryHeatmapWeek: week })}
          />
        )}
        {queryHeatmap && heatmapRange && (
          <span className="flex basis-full flex-wrap items-center gap-x-2 pl-6 text-xs text-muted-foreground">
            Trajectories per cell
            {queryHeatmapWeek === null
              ? " over all weeks"
              : ` in the week of ${formatDay(queryHeatmapWeek)}`}
            :
            <span
              className="size-2.5 rounded-sm"
              style={{ backgroundColor: HEATMAP_COLORS[0] }}
            />
            min {formatNumber(heatmapRange.min)}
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
            max {formatNumber(heatmapRange.max)}
          </span>
        )}
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={queryRange}
            onChange={(event) => change({ queryRange: event.target.checked })}
            className="size-4 accent-primary"
          />
          <span
            className="size-2 border"
            style={{ borderColor: QUERY_RANGE_COLOR }}
          />
          Show range queries (queries)
        </label>
        {queryRange && rangeWeeks && rangeWeeks.length > 0 && (
          <WeekSlider
            weeks={rangeWeeks}
            week={queryRangeWeek}
            onChange={(week) => change({ queryRangeWeek: week })}
          />
        )}
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={queryKnn}
            onChange={(event) => change({ queryKnn: event.target.checked })}
            className="size-4 accent-primary"
          />
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: KNN_QUERY_COLOR }}
          />
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: KNN_NEIGHBOUR_COLOR }}
          />
          Show kNN queries (query + neighbours)
        </label>
        {queryKnn && knn && knn.queries.length > 0 && (
          <div className="flex basis-full flex-wrap items-center gap-1 pl-6">
            <span className="mr-1 text-muted-foreground">Query</span>
            {(["all", ...knn.queries.map(({ id }) => id)] as const).map(
              (id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => change({ knnQuery: id })}
                  className={`rounded-md border px-2 py-0.5 tabular-nums ${
                    activeKnn === id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  }`}
                >
                  {id === "all" ? "All" : `#${id}`}
                </button>
              ),
            )}
          </div>
        )}
        {queryKnn && knn?.active && (
          <ol className="flex basis-full flex-col pl-6 text-xs">
            {knn.active.trajectories.map(({ id, rank, points, startTime }) => (
              <li key={id}>
                <button
                  type="button"
                  onMouseEnter={() => hoverKnn(id)}
                  onMouseLeave={() => hoverKnn(null)}
                  onFocus={() => hoverKnn(id)}
                  onBlur={() => hoverKnn(null)}
                  onClick={() => select(id)}
                  className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left tabular-nums hover:bg-muted"
                >
                  <span
                    className="h-1 w-4 shrink-0 rounded-full"
                    style={{
                      backgroundColor:
                        rank === 0 ? KNN_QUERY_COLOR : KNN_NEIGHBOUR_COLOR,
                      opacity: knnOpacity(rank),
                    }}
                  />
                  <span className="w-16 shrink-0 text-muted-foreground">
                    {rank === 0 ? "Query" : `${rank}. nearest`}
                  </span>
                  <span className="font-medium">#{id}</span>
                  <span className="ml-auto text-muted-foreground">
                    {formatNumber(points)} points · {formatDay(startTime)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
        {/* REVERT: raw-pieces (see raw-pieces-note.md) */}
        {raw && (
          <span className="flex basis-full flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            With a trajectory selected, its raw file:
            <span
              className="h-0.5 w-4"
              style={{ backgroundColor: RAW_COLOR }}
            />
            its own stretch (under the white line)
            <span
              className="h-0.5 w-4"
              style={{ backgroundColor: OTHER_PIECE_COLOR }}
            />
            other backend pieces
            <span
              className="h-0.5 w-4 border-t-2 border-dashed"
              style={{ borderColor: RAW_COLOR }}
            />
            dropped by the backend
          </span>
        )}
      </div>
    </div>
  );
}
