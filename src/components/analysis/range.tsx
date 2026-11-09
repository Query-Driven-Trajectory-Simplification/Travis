"use client";

import type { ExpressionSpecification, LngLatBoundsLike } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import {
  NONE,
  RANGE_EXTRA_COLOR,
  RANGE_HIT_COLOR,
  RANGE_LOST_LINE_COLOR,
} from "@/components/map/constants";
import {
  RANGE_HITS,
  RANGE_HITS_FILTERED,
  RANGE_LOST,
  RANGE_POINTS,
} from "@/components/map/layers";
import { WeekSlider } from "@/components/analysis/week-slider";
import { useMapContext } from "@/components/map/map-context";
import { Checkbox } from "@/components/ui/checkbox";
import { Metric, Section } from "@/components/section";
import { useView } from "@/components/view/view-context";
import { datasetLabel } from "@/lib/dataset";
import { fetchRange, type QueryWeek, type RangeData } from "@/lib/queries";
import type { RangeOverview } from "@/lib/range";
import { ScoreTable } from "@/components/analysis/score-table";
import { cn, formatNumber } from "@/lib/utils";

type Bounds = [west: number, south: number, east: number, north: number];

function boundsOf(features: GeoJSON.Feature[]): Bounds | null {
  let bounds: Bounds | null = null;
  const visit = (coords: unknown): void => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number") {
      const [x, y] = coords as number[];
      bounds = bounds
        ? [
            Math.min(bounds[0], x),
            Math.min(bounds[1], y),
            Math.max(bounds[2], x),
            Math.max(bounds[3], y),
          ]
        : [x, y, x, y];
      return;
    }
    coords.forEach(visit);
  };
  for (const { geometry } of features) {
    if (geometry && "coordinates" in geometry) visit(geometry.coordinates);
  }
  return bounds;
}

const LIST_LIMIT = 100;

const COLUMNS =
  "grid grid-cols-[minmax(4rem,1fr)_minmax(5rem,2fr)_minmax(3.5rem,auto)] items-center gap-2";

