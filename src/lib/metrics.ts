import type { Analysis, DatasetParts, TrajectoryDataset } from "./dataset";

export const METRICS = [
  {
    key: "knn",
    tab: "knn",
    label: "kNN",
    metric: "Recall@k",
    about:
      "Share of each query's k nearest neighbours on Original that are still its k nearest, averaged over the queries.",
  },
  {
    key: "range",
    tab: "range",
    label: "Range",
    metric: "F1",
    about:
      "F1 between the trajectories each range box finds on Original and on the simplified data, averaged over the queries.",
  },
  {
    key: "join",
    tab: "join",
    label: "Join",
    metric: "F1",
    about:
      "F1 between each trajectory's join partners on Original and on the simplified data, averaged over the trajectories.",
  },
] as const satisfies {
  key: string;
  tab: Analysis;
  label: string;
  metric: string;
  about: string;
}[];

export type MetricKey = (typeof METRICS)[number]["key"];

export type ScorecardRow = DatasetParts & {
  dataset: TrajectoryDataset;
  values: Partial<Record<MetricKey, number>>;
  seconds: number | null;
};
