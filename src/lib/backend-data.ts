import { readdirSync } from "node:fs";
import path from "node:path";
import { compareMethods, SIMPLIFIED, splitDataset } from "./dataset";

export const BACKEND_DATA_DIR =
  process.env.BACKEND_DATA_DIR ??
  path.join(process.cwd(), "public", "data", "backend");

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
        compareMethods(x.method, y.method) ||
        Number(x.rate) - Number(y.rate) ||
        // The default alpha of 1 first
        Number(y.alpha) - Number(x.alpha)
      );
    });
}
