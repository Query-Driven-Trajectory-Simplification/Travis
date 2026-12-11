import { stat } from "node:fs/promises";
import path from "node:path";
import { BACKEND_DATA_DIR } from "./backend-data";
import { SIMPLIFIED, type LngLat, type TrajectoryDataset } from "./dataset";
import { parquetFile, query } from "./parquet";

const backendParquet = (name: string) =>
  path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, `${name}.parquet`);

const resultFile = (kind: string, dataset: TrajectoryDataset | "original") =>
  backendParquet(`${kind}_${dataset}`);

const versionOf = async (files: string[]) => {
  const stats = await Promise.all(
    files.map((file) => stat(file).catch(() => null)),
  );
  return stats.every(Boolean)
    ? stats.map((info) => `${info!.mtimeMs}-${info!.size}`).join(":")
    : null;
};

const cache = new Map<string, { version: string; value: Promise<unknown> }>();

async function cachedRead<T>(
  key: string,
  files: string[],
  load: () => Promise<T>,
): Promise<{ version: string; value: T } | null> {
  const version = await versionOf(files);
  if (version === null) return null;
  let entry = cache.get(key);
  if (entry?.version !== version) {
    const value = load();
    value.catch(() => cache.delete(key));
    entry = { version, value };
    cache.set(key, entry);
  }
  return { version, value: (await entry.value) as T };
}

export type KnnQuery = { id: number; neighbours: number[] };

export async function readKnn(
  dataset: TrajectoryDataset | "original",
): Promise<KnnQuery[] | null> {
  const file = resultFile("knn", dataset);
  const result = await cachedRead(`knn:${dataset}`, [file], async () => {
    const rows = (await query(
      `SELECT query_trajectory_id, list(neighbor_trajectory_id ORDER BY rank)
       FROM read_parquet($1, file_row_number = true)
       GROUP BY query_trajectory_id ORDER BY min(file_row_number)`,
      [file],
    )) as [number, number[]][];
    return rows.map(([id, neighbours]) => ({ id, neighbours }));
  });
  return result?.value ?? null;
}

export type RangeQuery = {
  query: number;
  tMin: number;
  tMax: number;
  ring: LngLat[];
};

const RANGE_QUERIES = backendParquet("range_queries");

export async function readRangeQueries(): Promise<RangeQuery[] | null> {
  const result = await cachedRead(
    "range-queries",
    [RANGE_QUERIES],
    async () => {
      const rows = (await query(
        `SELECT query_index::INTEGER, t_min::DOUBLE, t_max::DOUBLE, lon, lat
       FROM read_parquet($1) ORDER BY query_index`,
        [RANGE_QUERIES],
      )) as [number, number, number, number[], number[]][];
      return rows.map(([query, tMin, tMax, lons, lats]) => ({
        query,
        tMin,
        tMax,
        ring: lons.map((lon, i): LngLat => [lon, lats[i]]),
      }));
    },
  );
  return result?.value ?? null;
}

export async function readRangeAnswers(
  dataset: TrajectoryDataset | "original",
): Promise<number[][] | null> {
  const file = resultFile("range", dataset);
  const result = await cachedRead(
    `range:${dataset}`,
    [file, RANGE_QUERIES],
    async () => {
      const queries = await readRangeQueries();
      const answers: number[][] = Array.from(
        { length: queries?.length ?? 0 },
        () => [],
      );
      const rows = (await query(
        `SELECT query_index::INTEGER, list(trajectory_id ORDER BY file_row_number)
         FROM read_parquet($1, file_row_number = true) GROUP BY query_index`,
        [file],
      )) as [number, number[]][];
      for (const [index, ids] of rows) answers[index] = ids;
      return answers;
    },
  );
  return result?.value ?? null;
}

export async function rangeVersion(dataset: TrajectoryDataset | "original") {
  return versionOf([resultFile("range", dataset), RANGE_QUERIES]);
}

export async function knnVersion(dataset: TrajectoryDataset | "original") {
  return versionOf([resultFile("knn", dataset)]);
}

