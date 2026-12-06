import { readdirSync } from "node:fs";
import path from "node:path";
import { BACKEND_DATA_DIR } from "./backend-data";
import { query } from "./parquet";

const TIMING = /^timing_(.+)\.parquet$/;
const STEPS = /^teacher_steps_(\d+(?:\.\d+)?)pct\.parquet$/;

const inDir = (file: string) =>
  path.join(/*turbopackIgnore: true*/ BACKEND_DATA_DIR, file);

export async function getTimings(): Promise<Map<string, number>> {
  let files: string[];
  try {
    files = readdirSync(/*turbopackIgnore: true*/ BACKEND_DATA_DIR);
  } catch {
    return new Map();
  }
  const timings = files.filter((file) => TIMING.test(file));
  const steps = files.filter((file) => STEPS.test(file));
  const seconds = new Map<string, number>();
  if (timings.length > 0) {
    const rows = (await query(
      `SELECT regexp_extract(filename, 'timing_(.+)\\.parquet$', 1), sum(seconds)
       FROM read_parquet([${timings.map((_, i) => `$${i + 1}`).join(", ")}], filename = true)
       GROUP BY 1`,
      timings.map(inDir),
    )) as [string, number][];
    for (const [dataset, total] of rows) seconds.set(dataset, Number(total));
  }
  for (const file of steps) {
    const rate = STEPS.exec(file)![1];
    const rows = (await query(
      `SELECT stage, max(seconds) FROM read_parquet($1)
       WHERE exact AND stage LIKE 'BUDGET_%' GROUP BY stage`,
      [inDir(file)],
    )) as [string, number][];
    for (const [stage, total] of rows) {
      const dataset = `${stage}_${rate}pct`;
      if (!seconds.has(dataset)) seconds.set(dataset, Number(total));
    }
  }
  return seconds;
}
