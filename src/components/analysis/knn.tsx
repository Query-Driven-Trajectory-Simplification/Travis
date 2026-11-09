"use client";

import {
  KNN_LOST_COLOR,
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  knnOpacity,
} from "@/components/map/constants";
import { useMapContext } from "@/components/map/map-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/section";
import { useSelect, useView } from "@/components/view/view-context";
import type { Knn, KnnOverview, KnnTrajectory } from "@/lib/knn";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { datasetLabel } from "@/lib/dataset";
import { ScoreTable } from "@/components/analysis/score-table";
import { formatDay } from "@/lib/queries";
import { formatNumber } from "@/lib/utils";
import { useMemo, useState } from "react";

export function KnnCard({
  knn,
  overview,
}: {
  knn: Knn | null;
  overview: KnnOverview | null;
}) {
  const { view, change } = useView();
  const [queryFilter, setQueryFilter] = useState("");
  const [order, setOrder] = useState<"id" | "worst">("id");
  const queryMatches = overview?.matches ?? null;
  const sortWorst = order === "worst" && queryMatches !== null;
  const select = useSelect();
  const { hoveredKnn, setHoveredKnn } = useMapContext();
  const { knnQuery } = view;
  const activeKnn =
    knnQuery === "all"
      ? "all"
      : knn?.queries.some(({ id }) => id === knnQuery)
        ? knnQuery
        : (knn?.queries[0]?.id ?? null);
  const hoverKnn = setHoveredKnn;
  const queryIds = useMemo(() => {
    const filter = queryFilter.trim();
    const all = knn?.queries ?? [];
    const sorted = sortWorst
      ? [...all].sort(
          (a, b) =>
            (queryMatches[a.id] ?? 0) - (queryMatches[b.id] ?? 0) ||
            a.id - b.id,
        )
      : all;
    const matches = filter
      ? sorted.filter(({ id }) => String(id).includes(filter.replace(/^#/, "")))
      : sorted.slice(0, 50);
    if (
      typeof activeKnn === "number" &&
      !matches.some(({ id }) => id === activeKnn)
    ) {
      const activeQuery = knn?.queries.find(({ id }) => id === activeKnn);
      if (activeQuery) return [activeQuery, ...matches];
    }
    return matches;
  }, [activeKnn, knn?.queries, queryFilter, sortWorst, queryMatches]);

  return (
    <Section
      title="Nearest neighbours"
      description={`Pick a query trajectory to see its nearest neighbours, ranked on ${datasetLabel(view.trajectoryDataset)}.`}
    >
      {overview && overview.scores.length > 0 && (
        <ScoreTable
          caption={`Same neighbours as Original, on average out of ${overview.k}, across all ${overview.queryCount.toLocaleString()} queries`}
          scores={overview.scores.map((score) => ({
            ...score,
            value: score.mean,
            title: `${Math.round(score.perfect * 100)}% of queries keep all ${overview.k} neighbours`,
          }))}
          format={(value) => value.toFixed(1)}
          current={view.trajectoryDataset}
          pick={(dataset) => change({ trajectoryDataset: dataset })}
        />
      )}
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
            {queryMatches !== null && (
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
                  {queryMatches?.[id] !== undefined && (
                    <span
                      className={cn(
                        "font-normal",
                        activeKnn !== id && "text-muted-foreground",
                      )}
                    >
                      {queryMatches[id]}/{overview?.k}
                    </span>
                  )}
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
              {sortWorst
                ? "Showing the 50 queries that lose the most neighbours. Search to find others."
                : "Showing the first 50. Search to find others."}
              {queryMatches !== null &&
                ` The number is how many of its ${overview?.k} neighbours are the same as on Original.`}
            </span>
          )}
        </div>
      )}
      {knn?.active && (
        <div className="flex flex-col gap-1 border-t pt-4">
          {knn.active.matches !== null && (
            <p className="text-xs">
              <span className="font-medium">
                {knn.active.matches} of {knn.active.trajectories.length - 1}
              </span>{" "}
              <span className="text-muted-foreground">
                neighbours are the same as on Original
              </span>
            </p>
          )}
          <span className="text-xs text-muted-foreground">
            Query #{knn.active.trajectories[0]?.id} and its neighbours · click
            one to select it
          </span>
          <ol className="flex flex-col text-xs">
            {knn.active.trajectories.map((trajectory) => (
              <KnnRow
                key={trajectory.id}
                trajectory={trajectory}
                simplified={knn.active?.matches !== null}
                hovered={hoveredKnn === trajectory.id}
                hover={hoverKnn}
                select={select}
              />
            ))}
          </ol>
          {knn.active.lost.length > 0 && (
            <>
              <span className="mt-3 text-xs text-muted-foreground">
                Lost · neighbours on Original that{" "}
                {datasetLabel(view.trajectoryDataset)} no longer finds
              </span>
              <ol className="flex flex-col text-xs">
                {knn.active.lost.map((trajectory) => (
                  <KnnRow
                    key={trajectory.id}
                    trajectory={trajectory}
                    simplified
                    lost
                    hovered={hoveredKnn === trajectory.id}
                    hover={hoverKnn}
                    select={select}
                  />
                ))}
              </ol>
            </>
          )}
        </div>
      )}
    </Section>
  );
}

function KnnRow({
  trajectory: { id, rank, points, kept, startTime, match, originalRank },
  simplified,
  lost = false,
  hovered,
  hover,
  select,
}: {
  trajectory: KnnTrajectory;
  simplified: boolean;
  lost?: boolean;
  hovered: boolean;
  hover: (id: number | null) => void;
  select: (id: number) => void;
}) {
  const label =
    rank === 0 ? "Query" : lost ? `#${rank} on Original` : `#${rank} nearest`;
  return (
    <li>
      <Button
        type="button"
        onMouseEnter={() => hover(id)}
        onMouseLeave={() => hover(null)}
        onFocus={() => hover(id)}
        onBlur={() => hover(null)}
        onClick={() => select(id)}
        variant="ghost"
        className={cn(
          "h-auto w-full justify-start gap-2 px-1.5 py-1.5 text-left text-xs tabular-nums",
          hovered && "bg-muted",
        )}
      >
        <span
          className="h-1 w-4 shrink-0 rounded-full"
          style={
            lost
              ? {
                  background: `repeating-linear-gradient(to right, ${KNN_LOST_COLOR} 0 3px, transparent 3px 5px)`,
                }
              : {
                  backgroundColor:
                    rank === 0 ? KNN_QUERY_COLOR : KNN_NEIGHBOUR_COLOR,
                  opacity: knnOpacity(rank),
                }
          }
        />
        <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
        <span className="font-medium">#{id}</span>
        {rank === 0 && simplified && (
          <span className="text-muted-foreground">
            · original, not simplified
          </span>
        )}
        {match === true && (
          <span
            className="text-emerald-400"
            title="Also a neighbour on Original"
          >
            ✓
          </span>
        )}
        {originalRank !== null && (
          <span className="text-muted-foreground">was #{originalRank}</span>
        )}
        {match === false && !lost && (
          <span
            className="rounded bg-muted px-1 text-[10px] text-muted-foreground"
            title="Not a neighbour on Original"
          >
            new
          </span>
        )}
        <span className="ml-auto w-40 shrink-0 text-right text-muted-foreground">
          {kept !== null && kept !== points
            ? `${formatNumber(kept)} / ${formatNumber(points)}`
            : formatNumber(points)}{" "}
          pts · {formatDay(startTime)}
        </span>
      </Button>
    </li>
  );
}
