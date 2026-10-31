import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import { readdir } from "fs/promises";
import path from "node:path";
import { DATASET } from "./dataset";

const dir = (folder: string) =>
  path.join(process.cwd(), "public", "data", "parquet", folder);
const DIR = dir(DATASET);

export const parquetFile = (name: string, folder = DATASET) =>
  path.join(dir(folder), `${name}.parquet`);

let connection: Promise<DuckDBConnection> | null = null;

export async function query(sql: string, values: (string | number)[]) {
  connection ??= DuckDBInstance.create().then((db) => db.connect());
  return (await (await connection).runAndReadAll(sql, values)).getRowsJS();
}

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
