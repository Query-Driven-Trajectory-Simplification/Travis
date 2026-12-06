import type { DatasetParts, TrajectoryDataset, View } from "./dataset";
import { getJoinOverview } from "./join";
import { getKnnOverview } from "./knn";
import type { MetricKey, ScorecardRow } from "./metrics";
import { getRangeOverview } from "./range";
import { getTimings } from "./timing";

export async function getScorecard(
  view: View,
  datasets: TrajectoryDataset[],
  stale: TrajectoryDataset[],
): Promise<ScorecardRow[]> {
  const all = {
    ...view,
    queryKnn: true,
    queryRange: true,
    queryJoin: true,
  };
  const [knn, range, join, timings] = await Promise.all([
    getKnnOverview(all, datasets, stale),
    getRangeOverview(all, datasets, stale),
    getJoinOverview(all, datasets, stale),
    getTimings(),
  ]);
  const rows = new Map<TrajectoryDataset, ScorecardRow>();
  const add = (
    key: MetricKey,
    scores: (DatasetParts & {
      dataset: TrajectoryDataset;
      value: number;
      stale?: boolean;
    })[],
  ) => {
    for (const { dataset, method, rate, alpha, value, stale } of scores) {
      if (stale) continue;
      const row = rows.get(dataset) ?? {
        dataset,
        method,
        rate,
        alpha,
        values: {},
        seconds: timings.get(dataset) ?? null,
      };
      row.values[key] = value;
      rows.set(dataset, row);
    }
  };
  if (knn)
    add(
      "knn",
      knn.scores.map((score) => ({
        ...score,
        value: knn.k === 0 ? 0 : score.mean / knn.k,
      })),
    );
  if (range) add("range", range.scores);
  if (join) add("join", join.scores);
  return [...rows.values()];
}
