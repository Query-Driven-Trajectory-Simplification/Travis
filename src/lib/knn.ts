import { readFile, stat } from "fs/promises";
import {
  splitDataset,
  type TrajectoryDataset,
  type LngLat,
  type TrajectoryRow,
  type View,
} from "./dataset";
import { loadAllSummaries } from "./summaries";
import { backendDataFile } from "./backend-data";
import { parquetFile, query as runQuery } from "./parquet";

// rank 0 is the query itself, 1 is its nearest neighbour
export type KnnTrajectory = Pick<
  TrajectoryRow,
  "id" | "points" | "start" | "end" | "startTime"
> & {
  rank: number;
  // Points left in the chosen dataset, or null on Original.
  // Query trajectories aren't simplified, so they keep all their points.
  kept: number | null;
  // The trajectory's points in the chosen dataset, only sent when points are shown
  track: LngLat[] | null;
  // Whether a neighbour is also among the query's neighbours on Original.
  // null for the query itself and when Original is shown.
  match: boolean | null;
  // A matching neighbour's rank on Original, when it differs from its rank here
  originalRank: number | null;
  // Discrete Fréchet distance to the query in metres, the measure the backend
  // ranks neighbours by: on the original route, and on the chosen dataset's
  // route (null on Original). null for the query, or when the route is too long.
  distance: number | null;
  simplifiedDistance: number | null;
};

export type Knn = {
  dataset: TrajectoryDataset;
  queries: { id: number; start: LngLat }[];
  active: {
    id: number;
    trajectories: KnnTrajectory[];
    // Neighbours on Original that the chosen dataset no longer finds,
    // ranked as on Original. Empty when Original is shown.
    lost: KnnTrajectory[];
    // How many of the neighbours are also neighbours on Original, or null on Original
    matches: number | null;
    bbox: TrajectoryRow["bbox"];
  } | null;
};

type KnnQuery = { id: number; neighbours: number[] };

async function readQueries(fileName: string): Promise<KnnQuery[] | null> {
  const file = await readFile(backendDataFile(fileName), "utf8").catch(
    () => null,
  );
  if (file === null) return null;
  const parsed = JSON.parse(file) as {
    queries?: KnnQuery[];
    [key: string]: KnnQuery[] | KnnQuery | undefined;
  };
  return Array.isArray(parsed.queries)
    ? parsed.queries
    : Object.values(parsed).filter(
        (value): value is KnnQuery =>
          !!value &&
          !Array.isArray(value) &&
          typeof value.id === "number" &&
          Array.isArray(value.neighbours),
      );
}

const ORIGINAL_KNN = "knn_queries.json";

