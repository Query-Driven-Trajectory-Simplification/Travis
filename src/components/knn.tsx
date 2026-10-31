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
import { useView } from "@/components/view-context";
import type { Knn } from "@/lib/knn";
import { formatDay } from "@/lib/queries";
import { formatNumber } from "@/lib/utils";

export function KnnCard({ knn }: { knn: Knn | null }) {
  const { view, change } = useView();
  const select = useSelection();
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

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <span>kNN queries</span>
      {knn && knn.queries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-muted-foreground">Query</span>
          {(["all", ...knn.queries.map(({ id }) => id)] as const).map((id) => (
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
          ))}
        </div>
      )}
      {knn?.active && (
        <ol className="flex flex-col text-xs">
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
    </div>
  );
}
