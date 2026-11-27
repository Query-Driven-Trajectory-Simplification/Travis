"use client";

import {
  KNN_LOST_COLOR,
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  knnOpacity,
} from "@/components/map/constants";
import { useMapContext } from "@/components/map/map-context";
import { Check } from "lucide-react";
import { AnalysisSection } from "@/components/analysis/analysis-section";
import { Button } from "@/components/ui/button";
import { Metric } from "@/components/section";
import { useSelect, useView } from "@/components/view/view-context";
import type { Knn, KnnOverview, KnnTrajectory } from "@/lib/knn";
import { cn } from "@/lib/utils";
import { datasetLabel } from "@/lib/dataset";
import { ScoreTable } from "@/components/analysis/score-table";
import { QueryList, type QueryRow } from "@/components/analysis/query-list";
import { formatDay } from "@/lib/queries";
import { formatNumber, formatPercent, formatScore } from "@/lib/utils";
import { useMemo } from "react";

export function KnnCard({
  knn,
  overview,
}: {
  knn: Knn | null;
  overview: KnnOverview | null;
}) {
  const { view, change } = useView();
  const queryMatches = overview?.matches ?? null;
  const select = useSelect();
  const { hoveredKnn, setHoveredKnn: hoverKnn } = useMapContext();
  const { knnQuery } = view;
  const activeKnn =
    knnQuery !== "all" && knn?.queries.some(({ id }) => id === knnQuery)
      ? knnQuery
      : null;
  const k = overview?.k ?? 0;
  // Neighbours that are the same as on Original, over every query
  const totalSame = useMemo(
    () =>
      queryMatches === null
        ? null
        : Object.values(queryMatches).reduce((sum, n) => sum + n, 0),
    [queryMatches],
  );
  const rows = useMemo<QueryRow[]>(
    () =>
      (knn?.queries ?? []).map(({ id }) => {
        const matches = queryMatches?.[id];
        return matches === undefined
          ? { id, score: null, bar: null, value: "" }
          : {
              id,
              score: matches,
              bar: k === 0 ? 0 : matches / k,
              value: formatScore(k === 0 ? 0 : matches / k, 2),
              title: `${matches} of its ${k} neighbours are the same as on Original`,
            };
      }),
    [knn?.queries, queryMatches, k],
  );

  return (
    <AnalysisSection
      title="Nearest neighbours"
      exploreLabel="Queries"
      focus={activeKnn}
      compare={
        overview &&
        overview.scores.length > 0 && (
          <ScoreTable
            metric="Recall@k"
            description={`The share of Original's ${overview.k} nearest neighbours that the simplified data also finds, averaged over the queries.`}
            scores={overview.scores.map((score) => ({
              ...score,
              value: overview.k === 0 ? 0 : score.mean / overview.k,
              title: `${formatPercent(score.perfect, 0)} of queries keep all ${overview.k} neighbours · ${formatNumber(score.mean, 1)} of ${overview.k} on average`,
            }))}
            format={(value) => formatScore(value)}
            current={view.trajectoryDataset}
            pick={(dataset) => change({ trajectoryDataset: dataset })}
          />
        )
      }
      explore={
        <>
          {!knn || knn.queries.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No kNN results for this dataset.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-3">
                <Metric
                  label="Queries"
                  value={formatNumber(knn.queries.length)}
                />
                <Metric
                  label="Neighbours · Original"
                  value={formatNumber(knn.queries.length * k)}
                  note={`${k} per query`}
                />
                {totalSame !== null ? (
                  <Metric
                    label={`Recall@k · ${datasetLabel(view.trajectoryDataset)}`}
                    value={formatScore(totalSame / (knn.queries.length * k))}
                    note={`${formatNumber(totalSame)} neighbours · avg ${formatNumber(totalSame / knn.queries.length, 1)} per query`}
                  />
                ) : (
                  <Metric
                    label="Per query"
                    value={formatNumber(k)}
                    note="neighbours"
                  />
                )}
              </div>
              <QueryList
                rows={rows}
                active={activeKnn}
                onPick={(id) => change({ knnQuery: id })}
                barLabel={
                  queryMatches === null
                    ? "Pick a method to see what each query keeps"
                    : "Neighbours kept"
                }
                valueLabel={queryMatches === null ? "" : "Recall@k"}
                actions={
                  <Button
                    type="button"
                    onClick={() => change({ knnQuery: "all" })}
                    variant="outline"
                    disabled={activeKnn === null}
                    size="sm"
                    className="text-xs"
                  >
                    Show all queries
                  </Button>
                }
              />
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
                Query #{knn.active.trajectories[0]?.id} and its neighbours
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
                    Lost · on Original only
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
        </>
      }
    />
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
          <Check
            className="size-3.5 text-emerald-400"
            aria-label="Also a neighbour on Original"
          />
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
