import path from "node:path";

// Files written by `bun run mlsimp:build` (src/scripts/mlsimp-to-geojson.py) and read by the app
export const MLSIMP_BUILD_DIR = path.join(process.cwd(), "public", "data", "build", "mlsimp");
export const mlsimpSummaryFile = (name: string) =>
  path.join(MLSIMP_BUILD_DIR, `${name}.summaries.json`);
export const mlsimpTracksFile = (name: string) =>
  path.join(MLSIMP_BUILD_DIR, `${name}.tracks.json`);
