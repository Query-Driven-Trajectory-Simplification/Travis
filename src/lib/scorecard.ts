import type { DatasetParts, TrajectoryDataset, View } from "./dataset";
import { getJoinOverview } from "./join";
import { getKnnOverview } from "./knn";
import { normalise, type QueryKey, type ScorecardRow } from "./metrics";
import { getRangeOverview } from "./range";
import type { TestScores } from "./test-scores";
import { splitDataset } from "./dataset";

export async function getScorecard(
  view: View,
  datasets: TrajectoryDataset[],
  stale: TrajectoryDataset[],
  test: TestScores,
): Promise<ScorecardRow[]> {
  const rows = new Map<TrajectoryDataset, ScorecardRow>();
  for (const dataset of datasets) {
    const parts = splitDataset(dataset);
    const scores = test.normalised.get(dataset);
    if (!parts || !scores || stale.includes(dataset)) continue;
    rows.set(dataset, {
      dataset,
      ...parts,
      scores: { ...scores },
      exported: true,
    });
  }

  const outside = datasets.filter(
    (dataset) => !rows.has(dataset) && !stale.includes(dataset),
  );
  if (outside.length === 0) return [...rows.values()];
  const all = { ...view, queryKnn: true, queryRange: true, queryJoin: true };
  const [knn, range, join] = await Promise.all([
    getKnnOverview(all, outside),
    getRangeOverview(all, outside),
    getJoinOverview(all, outside),
  ]);
  const add = (
    key: QueryKey,
    scores: (DatasetParts & { dataset: TrajectoryDataset; value: number })[],
  ) => {
    const floor = test.floors[key];
    if (floor === undefined) return;
    for (const { dataset, method, rate, alpha, value } of scores) {
      const row = rows.get(dataset) ?? {
        dataset,
        method,
        rate,
        alpha,
        scores: {},
        exported: false,
      };
      row.scores[key] = normalise(value, floor);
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
