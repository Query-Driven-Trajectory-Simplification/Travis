import * as duckdb from "@duckdb/duckdb-wasm";

// Filen ligger i public/data/geolife_points.parquet
const PARQUET_PATH = "/data/geolife_points.parquet";

let dbPromise: Promise<duckdb.AsyncDuckDB> | null = null;

async function init(): Promise<duckdb.AsyncDuckDB> {
  const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles());
  const workerUrl = URL.createObjectURL(
    new Blob([`importScripts("${bundle.mainWorker}");`], {
      type: "text/javascript",
    }),
  );
  const db = new duckdb.AsyncDuckDB(
    new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING),
    new Worker(workerUrl),
  );
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  URL.revokeObjectURL(workerUrl);

  // Gør Parquet-filen tilgængelig som tabellen "geolife"
  const url = new URL(PARQUET_PATH, window.location.origin).href;
  const conn = await db.connect();
  await conn.query(
    `CREATE OR REPLACE VIEW geolife AS SELECT * FROM read_parquet('${url}')`,
  );
  await conn.close();
  return db;
}

/** Starter DuckDB én gang og genbruger instansen. Kald kun i browseren. */
export function getDb(): Promise<duckdb.AsyncDuckDB> {
  if (!dbPromise) {
    dbPromise = init().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}