export async function readJoinPairs(
  dataset: TrajectoryDataset | "original",
): Promise<[number, number][] | null> {
  const file = resultFile("join", dataset);
  const result = await cachedRead(
    `join:${dataset}`,
    [file],
    async () =>
      (await query(
        `SELECT first_trajectory_id, second_trajectory_id FROM read_parquet($1)`,
        [file],
      )) as [number, number][],
  );
  return result?.value ?? null;
}

type Body = { version: string; contentType: string; body: string };

async function rangeGeojson(): Promise<Body | null> {
  const original = resultFile("range", "original");
  const result = await cachedRead(
    "range-geojson",
    [original, RANGE_QUERIES],
    async () => {
      const [queries, answers] = await Promise.all([
        readRangeQueries(),
        readRangeAnswers("original"),
      ]);
      const features = (queries ?? []).map(({ query, tMin, tMax, ring }) => ({
        type: "Feature",
        properties: {
          query,
          t_min: tMin,
          t_max: tMax,
          ids: answers?.[query] ?? [],
        },
        geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      }));
      return JSON.stringify({ type: "FeatureCollection", features });
    },
  );
  return result
    ? {
        version: result.version,
        contentType: "application/geo+json",
        body: result.value,
      }
    : null;
}

async function rangeAnswersJson(dataset: string): Promise<Body | null> {
  const version = await rangeVersion(dataset);
  const answers = await readRangeAnswers(dataset);
  return version && answers
    ? {
        version,
        contentType: "application/json",
        body: JSON.stringify(answers),
      }
    : null;
}

async function trajectoriesGeojson(dataset: string): Promise<Body | null> {
  const file = parquetFile(dataset);
  const result = await cachedRead(
    `trajectories:${dataset}`,
    [file],
    async () => {
      const rows = (await query(
        `SELECT trajectory_id, list([lon, lat] ORDER BY file_row_number)
       FROM read_parquet($1, file_row_number = true)
       GROUP BY trajectory_id ORDER BY trajectory_id`,
        [file],
      )) as [number, LngLat[]][];
      return JSON.stringify({
        type: "FeatureCollection",
        features: rows.map(([id, coordinates]) => ({
          type: "Feature",
          properties: { trajectory_id: id },
          geometry: { type: "LineString", coordinates },
        })),
      });
    },
  );
  return result
    ? {
        version: result.version,
        contentType: "application/geo+json",
        body: result.value,
      }
    : null;
}

export async function backendResponse(
  name: string,
): Promise<Body | null | undefined> {
  if (name === "range.geojson") return rangeGeojson();
  const match = /^(range|trajectories)_(.+)\.json$/.exec(name);
  if (!match || !SIMPLIFIED.test(match[2])) return undefined;
  return match[1] === "range"
    ? rangeAnswersJson(match[2])
    : trajectoriesGeojson(match[2]);
}

export async function listStaleDatasets(
  datasets: TrajectoryDataset[],
): Promise<TrajectoryDataset[]> {
  const original = resultFile("knn", "original");
  const files = (
    await Promise.all(
      datasets.map(async (dataset) => {
        const file = resultFile("knn", dataset);
        return (await versionOf([file])) === null ? [] : [{ dataset, file }];
      }),
    )
  ).flat();
  if (files.length === 0) return [];
  const paths = [original, ...files.map(({ file }) => file)];
  const result = await cachedRead("stale", paths, async () => {
    const rows = (await query(
      `WITH truth AS (SELECT DISTINCT query_trajectory_id AS id FROM read_parquet($1)),
         found AS (
           SELECT DISTINCT filename, query_trajectory_id AS id
           FROM read_parquet([${files.map((_, i) => `$${i + 2}`).join(", ")}], filename = true)
         )
       SELECT filename FROM found
       GROUP BY filename
       HAVING count(*) <> (SELECT count(*) FROM truth)
         OR count(*) FILTER (WHERE id NOT IN (SELECT id FROM truth)) > 0`,
      paths,
    )) as [string][];
    const stale = new Set(rows.map(([file]) => path.resolve(file)));
    return files
      .filter(({ file }) => stale.has(path.resolve(file)))
      .map(({ dataset }) => dataset);
  });
  return result?.value ?? [];
}