export function RangeCard({ overview }: { overview: RangeOverview | null }) {
  const { view, change } = useView();
  const [hoveredHit, setHoveredHit] = useState<number | null>(null);
  const {
    mapRef,
    loaded,
    activeRangeQuery: activeQuery,
    setActiveRangeQuery: setActiveQuery,
  } = useMapContext();
  const [weeks, setWeeks] = useState<QueryWeek[] | null>(null);
  const [rangeData, setRangeData] = useState<RangeData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    fetchRange(view.trajectoryDataset)
      .then((range) => {
        if (!current) return;
        setRangeData(range);
        setWeeks(range.weeks);
        setFailed(false);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [view.trajectoryDataset]);

  // The picked query's matches: kept (found on both), lost (Original only)
  // and extra (the simplified dataset only). On Original everything is kept.
  const hits = useMemo(() => {
    if (activeQuery === null) return null;
    const properties = rangeData?.data.features.find(
      ({ properties }) => properties?.query === activeQuery,
    )?.properties;
    const found = (properties?.ids as number[] | undefined) ?? [];
    const original = (properties?.originalIds as number[] | undefined) ?? [];
    const foundSet = new Set(found);
    const originalSet = new Set(original);
    return {
      found,
      kept: original.filter((id) => foundSet.has(id)),
      lost: original.filter((id) => !foundSet.has(id)),
      extra: found.filter((id) => !originalSet.has(id)),
    };
  }, [activeQuery, rangeData]);
  const hitIds = hits?.found ?? null;
  const lostIds = useMemo(() => hits?.lost ?? [], [hits]);
  const extraIds = useMemo(() => hits?.extra ?? [], [hits]);
  // With a method picked, matches are drawn on their simplified routes
  const onFiltered = view.trajectoryDataset !== "original";

  useEffect(() => {
    const map = mapRef.current;
    // Layers are made when the map loads: reload after adding one
    if (
      !loaded ||
      !map?.getLayer("query-range-active") ||
      !map.getLayer(RANGE_LOST)
    )
      return;
    map.setFilter(
      "query-range-active",
      activeQuery === null ? NONE : ["==", ["get", "query"], activeQuery],
    );
    // With a query picked, only its box and trajectories show
    if (map.getLayer(RANGE_POINTS))
      map.setFilter(RANGE_POINTS, activeQuery === null ? null : NONE);
    map.setLayoutProperty(
      RANGE_LOST,
      "visibility",
      lostIds.length > 0 ? "visible" : "none",
    );
    map.setFilter(
      RANGE_LOST,
      lostIds.length > 0 ? ["in", ["get", "id"], ["literal", lostIds]] : NONE,
    );
    map.setPaintProperty(
      RANGE_LOST,
      "line-opacity",
      hoveredHit === null
        ? 0.8
        : ([
            "case",
            ["==", ["get", "id"], hoveredHit],
            1,
            0.15,
          ] as ExpressionSpecification),
    );
    for (const [layer, idProperty, shown] of [
      [RANGE_HITS, "id", !onFiltered],
      [RANGE_HITS_FILTERED, "trajectory_id", onFiltered],
    ] as const) {
      map.setLayoutProperty(
        layer,
        "visibility",
        hitIds !== null && shown ? "visible" : "none",
      );
      map.setFilter(
        layer,
        hitIds === null
          ? NONE
          : ["in", ["get", idProperty], ["literal", hitIds]],
      );
      map.setPaintProperty(
        layer,
        "line-color",
        extraIds.length === 0
          ? RANGE_HIT_COLOR
          : ([
              "case",
              ["in", ["get", idProperty], ["literal", extraIds]],
              RANGE_EXTRA_COLOR,
              RANGE_HIT_COLOR,
            ] as ExpressionSpecification),
      );
      map.setPaintProperty(
        layer,
        "line-opacity",
        hoveredHit === null
          ? 0.95
          : ([
              "case",
              ["==", ["get", idProperty], hoveredHit],
              1,
              0.15,
            ] as ExpressionSpecification),
      );
    }
  }, [
    mapRef,
    loaded,
    activeQuery,
    hitIds,
    extraIds,
    hoveredHit,
    onFiltered,
    lostIds,
  ]);
  useEffect(() => {
    const map = mapRef.current;
    return () => {
      setActiveQuery(null);
      if (map?.getLayer("query-range-active"))
        map.setFilter("query-range-active", NONE);
      for (const layer of [RANGE_HITS, RANGE_HITS_FILTERED, RANGE_LOST])
        if (map?.getLayer(layer))
          map.setLayoutProperty(layer, "visibility", "none");
    };
  }, [mapRef, setActiveQuery]);

  const allFeatures = useMemo(
    () => rangeData?.data.features ?? [],
    [rangeData],
  );
  const featuresFor = useCallback(
    (week: number | null) =>
      allFeatures.filter(
        ({ properties }) => week === null || properties?.week === week,
      ),
    [allFeatures],
  );
  const features = useMemo(
    () => featuresFor(view.queryRangeWeek),
    [featuresFor, view.queryRangeWeek],
  );

  const fitTo = (target: GeoJSON.Feature[], maxZoom: number) => {
    const bounds = boundsOf(target);
    if (bounds)
      mapRef.current?.fitBounds(bounds as LngLatBoundsLike, {
        padding: 60,
        maxZoom,
        duration: 600,
      });
  };

  const showQuery = (query: number) => {
    if (query === activeQuery) {
      setActiveQuery(null);
      return;
    }
    setActiveQuery(query);
    fitTo(
      features.filter(({ properties }) => properties?.query === query),
      15,
    );
  };

  const setWeek = (week: number | null) => {
    change({ queryRangeWeek: week });
    // Keep the picked query if the new week still shows it
    const activeWeek = allFeatures.find(
      ({ properties }) => properties?.query === activeQuery,
    )?.properties?.week;
    if (week !== null && activeWeek !== week) setActiveQuery(null);
    if (week !== null) fitTo(featuresFor(week), 14);
  };

  const label = datasetLabel(view.trajectoryDataset);
  const isOriginal = view.trajectoryDataset === "original";
  const queryStats = useMemo(
    () =>
      features.map(({ properties }) => ({
        query: properties?.query as number,
        original: properties?.original as number,
        selected: properties?.selected as number,
        retained: properties?.kept as number,
      })),
    [features],
  );
  const { totalOriginal, totalSelected, maxOriginal } = useMemo(() => {
    let totalOriginal = 0;
    let totalSelected = 0;
    let maxOriginal = 1;
    for (const row of queryStats) {
      totalOriginal += row.original;
      totalSelected += row.selected;
      maxOriginal = Math.max(maxOriginal, row.original);
    }
    return { totalOriginal, totalSelected, maxOriginal };
  }, [queryStats]);
  const averageOriginal =
    queryStats.length === 0 ? 0 : totalOriginal / queryStats.length;
  // Drawing every row is slow with 20,000 queries, so the list shows the
  // first ones in the chosen order, plus the picked query
  const [order, setOrder] = useState<"id" | "worst">("id");
  const sortWorst = order === "worst" && !isOriginal;
  const listed = useMemo(() => {
    const sorted = sortWorst
      ? [...queryStats].sort(
          (a, b) => a.retained - b.retained || a.query - b.query,
        )
      : queryStats;
    const shown = sorted.slice(0, LIST_LIMIT);
    const picked = queryStats.find(({ query }) => query === activeQuery);
    return picked && !shown.includes(picked) ? [picked, ...shown] : shown;
  }, [queryStats, sortWorst, activeQuery]);
  const keptOverall = totalOriginal === 0 ? 1 : totalSelected / totalOriginal;

  return (
    <Section
      title="Range queries"
      description={
        isOriginal
          ? "Trajectories found in each query region. Pick a method under Data to see how many a simplification keeps."
          : `How many trajectories each query region still finds with ${label}, compared to Original.`
      }
    >
      {overview && overview.scores.length > 0 && (
        <ScoreTable
          caption={`Share of Original's matches still found, from 0 to 1, on average across all ${overview.queryCount.toLocaleString()} queries`}
          scores={overview.scores}
          format={(value) => value.toFixed(2)}
          current={view.trajectoryDataset}
          pick={(dataset) => change({ trajectoryDataset: dataset })}
        />
      )}
      {failed ? (
        <p className="text-xs text-destructive">
          Could not load range queries for {label}. Check that the backend
          output exists, then reload.
        </p>
      ) : (
        !rangeData && (
          <p className="text-xs text-muted-foreground">Loading queries…</p>
        )
      )}
      {weeks && weeks.length > 0 && (
        <div className="flex flex-col gap-3">
          <WeekSlider
            weeks={weeks}
            week={view.queryRangeWeek}
            onChange={setWeek}
          />
          {view.queryRangeWeek !== null && (
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox
                checked={view.trajectoryWeekOnly}
                onCheckedChange={(checked) =>
                  change({ trajectoryWeekOnly: checked === true })
                }
              />
              Only draw trajectories these queries found
            </label>
          )}
        </div>
      )}
      {rangeData && !failed && (
        <div className="flex flex-col gap-3 border-t pt-4">
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Queries" value={formatNumber(queryStats.length)} />
            {isOriginal ? (
              <>
                <Metric label="Matches" value={formatNumber(totalOriginal)} />
                <Metric
                  label="Per query"
                  value={formatNumber(averageOriginal, 1)}
                  note="on average"
                />
              </>
            ) : (
              <>
                <Metric
                  label="Matches · Original"
                  value={formatNumber(totalOriginal)}
                  note={`avg ${formatNumber(averageOriginal, 1)}`}
                />
                <Metric
                  label={`Matches · ${label}`}
                  value={formatNumber(totalSelected)}
                  note={`${formatNumber(keptOverall * 100, 1)}% kept`}
                />
              </>
            )}
          </div>
          {queryStats.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  {queryStats.length > LIST_LIMIT
                    ? `Showing ${sortWorst ? "the " : "the first "}${LIST_LIMIT} of ${formatNumber(queryStats.length)}${sortWorst ? " that keep the least" : ""} · click one to find it, or pick a dot on the map`
                    : "Click a query to find it on the map."}
                </span>
                {!isOriginal && (
                  <Segmented
                    label="Order queries"
                    value={order}
                    onChange={setOrder}
                    options={[
                      { value: "id", label: "By ID" },
                      { value: "worst", label: "Worst first" },
                    ]}
                  />
                )}
              </div>
              <div className="max-h-64 overflow-y-auto rounded-md border">
                <div
                  className={cn(
                    COLUMNS,
                    "sticky top-0 z-10 border-b bg-card px-2 py-1.5 text-xs text-muted-foreground",
                  )}
                >
                  <span>Query</span>
                  <span>{isOriginal ? "Matches" : "Matches kept"}</span>
                  <span className="text-right">
                    {isOriginal ? "Count" : "Kept"}
                  </span>
                </div>
                <ul>
                  {listed.map((row) => {
                    const share = isOriginal
                      ? row.original / maxOriginal
                      : row.retained;
                    const active = row.query === activeQuery;
                    return (
                      <li key={row.query}>
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() => showQuery(row.query)}
                          title={
                            isOriginal
                              ? `${formatNumber(row.original)} trajectories`
                              : `${formatNumber(row.selected)} of ${formatNumber(row.original)} original matches`
                          }
                          className={cn(
                            COLUMNS,
                            "w-full px-2 py-1 text-left text-xs tabular-nums outline-none focus-visible:bg-muted",
                            active
                              ? "bg-muted font-medium"
                              : "hover:bg-muted/60",
                          )}
                        >
                          <span>#{row.query}</span>
                          <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <span
                              className="block h-full rounded-full bg-primary"
                              style={{
                                width: `${Math.min(100, share * 100)}%`,
                              }}
                            />
                          </span>
                          <span className="text-right">
                            {isOriginal
                              ? formatNumber(row.original)
                              : `${formatNumber(row.retained * 100, 1)}%`}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}
          {activeQuery !== null && hits !== null && (
            <div className="flex flex-col gap-1.5 border-t pt-3">
              <span className="text-xs">
                <span className="font-medium">Query #{activeQuery}</span>{" "}
                <span className="text-muted-foreground">
                  {isOriginal
                    ? `· ${formatNumber(hits.found.length)} trajectories pass through it`
                    : `· ${label} keeps ${formatNumber(hits.kept.length)} of Original's ${formatNumber(hits.kept.length + hits.lost.length)}`}
                  {hits.lost.length > 0 &&
                    ` · ${formatNumber(hits.lost.length)} lost`}
                  {hits.extra.length > 0 &&
                    ` · ${formatNumber(hits.extra.length)} new`}
                  {" · hover one to find it, Esc to close"}
                </span>
              </span>
              {hits.kept.length + hits.lost.length + hits.extra.length > 0 ? (
                <div className="flex max-h-40 flex-wrap content-start gap-1 overflow-y-auto">
                  {[
                    ...hits.kept.map((id) => ({ id, kind: "kept" as const })),
                    ...hits.lost.map((id) => ({ id, kind: "lost" as const })),
                    ...hits.extra.map((id) => ({ id, kind: "extra" as const })),
                  ].map(({ id, kind }) => (
                    <span
                      key={id}
                      onMouseEnter={() => setHoveredHit(id)}
                      onMouseLeave={() => setHoveredHit(null)}
                      title={
                        kind === "lost"
                          ? `Found on Original, not with ${label}`
                          : kind === "extra"
                            ? `Found with ${label}, not on Original`
                            : undefined
                      }
                      className={cn(
                        "flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-xs tabular-nums",
                        kind === "lost" &&
                          "border-dashed text-muted-foreground",
                        hoveredHit === id && "bg-muted",
                      )}
                    >
                      <span
                        aria-hidden
                        className="h-0.5 w-3"
                        style={{
                          background:
                            kind === "lost"
                              ? `repeating-linear-gradient(to right, ${RANGE_LOST_LINE_COLOR} 0 2px, transparent 2px 4px)`
                              : kind === "extra"
                                ? RANGE_EXTRA_COLOR
                                : RANGE_HIT_COLOR,
                        }}
                      />
                      #{id}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">
                  No trajectories found.
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
