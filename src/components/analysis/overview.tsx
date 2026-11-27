"use client";

import type { ReactNode } from "react";
import { AnalysisSection } from "@/components/analysis/analysis-section";
import { Scorecard } from "@/components/analysis/scorecard";
import type { ScorecardRow } from "@/lib/metrics";

export function OverviewCard({
  scorecard,
  selected,
  trajectories,
}: {
  scorecard: ScorecardRow[] | null;
  selected: number | null;
  trajectories: ReactNode;
}) {
  return (
    <AnalysisSection
      title="Overview"
      exploreLabel="Trajectories"
      focus={selected}
      compare={scorecard && <Scorecard rows={scorecard} />}
      explore={trajectories}
    />
  );
}
