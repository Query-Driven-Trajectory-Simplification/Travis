"use client";

import type { LngLatBoundsLike } from "maplibre-gl";
import { useEffect, useState } from "react";
import { NONE } from "@/components/map/constants";
import { WeekSlider } from "@/components/analysis/week-slider";
import { useMapContext } from "@/components/map/map-context";
import { Checkbox } from "@/components/ui/checkbox";
import { Metric, Section } from "@/components/section";
import { useView } from "@/components/view/view-context";
import { TRAJECTORY_DATASET_LABELS } from "@/lib/dataset";
import { fetchRange, type QueryWeek, type RangeData } from "@/lib/queries";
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

const COLUMNS =
  "grid grid-cols-[minmax(4rem,1fr)_minmax(5rem,2fr)_minmax(3.5rem,auto)] items-center gap-2";

export function RangeCard() {
  const { view, change } = useView();
  const { mapRef } = useMapContext();
  const [weeks, setWeeks] = useState<QueryWeek[] | null>(null);
  const [rangeData, setRangeData] = useState<RangeData | null>(null);
  const [failed, setFailed] = useState(false);
  const [activeQuery, setActiveQuery] = useState<number | null>(null);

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

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getLayer("query-range-active")) return;
    map.setFilter(
      "query-range-active",
      activeQuery === null ? NONE : ["==", ["get", "query"], activeQuery],
    );
  }, [mapRef, activeQuery]);
  useEffect(() => {
    const map = mapRef.current;
    return () => {
      if (map?.getLayer("query-range-active"))
        map.setFilter("query-range-active", NONE);
    };
  }, [mapRef]);

  const allFeatures = rangeData?.data.features ?? [];
  const featuresFor = (week: number | null) =>
    allFeatures.filter(
      ({ properties }) => week === null || properties?.week === week,
    );
  const features = featuresFor(view.queryRangeWeek);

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
    setActiveQuery(null);
    if (week !== null) fitTo(featuresFor(week), 14);
  };

  const queryStats = features.map(({ properties }) => {
    const original = (properties?.originalIds as number[]).length;
    const selected = (properties?.ids as number[]).length;
    return {
      query: properties?.query as number,
      original,
      selected,
      retained: original === 0 ? 1 : selected / original,
    };
  });
  const totalOriginal = queryStats.reduce((sum, row) => sum + row.original, 0);
  const totalSelected = queryStats.reduce((sum, row) => sum + row.selected, 0);
  const averageOriginal =
    queryStats.length === 0 ? 0 : totalOriginal / queryStats.length;
  const maxOriginal = Math.max(1, ...queryStats.map((row) => row.original));

  const label = TRAJECTORY_DATASET_LABELS[view.trajectoryDataset];
  const isOriginal = view.trajectoryDataset === "original";
  const keptOverall = totalOriginal === 0 ? 1 : totalSelected / totalOriginal;

  return (
    <Section
      title="Range queries"
      description={
        isOriginal
          ? "Trajectories found in each query region. Pick RDP or SED under Data to see how many a simplification keeps."
          : `How many trajectories each query region still finds with ${label}, compared to Original.`
      }
    >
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
              <span className="text-xs text-muted-foreground">
                Click a query to find it on the map.
              </span>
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
                  {queryStats.map((row) => {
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
        </div>
      )}
    </Section>
  );
}