export async function getKnn(view: View): Promise<Knn | null> {
  if (!view.queryKnn) return null;
  const simplified = view.trajectoryDataset !== "original";
  const queries = await readQueries(
    simplified ? `knn_${view.trajectoryDataset}.json` : ORIGINAL_KNN,
  );
  if (queries === null) return null;
  const rows = await loadAllSummaries("original");
  const showPoints =
    view.trajectoryDisplay === "points" || view.trajectoryDisplay === "both";

  // The picked query stays across datasets; fall back to the first if it's missing
  const choice =
    view.knnQuery === "all"
      ? null
      : queries.some(({ id }) => id === view.knnQuery)
        ? view.knnQuery
        : queries[0]?.id;
  const query = queries.find(({ id }) => id === choice);
  // The same query's neighbours on Original, to compare against
  const truth = simplified
    ? (await readQueries(ORIGINAL_KNN))?.find(({ id }) => id === choice)
    : undefined;
  const truthIds = truth ? new Set(truth.neighbours) : null;
  const foundIds = new Set(query?.neighbours ?? []);

  const withRows = (ids: number[], firstRank: number) =>
    ids.flatMap((id, i) => {
      const row = rows[id];
      return row ? [{ ...row, rank: firstRank + i }] : [];
    });
  const trajectories = query
    ? withRows([query.id, ...query.neighbours], 0)
    : [];
  const lost = truth
    ? withRows(truth.neighbours, 1).filter(({ id }) => !foundIds.has(id))
    : [];
  const ids = [...trajectories, ...lost].map(({ id }) => id);
  const originalTracks = await loadTracks("original", ids);
  const datasetTracks = simplified
    ? await loadTracks(view.trajectoryDataset, ids)
    : originalTracks;
  // Query trajectories aren't in a simplified dataset, so they fall back to Original
  const shownTrack = (id: number) =>
    datasetTracks.get(id) ?? originalTracks.get(id) ?? null;
  const queryTrack = query ? originalTracks.get(query.id) : undefined;
  const distanceTo = (id: number, track: LngLat[] | null, dataset: string) =>
    query && queryTrack && track && id !== query.id
      ? frechetMetres(query.id, queryTrack, id, track, dataset)
      : null;

  const toKnn = async (
    { id, points, start, end, startTime, rank }: (typeof trajectories)[number],
    { draw, match }: { draw: boolean; match: boolean | null },
  ): Promise<KnnTrajectory> => ({
    id,
    points,
    start,
    end,
    startTime,
    rank,
    kept: simplified ? (datasetTracks.get(id)?.length ?? points) : null,
    track: draw && showPoints ? shownTrack(id) : null,
    match,
    originalRank: null,
    distance: distanceTo(id, originalTracks.get(id) ?? null, "original"),
    simplifiedDistance: simplified
      ? distanceTo(id, shownTrack(id), view.trajectoryDataset)
      : null,
  });
  const all = [...trajectories, ...lost];

  return {
    dataset: view.trajectoryDataset,
    queries: queries.flatMap(({ id }) =>
      rows[id] ? [{ id, start: rows[id].start }] : [],
    ),
    active:
      query && trajectories.length > 0
        ? {
            id: query.id,
            trajectories: await Promise.all(
              trajectories.map(async (row) => {
                const match =
                  row.rank === 0 || truthIds === null
                    ? null
                    : truthIds.has(row.id);
                const originalRank = match
                  ? truth!.neighbours.indexOf(row.id) + 1
                  : null;
                return {
                  ...(await toKnn(row, { draw: true, match })),
                  originalRank: originalRank === row.rank ? null : originalRank,
                };
              }),
            ),
            lost: await Promise.all(
              lost.map((row) => toKnn(row, { draw: false, match: false })),
            ),
            matches:
              truthIds === null
                ? null
                : query.neighbours.filter((id) => truthIds.has(id)).length,
            bbox: [
              Math.min(...all.map(({ bbox }) => bbox[0])),
              Math.min(...all.map(({ bbox }) => bbox[1])),
              Math.max(...all.map(({ bbox }) => bbox[2])),
              Math.max(...all.map(({ bbox }) => bbox[3])),
            ],
          }
        : null,
  };
}

// Every point of the given trajectories in one dataset, in route order
async function loadTracks(
  dataset: TrajectoryDataset,
  ids: number[],
): Promise<Map<number, LngLat[]>> {
  if (ids.length === 0) return new Map();
  const rows = (await runQuery(
    `SELECT trajectory_id,
       list([lon, lat] ORDER BY file_row_number)
     FROM read_parquet($1, file_row_number = true)
     WHERE list_contains($2::INTEGER[], trajectory_id)
     GROUP BY trajectory_id`,
    [parquetFile(dataset), `[${ids.join(",")}]`],
  )) as [number, LngLat[]][];
  return new Map(rows);
}

// Distances for long routes cost too much to work out on every page load
const MAX_FRECHET_CELLS = 40_000_000;
const frechetCache = new Map<string, number | null>();

function frechetMetres(
  queryId: number,
  query: LngLat[],
  id: number,
  track: LngLat[],
  dataset: string,
): number | null {
  const key = `${queryId}:${id}:${dataset}`;
  if (frechetCache.has(key)) return frechetCache.get(key)!;
  const result =
    query.length * track.length > MAX_FRECHET_CELLS
      ? null
      : discreteFrechet(query, track);
  if (frechetCache.size > 10_000) frechetCache.clear();
  frechetCache.set(key, result);
  return result;
}

