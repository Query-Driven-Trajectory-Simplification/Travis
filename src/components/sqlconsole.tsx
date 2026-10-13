"use client";

import { useEffect, useState } from "react";
import { getDb } from "@/lib/duckdb";
import { Textarea } from "@/components/ui/textarea";
import { Table } from "@/components/ui/table";

const MAX_ROWS = 1000; // vi viser højst så mange rækker, uanset query

const EXAMPLES: { label: string; sql: string }[] = [
  {
    label: "kNN: nærmeste punkter",
    sql: `-- De 10 punkter tættest på et query-punkt (ret qlat/qlon)
WITH q AS (SELECT 39.9842 AS qlat, 116.3184 AS qlon)
SELECT trajectory_id, t, lat, lon,
       2 * 6371000 * asin(sqrt(
         pow(sin(radians(lat - qlat) / 2), 2) +
         cos(radians(qlat)) * cos(radians(lat)) * pow(sin(radians(lon - qlon) / 2), 2)
       )) AS afstand_m
FROM geolife, q
ORDER BY afstand_m
LIMIT 10`,
  },
  {
    label: "kNN: nærmeste trajectories",
    sql: `-- De 10 trajectories der kommer tættest på et query-punkt
WITH q AS (SELECT 39.9842 AS qlat, 116.3184 AS qlon)
SELECT trajectory_id,
       min(2 * 6371000 * asin(sqrt(
         pow(sin(radians(lat - qlat) / 2), 2) +
         cos(radians(qlat)) * cos(radians(lat)) * pow(sin(radians(lon - qlon) / 2), 2)
       ))) AS afstand_m,
       count(*) AS punkter
FROM geolife, q
GROUP BY trajectory_id
ORDER BY afstand_m
LIMIT 10`,
  },
  {
    label: "kNN: i tidsvindue",
    sql: `-- Samme som ovenfor, men kun punkter inden for et tidsinterval
WITH q AS (SELECT 39.9842 AS qlat, 116.3184 AS qlon)
SELECT trajectory_id,
       min(2 * 6371000 * asin(sqrt(
         pow(sin(radians(lat - qlat) / 2), 2) +
         cos(radians(qlat)) * cos(radians(lat)) * pow(sin(radians(lon - qlon) / 2), 2)
       ))) AS afstand_m
FROM geolife, q
WHERE t BETWEEN TIMESTAMP '2008-10-23 00:00:00' AND TIMESTAMP '2008-10-24 00:00:00'
GROUP BY trajectory_id
ORDER BY afstand_m
LIMIT 10`,
  },
  {
    label: "kNN: lignende trajectories",
    sql: `-- De 10 trajectories der ligner en query-trajectory mest.
-- Mål: for hvert (udtyndet) punkt på query-trajectorien findes afstanden
-- til kandidatens nærmeste punkt; gennemsnit og maks (Hausdorff, envejs).
WITH qid AS (SELECT min(trajectory_id) AS id FROM geolife),  -- ret til et bestemt id
qall AS (
  SELECT lat, lon, row_number() OVER (ORDER BY t) AS rn, count(*) OVER () AS n
  FROM geolife, qid WHERE trajectory_id = qid.id
),
qpts AS (  -- ca. 30 punkter fra query-trajectorien
  SELECT lat AS qlat, lon AS qlon, rn FROM qall
  WHERE (rn - 1) % greatest(n // 30, 1) = 0
),
box AS (  -- kandidater skal ligge inden for ca. 1 km af query-trajectorien
  SELECT min(qlat) - 0.01 AS lat0, max(qlat) + 0.01 AS lat1,
         min(qlon) - 0.01 AS lon0, max(qlon) + 0.01 AS lon1
  FROM qpts
),
cand AS (
  SELECT trajectory_id, lat, lon FROM geolife, box, qid
  WHERE lat BETWEEN lat0 AND lat1 AND lon BETWEEN lon0 AND lon1
    AND trajectory_id <> qid.id
),
per_q AS (
  SELECT c.trajectory_id, q.rn,
         min(2 * 6371000 * asin(sqrt(
           pow(sin(radians(c.lat - q.qlat) / 2), 2) +
           cos(radians(q.qlat)) * cos(radians(c.lat)) * pow(sin(radians(c.lon - q.qlon) / 2), 2)
         ))) AS d
  FROM cand c, qpts q
  GROUP BY c.trajectory_id, q.rn
)
SELECT trajectory_id, avg(d) AS gns_afstand_m, max(d) AS maks_afstand_m
FROM per_q
GROUP BY trajectory_id
ORDER BY gns_afstand_m
LIMIT 10`,
  },
];

