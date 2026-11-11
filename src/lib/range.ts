import { rangeVersion, readRangeAnswers } from "./backend-parquet";
import { formatNumber, formatPercent } from "./utils";
import {
  splitDataset,
  type DatasetScore,
  type TrajectoryDataset,
  type View,
} from "./dataset";

export type RangeOverview = {
  queryCount: number;
  scores: DatasetScore[];
};

// Scores by dataset, kept while neither file they come from changes
const scoreCache = new Map<string, { key: string; scores: DatasetScore[] }>();

// For each simplified dataset: the share of each query's Original matches it
// still finds, averaged over every query. A query with no matches on Original
// counts as fully kept.
export async function getRangeOverview(
  view: View,
  datasets: TrajectoryDataset[],
  stale: TrajectoryDataset[] = [],
): Promise<RangeOverview | null> {
  if (!view.queryRange) return null;
  const truthVersion = await rangeVersion("original");
  const original = await readRangeAnswers("original");
  if (truthVersion === null || original === null) return null;
  const truth = truthSets(original);

  const scores = await Promise.all(
    datasets.map(async (dataset): Promise<DatasetScore[]> => {
      const parts = splitDataset(dataset);
      if (parts && stale.includes(dataset))
        return [{ dataset, ...parts, value: 0, stale: true }];
      const key = `${truthVersion}:${await rangeVersion(dataset)}`;
      const cached = scoreCache.get(dataset);
      if (cached?.key === key) return cached.scores;
      const found = await readRangeAnswers(dataset);
      if (!parts || !found || found.length !== truth.length) return [];
      let kept = 0;
      let complete = 0;
      let extra = 0;
      truth.forEach((original, index) => {
        const ids = found[index] ?? [];
        const hits = ids.filter((id) => original.has(id)).length;
        extra += ids.length - hits;
        const share = original.size === 0 ? 1 : hits / original.size;
        kept += share;
        if (share === 1) complete++;
      });
      const count = truth.length || 1;
      const result: DatasetScore[] = [
        {
          dataset,
          ...parts,
          value: kept / count,
          title:
            `${formatPercent(complete / count, 0)} of queries find all their trajectories` +
            (extra > 0
              ? ` · ${formatNumber(extra)} matches not on Original`
              : ""),
        },
      ];
      scoreCache.set(dataset, { key, scores: result });
      return result;
    }),
  );

  return { queryCount: truth.length, scores: scores.flat() };
}

// Original's matches per query as sets, built once per read
const truthCache = new WeakMap<number[][], Set<number>[]>();
function truthSets(answers: number[][]) {
  let sets = truthCache.get(answers);
  if (!sets) {
    sets = answers.map((ids) => new Set(ids));
    truthCache.set(answers, sets);
  }
  return sets;
}