// Discrete Fréchet distance in metres, on a flat projection around the query
function discreteFrechet(a: LngLat[], b: LngLat[]): number {
  const metres = (Math.PI / 180) * 6_371_000;
  const scale = Math.cos((a[0][1] * Math.PI) / 180);
  const ax = a.map(([lon]) => lon * metres * scale);
  const ay = a.map(([, lat]) => lat * metres);
  const bx = b.map(([lon]) => lon * metres * scale);
  const by = b.map(([, lat]) => lat * metres);
  const dist = (i: number, j: number) =>
    Math.hypot(ax[i] - bx[j], ay[i] - by[j]);

  let prev = new Float64Array(b.length);
  let curr = new Float64Array(b.length);
  for (let j = 0; j < b.length; j++)
    prev[j] = Math.max(j > 0 ? prev[j - 1] : 0, dist(0, j));
  for (let i = 1; i < a.length; i++) {
    curr[0] = Math.max(prev[0], dist(i, 0));
    for (let j = 1; j < b.length; j++)
      curr[j] = Math.max(
        Math.min(prev[j], prev[j - 1], curr[j - 1]),
        dist(i, j),
      );
    [prev, curr] = [curr, prev];
  }
  return prev[b.length - 1];
}

// How a simplified dataset's kNN answers compare to Original over every query
export type KnnScore = {
  dataset: TrajectoryDataset;
  method: string;
  rate: string;
  alpha: string;
  // Neighbours per query that are also neighbours on Original, on average
  mean: number;
  // Share of queries that keep all their neighbours
  perfect: number;
};

export type KnnOverview = {
  k: number;
  queryCount: number;
  scores: KnnScore[];
  // Matching neighbours per query id for the chosen dataset, null on Original
  matches: Record<number, number> | null;
};

// Overlap per query, cached until the backend rewrites the file
const overlapCache = new Map<
  string,
  { mtime: number; matches: Map<number, number> }
>();

async function overlaps(
  dataset: TrajectoryDataset,
  truth: Map<number, Set<number>>,
): Promise<Map<number, number> | null> {
  const fileName = `knn_${dataset}.json`;
  const mtime = await stat(backendDataFile(fileName)).then(
    (file) => file.mtimeMs,
    () => null,
  );
  if (mtime === null) return null;
  const cached = overlapCache.get(dataset);
  if (cached?.mtime === mtime) return cached.matches;
  const queries = await readQueries(fileName);
  if (queries === null) return null;
  const matches = new Map(
    queries.flatMap(({ id, neighbours }) => {
      const original = truth.get(id);
      return original
        ? [[id, neighbours.filter((n) => original.has(n)).length] as const]
        : [];
    }),
  );
  overlapCache.set(dataset, { mtime, matches });
  return matches;
}

export async function getKnnOverview(
  view: View,
  datasets: TrajectoryDataset[],
): Promise<KnnOverview | null> {
  if (!view.queryKnn) return null;
  const original = await readQueries(ORIGINAL_KNN);
  if (original === null) return null;
  const truth = new Map(
    original.map(({ id, neighbours }) => [id, new Set(neighbours)]),
  );
  const k = Math.max(0, ...original.map(({ neighbours }) => neighbours.length));

  const perDataset = await Promise.all(
    datasets.map(async (dataset) => ({
      dataset,
      matches: await overlaps(dataset, truth),
    })),
  );
  const scores = perDataset.flatMap(({ dataset, matches }) => {
    const parts = splitDataset(dataset);
    if (!parts || !matches || matches.size === 0) return [];
    const values = [...matches.values()];
    return [
      {
        dataset,
        ...parts,
        mean: values.reduce((sum, n) => sum + n, 0) / values.length,
        perfect: values.filter((n) => n === k).length / values.length,
      },
    ];
  });
  const current = perDataset.find(
    ({ dataset }) => dataset === view.trajectoryDataset,
  )?.matches;

  return {
    k,
    queryCount: original.length,
    scores,
    matches: current ? Object.fromEntries(current) : null,
  };
}
