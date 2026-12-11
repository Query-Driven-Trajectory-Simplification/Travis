import { readdirSync } from "node:fs";
import path from "node:path";
import { BACKEND_DATA_DIR } from "./backend-data";
import type { Floors, ScoreKey } from "./metrics";
import { query } from "./parquet";

const KEYS: readonly string[] = [
  "knn",
  "range",
  "where_at",
  "join",
  "join_grid",
  "J4",
] satisfies ScoreKey[];
const FLOORED: readonly string[] = ["knn", "range", "join"];

const FILE = /^scores_(.+)\.parquet$/;

const finite = (value: unknown) =>
  value === null || value === undefined || !Number.isFinite(Number(value))
    ? null
    : Number(value);

export type TestScores = {
  normalised: Map<string, Partial<Record<ScoreKey, number>>>;
  floors: Floors;
};

export async function getTestScores(): Promise<TestScores> {
  const result: TestScores = { normalised: new Map(), floors: {} };
  let files: string[];
  try {
    files = readdirSync(/*turbopackIgnore: true*/ BACKEND_DATA_DIR).filter(
      (file) => FILE.test(file),
    );
  } catch {
    return result;
  }
  if (files.length === 0) return result;
  const rows = (await query(
    `SELECT regexp_extract(filename, 'scores_(.+)\\.parquet$', 1), metric,
       floor, normalized
     FROM read_parquet([${files.map((_, i) => `$${i + 1}`).join(", ")}], filename = true)`,
    files.map((file) =>
      path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, file),
    ),
  )) as [string, string, unknown, unknown][];
  for (const [dataset, metric, floor, normalised] of rows) {
    if (!KEYS.includes(metric)) continue;
    const value = finite(normalised);
    if (value !== null) {
      const entry = result.normalised.get(dataset) ?? {};
      entry[metric as ScoreKey] = value;
      result.normalised.set(dataset, entry);
    }
    const bottom = finite(floor);
    if (bottom !== null && FLOORED.includes(metric))
      result.floors[metric as keyof Floors] = bottom;
  }
  return result;
}
