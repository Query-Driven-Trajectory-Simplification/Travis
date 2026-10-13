import { readFile } from "fs/promises";
import path from "node:path";

// Files written by `bun run mlsimp:build` (src/scripts/mlsimp-to-geojson.py) and read by the app
const MLSIMP_BUILD_DIR = path.join(
  process.cwd(),
  "public",
  "data",
  "build",
  "mlsimp",
);

const cache = new Map<string, Promise<unknown>>();

// Reads <name>.<kind>.json once and keeps it in memory (the original's tracks are ~50 MB)
export function loadBuildJson<T>(
  name: string,
  kind: "summaries" | "tracks",
): Promise<T> {
  const file = path.join(MLSIMP_BUILD_DIR, `${name}.${kind}.json`);
  if (!cache.has(file)) {
    cache.set(
      file,
      readFile(file, "utf8").then(JSON.parse, (error) => {
        cache.delete(file);
        throw new Error(
          `Could not read ${file}. Run \`bun run mlsimp:build\` first.`,
          {
            cause: error,
          },
        );
      }),
    );
  }
  return cache.get(file) as Promise<T>;
}
