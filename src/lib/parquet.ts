import { DuckDBInstance, type DuckDBConnection } from "@duckdb/node-api";
import path from "node:path";
import { DATASET } from "./dataset";

const dir = (folder: string) =>
  path.join(process.cwd(), "public", "data", "parquet", folder);
export const parquetFile = (name: string, folder = DATASET) => {
  if (name === "original" && folder === DATASET) {
    return (
      process.env.BACKEND_ORIGINAL_PARQUET ??
      path.join(dir(folder), "original.parquet")
    );
  }
  return path.join(dir(folder), `${name}.parquet`);
};

let connection: Promise<DuckDBConnection> | null = null;

export async function query(sql: string, values: (string | number)[]) {
  connection ??= DuckDBInstance.create().then((db) => db.connect());
  return (await (await connection).runAndReadAll(sql, values)).getRowsJS();
}
