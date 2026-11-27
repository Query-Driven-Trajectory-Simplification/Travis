"use client";

import { useMemo } from "react";
import { AnalysisSection } from "@/components/analysis/analysis-section";
import { KIND_STYLE, MemberList } from "@/components/analysis/member-list";
import { QueryList, type QueryRow } from "@/components/analysis/query-list";
import { ScoreTable } from "@/components/analysis/score-table";
import { Metric } from "@/components/section";
import { Button } from "@/components/ui/button";
import { useView } from "@/components/view/view-context";
import type { Clustering, ClusteringOverview } from "@/lib/clustering";
import type { ComparedTrajectory } from "@/lib/comparison";
import { datasetLabel } from "@/lib/dataset";
import { formatNumber, formatScore } from "@/lib/utils";

function TakenBy({
  taken,
  onPick,
}: {
  taken: ComparedTrajectory[];
  onPick: (medoid: number) => void;
}) {
  const counts = new Map<number, number>();
  for (const { by } of taken)
    if (by !== undefined) counts.set(by, (counts.get(by) ?? 0) + 1);
  const groups = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <p className="flex items-center gap-2 text-muted-foreground">
        <span
          aria-hidden
          className="inline-block h-0.5 w-4 shrink-0 rounded-full"
          style={KIND_STYLE.taken}
        />
        <span>
          {formatNumber(taken.length)} more{" "}
          {taken.length === 1 ? "neighbour" : "neighbours"} of the medoid went
          to clusters picked earlier:
        </span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {groups.map(([medoid, count]) => (
          <Button
            key={medoid}
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => onPick(medoid)}
          >
            #{medoid} · {formatNumber(count)}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function ClusteringCard({
  clustering,
  overview,
}: {
  clustering: Clustering | null;
  overview: ClusteringOverview | null;
}) {
  const { view, change } = useView();
  const label = datasetLabel(view.trajectoryDataset);
  const scored = overview?.dataset != null;
  const rows = useMemo<QueryRow[]>(() => {
    const largest = Math.max(
      1,
      ...(clustering?.rows ?? []).map((row) => row.size),
    );
    return (clustering?.rows ?? []).map(({ id, size, score, isNew }) => {
      const title = `Cluster around #${id} · ${formatNumber(size)} trajectories`;
      if (score === null)
        return {
          id,
          score: null,
          bar: size / largest,
          value: formatNumber(size),
          title,
        };
      return {
        id,
        score,
        bar: score,
        value: isNew ? "new" : formatScore(score, 2),
        title: isNew
          ? `${title} · shares no trajectories with any of Original's clusters`
          : title,
      };
    });
  }, [clustering?.rows]);
  const moved =
    overview?.dataset && overview.dataset.gained + overview.dataset.dropped > 0
      ? overview.dataset
      : null;
  const taken =
    clustering?.active?.members.filter(({ kind }) => kind === "taken") ?? [];

  return (
    <AnalysisSection
      title="Route clustering"
      exploreLabel="Clusters"
      focus={view.cluster === "all" ? null : view.cluster}
      compare={
        overview &&
        overview.scores.length > 0 && (
          <ScoreTable
            metric="Clustering F1"
            description="How well the route clusters on the simplified data match Original's clusters: each cluster's best overlap F1 with a cluster on the other side, averaged both ways."
            scores={overview.scores}
            format={(value) => formatScore(value)}
            current={view.trajectoryDataset}
            pick={(dataset) => change({ trajectoryDataset: dataset })}
          />
        )
      }
      explore={
        <>
          {!clustering || !overview ? (
            <p className="text-xs text-muted-foreground">
              No clustering results. Check BACKEND_DATA_DIR in .env.local and
              that the backend wrote clustering_original.parquet.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-3">
                <Metric
                  label="Clusters · Original"
                  value={formatNumber(overview.original.clusters)}
                  note={`${formatNumber(overview.original.covered)} trajectories`}
                />
                {overview.dataset && (
                  <>
                    <Metric
                      label={`Clusters · ${label}`}
                      value={formatNumber(overview.dataset.clusters)}
                      note={`${formatNumber(overview.dataset.covered)} trajectories`}
                    />
                    <Metric
                      label={`Clustering F1 · ${label}`}
                      value={formatScore(overview.dataset.score)}
                    />
                  </>
                )}
              </div>
              {moved && (
                <p className="text-xs text-muted-foreground">
                  {formatNumber(moved.gained)} trajectories are in a cluster on{" "}
                  {label} but unclustered on Original, and{" "}
                  {formatNumber(moved.dropped)} the other way round.
                </p>
              )}
              <QueryList
                rows={rows}
                active={clustering.active?.medoid ?? null}
                onPick={(id) => change({ cluster: id })}
                noun="medoid"
                barLabel={scored ? "Best match F1" : "Trajectories"}
                valueLabel={scored ? "F1" : "Size"}
                actions={
                  <Button
                    type="button"
                    onClick={() => change({ cluster: "all" })}
                    variant="outline"
                    disabled={view.cluster === "all"}
                    size="sm"
                    className="text-xs"
                  >
                    Show all clusters
                  </Button>
                }
              />
            </div>
          )}
          {clustering?.active && (
            <div className="flex flex-col gap-2 border-t pt-4">
              <p className="text-xs">
                <span className="font-medium">
                  Cluster around #{clustering.active.medoid}
                </span>{" "}
                <span className="text-muted-foreground">
                  · {formatNumber(clustering.active.size)} trajectories
                  {clustering.active.isNew
                    ? " · new, shares no trajectories with Original's clusters"
                    : clustering.active.score !== null &&
                      ` · best match F1 ${formatScore(clustering.active.score)}`}
                  {scored &&
                    clustering.active.matchMedoid !== null &&
                    ` with Original's cluster around #${clustering.active.matchMedoid}`}
                </span>
              </p>
              {taken.length > 0 && (
                <TakenBy
                  taken={taken}
                  onPick={(id) => change({ cluster: id })}
                />
              )}
              <MemberList
                focus={clustering.active.medoid}
                focusLabel="Medoid"
                members={clustering.active.members}
                labels={{
                  kept: scored
                    ? "Members · also in Original's cluster"
                    : "Members",
                  new: "New · not in Original's cluster",
                  lost: "Lost · in Original's cluster only",
                }}
              />
            </div>
          )}
        </>
      }
    />
  );
}
