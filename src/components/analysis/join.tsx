"use client";

import { useMemo } from "react";
import { AnalysisSection } from "@/components/analysis/analysis-section";
import { MemberList } from "@/components/analysis/member-list";
import { QueryList, type QueryRow } from "@/components/analysis/query-list";
import { ScoreTable } from "@/components/analysis/score-table";
import { Metric } from "@/components/section";
import { Button } from "@/components/ui/button";
import { useView } from "@/components/view/view-context";
import { datasetLabel } from "@/lib/dataset";
import type { Join, JoinOverview } from "@/lib/join";
import { formatNumber, formatScore } from "@/lib/utils";

export function JoinCard({
  join,
  overview,
}: {
  join: Join | null;
  overview: JoinOverview | null;
}) {
  const { view, change } = useView();
  const label = datasetLabel(view.trajectoryDataset);
  const scored = overview?.current != null;
  const rows = useMemo<QueryRow[]>(() => {
    const most = Math.max(1, ...(join?.rows ?? []).map((row) => row.partners));
    return (join?.rows ?? []).map(({ id, partners, score }) =>
      score === null
        ? {
            id,
            score: null,
            bar: partners / most,
            value: formatNumber(partners),
            title: `${formatNumber(partners)} trajectories within the join distance`,
          }
        : {
            id,
            score,
            bar: score,
            value: formatScore(score, 2),
            title: `${formatNumber(partners)} partners on ${label}`,
          },
    );
  }, [join?.rows, label]);

  return (
    <AnalysisSection
      title="Join"
      exploreLabel="Trajectories"
      focus={view.joinTrajectory === "all" ? null : view.joinTrajectory}
      compare={
        overview &&
        overview.scores.length > 0 && (
          <ScoreTable
            metric="F1"
            description="How well each trajectory's join partners on the simplified data match its partners on Original, averaged over the trajectories."
            scores={overview.scores}
            format={(value) => formatScore(value)}
            current={view.trajectoryDataset}
            pick={(dataset) => change({ trajectoryDataset: dataset })}
          />
        )
      }
      explore={
        <>
          {!join || !overview ? (
            <p className="text-xs text-muted-foreground">
              No join results. Check BACKEND_DATA_DIR in .env.local and that the
              backend wrote join_original.parquet.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-3">
                <Metric
                  label="Pairs · Original"
                  value={formatNumber(overview.pairsOriginal)}
                  note="within the join distance"
                />
                {overview.pairsDataset !== null && overview.current ? (
                  <>
                    <Metric
                      label={`Pairs · ${label}`}
                      value={formatNumber(overview.pairsDataset)}
                    />
                    <Metric
                      label={`F1 · ${label}`}
                      value={formatScore(overview.current.f1)}
                      note={`precision ${formatScore(overview.current.precision)} · recall ${formatScore(overview.current.recall)}`}
                    />
                  </>
                ) : (
                  <Metric
                    label="Trajectories"
                    value={formatNumber(join.rows.length)}
                    note="with at least one partner"
                  />
                )}
              </div>
              <QueryList
                rows={rows}
                active={join.active?.id ?? null}
                onPick={(id) => change({ joinTrajectory: id })}
                noun="trajectory"
                barLabel={scored ? "Partners matched" : "Partners"}
                valueLabel={scored ? "F1" : "Count"}
                actions={
                  <Button
                    type="button"
                    onClick={() => change({ joinTrajectory: "all" })}
                    variant="outline"
                    disabled={view.joinTrajectory === "all"}
                    size="sm"
                    className="text-xs"
                  >
                    Show all trajectories
                  </Button>
                }
              />
            </div>
          )}
          {join?.active && (
            <div className="flex flex-col gap-2 border-t pt-4">
              {join.active.score !== null && (
                <p className="text-xs">
                  <span className="font-medium">
                    F1 {formatScore(join.active.score)}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    for trajectory #{join.active.id}
                  </span>
                </p>
              )}
              <MemberList
                focus={join.active.id}
                focusLabel="Trajectory"
                members={join.active.partners}
                labels={{
                  kept: scored ? "Partners · also on Original" : "Partners",
                  new: "New · not a partner on Original",
                  lost: "Lost · partner on Original only",
                }}
              />
            </div>
          )}
        </>
      }
    />
  );
}
