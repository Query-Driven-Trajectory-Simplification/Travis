import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { SIMPLIFIED, splitDataset } from "./dataset";

export const BACKEND_DATA_DIR =
  process.env.BACKEND_DATA_DIR ??
  path.join(process.cwd(), "public", "data", "backend");

const BACKEND_HEATMAP_FILE =
  process.env.BACKEND_HEATMAP_FILE ??
  path.join(path.dirname(BACKEND_DATA_DIR), "geojson", "heatmap.geojson.gz");

const allowedFiles = new Set([
  "heatmap.geojson",
  "range.geojson",
  "knn_queries.json",
]);

const resultFile = /^(?:knn|trajectories|range)_(.+)\.json$/;

export function backendDataFile(name: string) {
  const result = resultFile.exec(name);
  if (!allowedFiles.has(name) && !(result && SIMPLIFIED.test(result[1]))) {
    throw new Error(`Unsupported backend data file: ${name}`);
  }
  if (name === "heatmap.geojson") return BACKEND_HEATMAP_FILE;
  return path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, name);
}

export function listDatasets(): string[] {
  let files: string[];
  try {
    files = readdirSync(/*turbopackIgnore: true*/ BACKEND_DATA_DIR);
  } catch {
    return [];
  }
  return files
    .flatMap((file) => {
      const match = /^trajectories_(.+)\.parquet$/.exec(file);
      return match && SIMPLIFIED.test(match[1]) ? [match[1]] : [];
    })
    .sort((a, b) => {
      const x = splitDataset(a)!;
      const y = splitDataset(b)!;
      return (
        x.method.localeCompare(y.method) ||
        Number(x.rate) - Number(y.rate) ||
        // The default alpha of 1 first
        Number(y.alpha) - Number(x.alpha)
      );
    });
}

const mtimeOf = (name: string) => {
  try {
    return statSync(path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, name))
      .mtimeMs;
  } catch {
    return null;
  }
};

// Datasets written before the backend's latest run. Their trajectory IDs can
// belong to an older geolife.parquet, so comparing them with Original gives
// meaningless numbers. One backend run writes knn_queries.json first and the
// simplified datasets after it.
export function listStaleDatasets(datasets: string[]): string[] {
  const latestRun = mtimeOf("knn_queries.json") ?? mtimeOf("range.geojson");
  if (latestRun === null) return [];
  // A minute of slack for clock and file system rounding
  return datasets.filter(
    (dataset) =>
      (mtimeOf(`trajectories_${dataset}.parquet`) ?? Infinity) <
      latestRun - 60_000,
  );
}