type Result = {
  columns: { name: string; type: string }[];
  rows: Record<string, unknown>[];
  truncated: boolean;
  ms: number;
};

function formatCell(value: unknown, type: string): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number" && /^(Timestamp|Date)/.test(type)) {
    return new Date(value).toISOString().replace("T", " ").replace(".000Z", "");
  }
  if (typeof value === "number" && !Number.isInteger(value))
    return value.toFixed(6);
  return String(value);
}

export function SqlConsole() {
  const [sql, setSql] = useState(EXAMPLES[0].sql);
  const [status, setStatus] = useState<"loading" | "ready" | "running">(
    "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  // Start DuckDB når komponenten vises
  useEffect(() => {
    getDb()
      .then(() => setStatus("ready"))
      .catch((e) => {
        setError(
          `Kunne ikke starte DuckDB: ${e instanceof Error ? e.message : String(e)}`,
        );
        setStatus("ready");
      });
  }, []);

  async function run(query: string) {
    if (!query.trim() || status === "running") return;
    setStatus("running");
    setError(null);
    const start = performance.now();
    try {
      const db = await getDb();
      const conn = await db.connect();
      try {
        // send() streamer resultatet, så en "SELECT *" uden LIMIT ikke
        // hiver 25 mio. rækker ind i browseren.
        const reader = await conn.send(query);
        let columns: Result["columns"] = [];
        const rows: Record<string, unknown>[] = [];
        let truncated = false;
        for await (const batch of reader) {
          if (columns.length === 0) {
            columns = batch.schema.fields.map((f) => ({
              name: f.name,
              type: String(f.type),
            }));
          }
          for (const row of batch.toArray()) {
            if (rows.length >= MAX_ROWS) {
              truncated = true;
              break;
            }
            rows.push(row.toJSON());
          }
          if (truncated) break;
        }
        if (truncated) await conn.cancelSent();
        setResult({ columns, rows, truncated, ms: performance.now() - start });
      } finally {
        await conn.close();
      }
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStatus("ready");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            onClick={() => setSql(ex.sql)}
            className="rounded-md border px-2.5 py-1 text-xs hover:bg-muted"
          >
            {ex.label}
          </button>
        ))}
      </div>

      <Textarea
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            run(sql);
          }
        }}
        spellCheck={false}
        rows={7}
        aria-label="SQL-query"
        className="w-full rounded-md border bg-background p-3 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => run(sql)}
          disabled={status !== "ready"}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {status === "loading"
            ? "Starter DuckDB…"
            : status === "running"
              ? "Kører…"
              : "Kør"}
        </button>
        <span className="text-xs text-muted-foreground">
          Ctrl+Enter kører. Tabellen hedder{" "}
          <code className="font-mono">geolife</code> (user_id, traj_id, ts, lat,
          lon, alt_ft).
        </span>
      </div>

      {error && (
        <pre className="whitespace-pre-wrap rounded-md border border-destructive/50 bg-destructive/10 p-3 font-mono text-xs text-destructive">
          {error}
        </pre>
      )}

      {result && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">
            {result.truncated
              ? `Viser de første ${MAX_ROWS} rækker`
              : `${result.rows.length} ${result.rows.length === 1 ? "række" : "rækker"}`}{" "}
            · {result.ms.toFixed(0)} ms
          </p>
          {result.rows.length > 0 && (
            <div className="max-h-[28rem] overflow-auto rounded-md border">
              <Table className="w-full border-collapse text-left font-mono text-xs">
                <thead className="sticky top-0 bg-muted">
                  <tr>
                    {result.columns.map((c) => (
                      <th
                        key={c.name}
                        className="whitespace-nowrap px-3 py-2 font-semibold"
                      >
                        {c.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, i) => (
                    <tr key={i} className="border-t">
                      {result.columns.map((c) => (
                        <td
                          key={c.name}
                          className="whitespace-nowrap px-3 py-1.5"
                        >
                          {formatCell(row[c.name], c.type)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
