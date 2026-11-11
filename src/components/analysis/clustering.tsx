"use client";

import { useMemo, useState } from "react";
import { ClusterScatter } from "@/components/analysis/cluster-scatter";
import { MemberList } from "@/components/analysis/member-list";
import { QueryList, type QueryRow } from "@/components/analysis/query-list";
import { ScoreTable } from "@/components/analysis/score-table";
import { Metric, Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { useView } from "@/components/view/view-context";
import type { Clustering, ClusteringOverview } from "@/lib/clustering";
import { datasetLabel } from "@/lib/dataset";
import { formatNumber, formatScore } from "@/lib/utils";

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
  const [shape, setShape] = useState<"list" | "scatter">("list");
  const rows = useMemo<QueryRow[]>(() => {
    const largest = Math.max(
      1,
      ...(clustering?.rows ?? []).map((row) => row.size),
    );
    return (clustering?.rows ?? []).map(({ id, size, score }) =>
      score === null
        ? {
            id,
            score: null,
            bar: size / largest,
            value: formatNumber(size),
            title: `Cluster around #${id} · ${formatNumber(size)} trajectories`,
          }
        : {
            id,
            score,
            bar: score,
            value: formatScore(score, 2),
            title: `Cluster around #${id} · ${formatNumber(size)} trajectories`,
          },
    );
  }, [clustering?.rows]);

  return (
    <Section title="Route clustering">
      {overview && overview.scores.length > 0 && (
        <ScoreTable
          metric="Clustering F1"
          description="How well the route clusters on the simplified data match Original's clusters: each cluster's best overlap F1 with a cluster on the other side, averaged both ways."
          scores={overview.scores}
          format={(value) => formatScore(value)}
          current={view.trajectoryDataset}
          pick={(dataset) => change({ trajectoryDataset: dataset })}
        />
      )}
      {!clustering || !overview ? (
        <p className="text-xs text-muted-foreground">
          No clustering results. Check BACKEND_DATA_DIR in .env.local and that
          the backend wrote clustering_original.parquet.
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
          {scored && (
            <Segmented
              label="Show the clusters as"
              value={shape}
              onChange={setShape}
              options={[
                { value: "list", label: "List" },
                { value: "scatter", label: "Size vs F1" },
              ]}
              className="self-start"
            />
          )}
          {scored && shape === "scatter" ? (
            <ClusterScatter
              rows={clustering.rows}
              active={clustering.active?.medoid ?? null}
              onPick={(id) => change({ cluster: id })}
            />
          ) : (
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
                  variant={view.cluster === "all" ? "default" : "outline"}
                  size="sm"
                  className="text-xs"
                >
                  Show all clusters
                </Button>
              }
            />
          )}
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
              {clustering.active.score !== null &&
                ` · best match F1 ${formatScore(clustering.active.score)}`}
              {scored &&
                clustering.active.matchMedoid !== null &&
                ` with Original's cluster around #${clustering.active.matchMedoid}`}
            </span>
          </p>
          <MemberList
            focus={clustering.active.medoid}
            focusLabel="Medoid"
            members={clustering.active.members}
            labels={{
              kept: scored ? "Members · also in Original's cluster" : "Members",
              new: "New · not in Original's cluster",
              lost: "Lost · in Original's cluster only",
            }}
          />
        </div>
      )}
    </Section>
  );
}
