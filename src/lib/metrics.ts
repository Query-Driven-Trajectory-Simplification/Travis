import type { Analysis, DatasetParts, TrajectoryDataset } from "./dataset";

export const NORMALISED_ABOUT =
  "Normalised: 0 is keeping only each trajectory's endpoints, 1 is Original. Below 0 is worse than endpoints only.";

export const SCORES = [
  {
    key: "J4",
    tab: null,
    label: "J4",
    metric: "mean of four",
    about:
      "The headline score: the mean of normalised kNN, Range, Where-at and Join, with Join averaged over its distance thresholds.",
  },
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
    key: "where_at",
    tab: null,
    label: "Where-at",
    metric: "avg hit",
    about:
      "How close each simplified trajectory is to the original at sampled times, averaged over a range of tolerances.",
  },
  {
    key: "join",
    tab: "join",
    label: "Join",
    metric: "F1",
    about:
      "F1 between each held-out query trajectory's join partners on Original and on the simplified data, at the main join distance, averaged over the queries.",
  },
] as const satisfies {
  key: string;
  tab: Analysis | null;
  label: string;
  metric: string;
  about: string;
}[];

export type ScoreKey = (typeof SCORES)[number]["key"] | "join_grid";
export type QueryKey = "knn" | "range" | "join";
export type Floors = Partial<Record<QueryKey, number>>;

export const normalise = (value: number, floor: number) =>
  floor >= 1 ? NaN : (value - floor) / (1 - floor);

export type ScorecardRow = DatasetParts & {
  dataset: TrajectoryDataset;
  scores: Partial<Record<ScoreKey, number>>;
  exported: boolean;
};

export const NOT_EXPORTED =
  "MLSimp and RL4 ran outside the backend: no Where-at or J4.";
