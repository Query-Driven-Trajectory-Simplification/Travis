"use client";

import type { ExpressionSpecification, LngLatBoundsLike } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QueryList, type QueryRow } from "@/components/analysis/query-list";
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
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { AnalysisSection } from "@/components/analysis/analysis-section";
import { Metric, Notice } from "@/components/section";
import { useView } from "@/components/view/view-context";
import { datasetLabel } from "@/lib/dataset";
import { fetchRange, type QueryWeek, type RangeData } from "@/lib/queries";
import type { RangeOverview } from "@/lib/range";
import { ScoreTable } from "@/components/analysis/score-table";
import { cn, formatNumber, formatScore } from "@/lib/utils";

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

export function RangeCard({ overview }: { overview: RangeOverview | null }) {
  const { view, change, staleDatasets } = useView();
  const [pointedHit, setHoveredHit] = useState<number | null>(null);
  const {
    mapRef,
    loaded,
    track,
    activeRangeQuery: activeQuery,
    setActiveRangeQuery: setActiveQuery,
  } = useMapContext();
  // A clicked chip stays highlighted until it is clicked again, or another
  // query is picked
  const [pinned, setPinned] = useState<{ query: number; id: number } | null>(
    null,
  );
  const pinnedHit = pinned?.query === activeQuery ? pinned.id : null;
  const setPinnedHit = (update: (id: number | null) => number | null) => {
    const id = update(pinnedHit);
    setPinned(
      id === null || activeQuery === null ? null : { query: activeQuery, id },
    );
  };
  const hoveredHit = pointedHit ?? pinnedHit;
  const [weeks, setWeeks] = useState<QueryWeek[] | null>(null);
  const [rangeData, setRangeData] = useState<RangeData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    track("range queries", fetchRange(view.trajectoryDataset))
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
  }, [view.trajectoryDataset, track]);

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
      if (map?.getLayer("query-range-active"))
        map.setFilter("query-range-active", NONE);
      for (const layer of [RANGE_HITS, RANGE_HITS_FILTERED, RANGE_LOST])
        if (map?.getLayer(layer))
          map.setLayoutProperty(layer, "visibility", "none");
    };
  }, [mapRef]);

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

  const fittedRef = useRef(false);
  useEffect(() => {
    if (fittedRef.current || !loaded || activeQuery === null) return;
    const target = allFeatures.filter(
      ({ properties }) => properties?.query === activeQuery,
    );
    if (target.length === 0) return;
    fittedRef.current = true;
    const bounds = boundsOf(target);
    if (bounds)
      mapRef.current?.fitBounds(bounds as LngLatBoundsLike, {
        padding: 60,
        maxZoom: 15,
        duration: 0,
      });
  }, [loaded, activeQuery, allFeatures, mapRef]);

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
        id: properties?.query as number,
        query: properties?.query as number,
        original: properties?.original as number,
        selected: properties?.selected as number,
        hits: properties?.hits as number,
        f1: properties?.f1 as number,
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
  const rows = useMemo<QueryRow[]>(
    () =>
      queryStats.map((row) =>
        isOriginal
          ? {
              id: row.query,
              score: null,
              bar: row.original / maxOriginal,
              value: formatNumber(row.original),
              title: `${formatNumber(row.original)} trajectories`,
            }
          : {
              id: row.query,
              score: row.f1,
              bar: row.f1,
              value: formatScore(row.f1, 2),
              title: `Finds ${formatNumber(row.hits)} of Original's ${formatNumber(row.original)} matches${row.selected > row.hits ? ` and ${formatNumber(row.selected - row.hits)} new` : ""}`,
            },
      ),
    [queryStats, isOriginal, maxOriginal],
  );
  const { totalKept, f1 } = useMemo(() => {
    let totalKept = 0;
    let sum = 0;
    let scored = 0;
    for (const row of queryStats) {
      totalKept += row.hits;
      if (row.original + row.selected === 0) continue;
      sum += row.f1;
      scored++;
    }
    return { totalKept, f1: scored === 0 ? 1 : sum / scored };
  }, [queryStats]);

  return (
    <AnalysisSection
      title="Range queries"
      exploreLabel="Queries"
      focus={activeQuery}
      notice={
        failed ? (
          staleDatasets.includes(view.trajectoryDataset) ? (
            <Notice tone="stale">
              {label} was answered on other queries than Original, so its range
              results don&apos;t line up. Run the backend again to compare it.
            </Notice>
          ) : (
            <Notice tone="error">
              Could not load range_{view.trajectoryDataset}.parquet. Check
              BACKEND_DATA_DIR in .env.local, then reload.
            </Notice>
          )
        ) : (
          !rangeData && <Notice tone="loading">Loading queries…</Notice>
        )
      }
      compare={
        overview &&
        overview.scores.length > 0 && (
          <ScoreTable
            metric="range"
            scores={overview.scores}
            current={view.trajectoryDataset}
            pick={(dataset) => change({ trajectoryDataset: dataset })}
          />
        )
      }
      explore={
        <>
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
                <Metric
                  label="Queries"
                  value={formatNumber(queryStats.length)}
                />
                <Metric
                  label="Matches · Original"
                  value={formatNumber(totalOriginal)}
                  note={
                    isOriginal
                      ? undefined
                      : `avg ${formatNumber(averageOriginal, 1)} per query`
                  }
                />
                {isOriginal ? (
                  <Metric
                    label="Per query"
                    value={formatNumber(averageOriginal, 1)}
                    note="matches on average"
                  />
                ) : (
                  <Metric
                    label={`Raw F1 · ${label}${view.queryRangeWeek !== null ? " · this week" : ""}`}
                    value={formatScore(f1)}
                    note={`${formatNumber(totalKept)} matches kept${totalSelected > totalKept ? ` · ${formatNumber(totalSelected - totalKept)} new` : ""}`}
                  />
                )}
              </div>
              {queryStats.length > 0 && (
                <QueryList
                  // A new week starts the list from the top
                  key={view.queryRangeWeek ?? "all"}
                  rows={rows}
                  active={activeQuery}
                  onPick={showQuery}
                  barLabel={isOriginal ? "Matches" : "Matches found"}
                  valueLabel={isOriginal ? "Count" : "F1"}
                  actions={
                    <Button
                      type="button"
                      onClick={() => setActiveQuery(null)}
                      variant="outline"
                      disabled={activeQuery === null}
                      size="sm"
                      className="text-xs"
                    >
                      Show all queries
                    </Button>
                  }
                />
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
                    </span>
                  </span>
                  {hits.kept.length + hits.lost.length + hits.extra.length >
                  0 ? (
                    <div className="flex max-h-40 flex-wrap content-start gap-1 overflow-y-auto">
                      {[
                        ...hits.kept.map((id) => ({
                          id,
                          kind: "kept" as const,
                        })),
                        ...hits.lost.map((id) => ({
                          id,
                          kind: "lost" as const,
                        })),
                        ...hits.extra.map((id) => ({
                          id,
                          kind: "extra" as const,
                        })),
                      ].map(({ id, kind }) => (
                        <button
                          type="button"
                          key={id}
                          aria-pressed={pinnedHit === id}
                          onClick={() =>
                            setPinnedHit((pinned) =>
                              pinned === id ? null : id,
                            )
                          }
                          onMouseEnter={() => setHoveredHit(id)}
                          onMouseLeave={() => setHoveredHit(null)}
                          onFocus={() => setHoveredHit(id)}
                          onBlur={() => setHoveredHit(null)}
                          title={
                            kind === "lost"
                              ? `Found on Original, not with ${label}`
                              : kind === "extra"
                                ? `Found with ${label}, not on Original`
                                : undefined
                          }
                          className={cn(
                            "flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-xs tabular-nums outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring",
                            kind === "lost" &&
                              "border-dashed text-muted-foreground",
                            hoveredHit === id && "bg-muted",
                            pinnedHit === id && "border-foreground",
                          )}
                        >
                          <span
                            aria-hidden
                            className="h-0.5 w-3"
                            style={{
                              background:
                                kind === "lost"
                                  ? `linear-gradient(to right, ${RANGE_LOST_LINE_COLOR} 2px, transparent 2px) 0 0 / 4px 100% repeat-x`
                                  : kind === "extra"
                                    ? RANGE_EXTRA_COLOR
                                    : RANGE_HIT_COLOR,
                            }}
                          />
                          {kind === "lost" && (
                            <span className="sr-only">lost:</span>
                          )}
                          {kind === "extra" && (
                            <span className="sr-only">new:</span>
                          )}
                          #{id}
                        </button>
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
        </>
      }
    />
  );
}
