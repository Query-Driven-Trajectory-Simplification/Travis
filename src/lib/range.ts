import { readFile, stat } from "fs/promises";
import { backendDataFile } from "./backend-data";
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

// Parsed backend files, kept until the backend rewrites them
const fileCache = new Map<string, { mtime: number; data: unknown }>();

const mtimeOf = (name: string) =>
  stat(backendDataFile(name)).then(
    (info) => info.mtimeMs,
    () => null,
  );

async function readCached<T>(name: string): Promise<T | null> {
  const mtime = await mtimeOf(name);
  if (mtime === null) return null;
  const cached = fileCache.get(name);
  if (cached?.mtime === mtime) return cached.data as T;
  const data = JSON.parse(await readFile(backendDataFile(name), "utf8")) as T;
  fileCache.set(name, { mtime, data });
  return data;
}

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
  const truthMtime = await mtimeOf("range.geojson");
  const geojson = await readCached<GeoJSON.FeatureCollection>("range.geojson");
  if (geojson === null) return null;
  const truth = truthSets(geojson);

  const scores = await Promise.all(
    datasets.map(async (dataset): Promise<DatasetScore[]> => {
      const parts = splitDataset(dataset);
      if (parts && stale.includes(dataset))
        return [{ dataset, ...parts, value: 0, stale: true }];
      const key = `${truthMtime}:${await mtimeOf(`range_${dataset}.json`)}`;
      const cached = scoreCache.get(dataset);
      if (cached?.key === key) return cached.scores;
      const found = await readCached<number[][]>(`range_${dataset}.json`);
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

// Original's matches per query as sets, built once per parsed file
const truthCache = new WeakMap<GeoJSON.FeatureCollection, Set<number>[]>();
function truthSets(geojson: GeoJSON.FeatureCollection) {
  let sets = truthCache.get(geojson);
  if (!sets) {
    sets = geojson.features.map(
      (feature) => new Set(feature.properties?.ids as number[]),
    );
    truthCache.set(geojson, sets);
  }
  return sets;
}
