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

// For each simplified dataset: the F1 between each query's answers on
// Original and on the dataset, averaged over the queries (macro F1, as in the
// paper). A query that finds nothing on either is left out.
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
      let sum = 0;
      let scored = 0;
      let exact = 0;
      let extra = 0;
      truth.forEach((original, index) => {
        const ids = found[index] ?? [];
        const hits = ids.filter((id) => original.has(id)).length;
        extra += ids.length - hits;
        if (original.size + ids.length === 0) return;
        const f1 = (2 * hits) / (original.size + ids.length);
        sum += f1;
        scored++;
        if (f1 === 1) exact++;
      });
      const count = scored || 1;
      const result: DatasetScore[] = [
        {
          dataset,
          ...parts,
          value: scored === 0 ? 1 : sum / scored,
          title:
            `${formatPercent(exact / count, 0)} of queries return exactly Original's trajectories` +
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
