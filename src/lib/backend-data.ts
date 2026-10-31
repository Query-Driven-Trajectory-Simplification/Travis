import path from "node:path";

export const BACKEND_DATA_DIR =
  process.env.BACKEND_DATA_DIR ??
  path.join(process.cwd(), "public", "data", "backend");

export const BACKEND_HEATMAP_FILE =
  process.env.BACKEND_HEATMAP_FILE ??
  path.join(path.dirname(BACKEND_DATA_DIR), "geojson", "heatmap.geojson.gz");

const allowedFiles = new Set([
  "heatmap.geojson",
  "range.geojson",
  "knn_queries.json",
]);

export function backendDataFile(name: string) {
  if (
    !allowedFiles.has(name) &&
    !/^knn_(RDP|SED)_(0\.25|0\.5|1|2)pct\.json$/.test(name) &&
    !/^trajectories_(RDP|SED)_(0\.25|0\.5|1|2)pct\.json$/.test(name) &&
    !/^range_(RDP|SED)_(0\.25|0\.5|1|2)pct\.json$/.test(name)
  ) {
    throw new Error(`Unsupported backend data file: ${name}`);
  }
  if (name === "heatmap.geojson") return BACKEND_HEATMAP_FILE;
  return path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, name);
}
