import { stat } from "node:fs/promises";
import type { Retention, TrajectoryDataset } from "./dataset";
import { parquetFile, query } from "./parquet";
import { loadAllSummaries } from "./summaries";

let cached: { key: string; value: Promise<Retention> } | null = null;

const versionOf = async (datasets: TrajectoryDataset[]) =>
  (
    await Promise.all(
      datasets.map((dataset) =>
        stat(parquetFile(dataset)).then(
          (info) => `${dataset}:${info.mtimeMs}`,
          () => dataset,
        ),
      ),
    )
  ).join("|");

async function load(datasets: TrajectoryDataset[]): Promise<Retention> {
  if (datasets.length === 0) return {};
  const [originals, reference, counts] = await Promise.all([
    loadAllSummaries("original"),
    loadAllSummaries(datasets[0]),
    Promise.all(
      datasets.map(async (dataset) => {
        const [[count]] = (await query(
          `SELECT count(*)::BIGINT FROM read_parquet($1)`,
          [parquetFile(dataset)],
        )) as [[bigint]][];
        return Number(count);
      }),
    ),
  ]);
  const total = reference.reduce(
    (sum, row) => sum + (originals[row.id]?.points ?? 0),
    0,
  );
  if (total === 0) return {};
  return Object.fromEntries(
    datasets.map((dataset, index) => [dataset, counts[index] / total]),
  );
}

export async function getRetention(
  datasets: TrajectoryDataset[],
  stale: TrajectoryDataset[],
): Promise<Retention> {
  const fresh = datasets.filter((dataset) => !stale.includes(dataset));
  const key = await versionOf(fresh);
  if (cached?.key !== key) {
    const value = load(fresh);
    value.catch(() => {
      cached = null;
    });
    cached = { key, value };
  }
  return cached.value;
}
