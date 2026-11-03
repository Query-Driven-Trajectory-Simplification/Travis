"use client";

import {
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  knnOpacity,
  NONE,
  onlyId,
} from "@/components/map/constants";
import { useMapContext } from "@/components/map/map-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/section";
import { useSelect, useView } from "@/components/view/view-context";
import type { Knn } from "@/lib/knn";
import { TRAJECTORY_DATASET_LABELS } from "@/lib/dataset";
import { formatDay } from "@/lib/queries";
import { formatNumber } from "@/lib/utils";
import { useMemo, useState } from "react";

export function KnnCard({ knn }: { knn: Knn | null }) {
  const { view, change } = useView();
  const [queryFilter, setQueryFilter] = useState("");
  const select = useSelect();
  const { mapRef } = useMapContext();
  const { knnQuery } = view;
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
    <Section
      title="Nearest neighbours"
      description={`Pick a query trajectory to see its nearest neighbours, ranked on ${TRAJECTORY_DATASET_LABELS[view.trajectoryDataset]}.`}
    >
      {!knn || knn.queries.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No kNN results for this dataset.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Input
              id="knn-query-filter"
              type="search"
              value={queryFilter}
              onChange={(event) => setQueryFilter(event.target.value)}
              placeholder={`Find query ID (${knn.queries.length.toLocaleString()})`}
              aria-label="Find query trajectory by ID"
              className="h-8 min-w-0 flex-1 text-xs"
            />
            <Button
              type="button"
              onClick={() => change({ knnQuery: "all" })}
              variant={activeKnn === "all" ? "default" : "outline"}
              size="sm"
              className="text-xs"
            >
              Show all queries
            </Button>
          </div>
          <div className="flex max-h-28 flex-wrap content-start gap-1 overflow-y-auto">
            {queryIds.length > 0 ? (
              queryIds.map(({ id }) => (
                <Button
                  key={id}
                  type="button"
                  onClick={() => change({ knnQuery: id })}
                  variant={activeKnn === id ? "default" : "outline"}
                  size="xs"
                  aria-pressed={activeKnn === id}
                  className="tabular-nums"
                >
                  #{id}
                </Button>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                No query matches that ID.
              </span>
            )}
          </div>
          {!queryFilter.trim() && knn.queries.length > 50 && (
            <span className="text-xs text-muted-foreground">
              Showing the first 50. Search to find others.
            </span>
          )}
        </div>
      )}
      {knn?.active && (
        <div className="flex flex-col gap-1 border-t pt-4">
          <span className="text-xs text-muted-foreground">
            Query #{knn.active.trajectories[0]?.id} and its neighbours · click
            one to select it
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
                  className="h-auto w-full justify-start gap-2 px-1.5 py-1.5 text-left text-xs tabular-nums"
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
                    {rank === 0 ? "Query" : `#${rank} nearest`}
                  </span>
                  <span className="font-medium">#{id}</span>
                  <span className="ml-auto text-muted-foreground">
                    {formatNumber(points)} pts · {formatDay(startTime)}
                  </span>
                </Button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Section>
  );
}
