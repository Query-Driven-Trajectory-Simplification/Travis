import type { Analysis, DatasetParts, TrajectoryDataset } from "./dataset";

export const METRICS = [
  {
    key: "knn",
    tab: "knn",
    label: "kNN",
    metric: "Recall@k",
    about: "Share of Original's nearest neighbours that are still found.",
  },
  {
    key: "range",
    tab: "range",
    label: "Range",
    metric: "Recall",
    about: "Share of Original's range matches that are still found.",
  },
  {
    key: "join",
    tab: "join",
    label: "Join",
    metric: "F1",
    about: "How well each trajectory's join partners match Original's.",
  },
  {
    key: "clustering",
    tab: "clustering",
    label: "Clusters",
    metric: "Clustering F1",
    about: "How well the route clusters match Original's clusters.",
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
};
