import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import { readdir } from "fs/promises";
import path from "node:path";
import { DATASET } from "./mlsimp";

// The app's data: public/data/parquet/<DATASET>/*.parquet, columns trajectory_id, t, lat, lon.
// Rows must be in recording order (the backend writes them in .plt file order): points are
// ordered by file_row_number, since GeoLife has many points in the same second.
const DIR = path.join(process.cwd(), "public", "data", "parquet", DATASET);

export const parquetFile = (name: string) => path.join(DIR, `${name}.parquet`);

let connection: Promise<DuckDBConnection> | null = null;

export async function query(sql: string, values: (string | number)[]) {
  connection ??= DuckDBInstance.create().then((db) => db.connect());
  return (await (await connection).runAndReadAll(sql, values)).getRowsJS();
}

// The folder's compression rates (every <rate>.parquet besides original.parquet),
// smallest first
export async function listRates(): Promise<string[]> {
  const files = await readdir(DIR).catch((error) => {
    throw new Error(`Could not read ${DIR}. Put the .parquet files there.`, {
      cause: error,
    });
  });
  return files
    .filter((file) => file.endsWith(".parquet"))
    .map((file) => file.slice(0, -".parquet".length))
    .filter((name) => name !== "original" && !Number.isNaN(Number(name)))
    .sort((a, b) => Number(a) - Number(b));
}
