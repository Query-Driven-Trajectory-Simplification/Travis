"use client";

import {
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  knnOpacity,
  NONE,
  onlyId,
} from "@/components/map/constants";
import { useMapContext } from "@/components/map/map-context";
import { useSelection } from "@/components/map/use-selection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useView } from "@/components/view-context";
import type { Knn } from "@/lib/knn";
import type { KnnDataset } from "@/lib/dataset";
import { formatDay } from "@/lib/queries";
import { formatNumber } from "@/lib/utils";
import { useMemo, useState } from "react";

export function KnnCard({ knn }: { knn: Knn | null }) {
  const { view, change } = useView();
  const [queryFilter, setQueryFilter] = useState("");
  const select = useSelection();
  const { mapRef } = useMapContext();
  const { knnQuery } = view;
  const datasetOptions: { value: KnnDataset; label: string }[] = [
    { value: "original", label: "Original" },
    { value: "RDP_0.25pct", label: "RDP · 0.25%" },
    { value: "RDP_0.5pct", label: "RDP · 0.5%" },
    { value: "RDP_1pct", label: "RDP · 1%" },
    { value: "RDP_2pct", label: "RDP · 2%" },
    { value: "SED_0.25pct", label: "SED · 0.25%" },
    { value: "SED_0.5pct", label: "SED · 0.5%" },
    { value: "SED_1pct", label: "SED · 1%" },
    { value: "SED_2pct", label: "SED · 2%" },
  ];
  const activeKnn =
    knnQuery === "all" ? "all" : (knnQuery ?? knn?.queries[0]?.id ?? null);
  const hoverKnn = (id: number | null) => {
    const map = mapRef.current;
    if (map?.getLayer("knn-hover")) {
      map.setFilter("knn-hover", id === null ? NONE : onlyId(id));
    }
  };
  const queryIds = useMemo(() => {
    const filter = queryFilter.trim();
    const matches = filter
      ? (knn?.queries ?? []).filter(({ id }) =>
          String(id).includes(filter.replace(/^#/, "")),
        )
      : (knn?.queries ?? []).slice(0, 50);
    if (
      typeof activeKnn === "number" &&
      !matches.some(({ id }) => id === activeKnn)
    ) {
      const activeQuery = knn?.queries.find(({ id }) => id === activeKnn);
      if (activeQuery) return [activeQuery, ...matches];
    }
    return matches;
  }, [activeKnn, knn?.queries, queryFilter]);

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">kNN analysis</span>
        {knn && (
          <span className="text-xs text-muted-foreground">
            {knn.queries.length.toLocaleString()} available
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="knn-dataset" className="text-muted-foreground">
          Ranking data
        </label>
        <Select
          value={view.knnDataset}
          onValueChange={(value) => {
            if (!value) return;
            change({
              knnDataset: value as KnnDataset,
              knnQuery: null,
            });
          }}
        >
          <SelectTrigger
            id="knn-dataset"
            size="sm"
            className="min-w-0 flex-1 text-xs"
            aria-label="Ranking data"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start">
            {datasetOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground">
        Neighbour ranking uses{" "}
        {datasetOptions.find(({ value }) => value === view.knnDataset)?.label}.
        Map lines remain the original trajectories.
      </p>
      {knn && knn.queries.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor="knn-query-filter" className="text-muted-foreground">
              Query
            </label>
            <Input
              id="knn-query-filter"
              type="search"
              value={queryFilter}
              onChange={(event) => setQueryFilter(event.target.value)}
              placeholder="Search ID"
              className="h-8 min-w-0 flex-1 text-xs"
            />
            <Button
              type="button"
              onClick={() => change({ knnQuery: "all" })}
              variant={activeKnn === "all" ? "default" : "outline"}
              size="sm"
              className={`text-xs ${
                activeKnn === "all" ? "" : "text-muted-foreground"
              }`}
            >
              All query points
            </Button>
          </div>
          <div className="flex max-h-32 flex-wrap content-start gap-1 overflow-y-auto rounded-md border p-1.5">
            {queryIds.length > 0 ? (
              queryIds.map(({ id }) => (
                <Button
                  key={id}
                  type="button"
                  onClick={() => change({ knnQuery: id })}
                  variant={activeKnn === id ? "default" : "outline"}
                  size="xs"
                  className={`tabular-nums ${
                    activeKnn === id ? "font-semibold" : "text-muted-foreground"
                  }`}
                >
                  #{id}
                </Button>
              ))
            ) : (
              <span className="px-1 text-xs text-muted-foreground">
                No matching queries
              </span>
            )}
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {activeKnn === "all"
                ? "Showing all query points"
                : `Selected query: #${activeKnn ?? "—"}`}
            </span>
            {!queryFilter.trim() && knn.queries.length > 50 && (
              <span>Search to find more</span>
            )}
          </div>
        </div>
      )}
      {knn?.active && (
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">
            Query and nearest neighbours
          </span>
          <ol className="flex flex-col text-xs">
            {knn.active.trajectories.map(({ id, rank, points, startTime }) => (
              <li key={id}>
                <Button
                  type="button"
                  onMouseEnter={() => hoverKnn(id)}
                  onMouseLeave={() => hoverKnn(null)}
                  onFocus={() => hoverKnn(id)}
                  onBlur={() => hoverKnn(null)}
                  onClick={() => select(id)}
                  variant="ghost"
                  className="h-auto w-full justify-start gap-2 px-1.5 py-1 text-left tabular-nums"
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
                </Button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
