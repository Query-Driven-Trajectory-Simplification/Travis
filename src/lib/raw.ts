import path from "node:path";
import { parquetFile, query } from "./parquet";

// Raw GeoLife (bun run geolife:raw): one trajectory per .plt file
const RAW_FILE = path.join(
  process.cwd(),
  "public",
  "data",
  "parquet",
  "geolife_raw",
  "original.parquet",
);

let mapping: Promise<number[]> | null = null;

// Which raw trajectory (.plt file) each backend trajectory was cut from: the raw files
// that contain every one of its points. GeoLife has duplicate recordings, so some
// trajectories fit several files; the backend numbers its trajectories in file order,
// and a file's pieces are in time order without overlapping, which picks the right one.
export async function loadMapping(): Promise<number[]> {
  const rows = (await query(
    `WITH f AS (SELECT * FROM read_parquet($1)),
     sizes AS (
       SELECT trajectory_id AS id, count(*) AS n, min(t) AS t0, max(t) AS t1
       FROM f GROUP BY 1
     )
     SELECT id, list(raw_id ORDER BY raw_id), t0::DOUBLE, t1::DOUBLE FROM (
       SELECT f.trajectory_id AS id, r.trajectory_id AS raw_id, count(*) AS hit
       FROM f JOIN read_parquet($2) r ON r.t = f.t AND r.lat = f.lat AND r.lon = f.lon
       GROUP BY 1, 2
     ) JOIN sizes USING (id) WHERE hit >= n
     GROUP BY id, t0, t1 ORDER BY id`,
    [parquetFile("original"), RAW_FILE],
  )) as [number, number[], number, number][];

  const result: number[] = [];
  let prevRaw = -1;
  let prevEnd = -Infinity;
  for (const [id, candidates, start, end] of rows) {
    const raw =
      candidates.find(
        (c) => c > prevRaw || (c === prevRaw && start > prevEnd),
      ) ?? candidates[0];
    result[id] = raw;
    prevRaw = raw;
    prevEnd = end;
  }
  return result;
}

// The raw trajectory the backend's trajectory `id` came from; null without raw GeoLife
export async function getRawId(id: number): Promise<number | null> {
  mapping ??= loadMapping().catch(() => {
    mapping = null;
    return [];
  });
  return (await mapping)[id] ?? null;
}

// First and last point of raw trajectory `rawId`, for its start and end markers
export async function getRawEnds(rawId: number): Promise<number[][]> {
  const [[start, end]] = (await query(
    `SELECT arg_min([lon, lat], file_row_number), arg_max([lon, lat], file_row_number)
     FROM read_parquet($1, file_row_number = true) WHERE trajectory_id = $2`,
    [RAW_FILE, rawId],
  )) as number[][][];
  return [start, end];
}

// A stretch of a raw file: kept by a backend trajectory (its id), or dropped (null)
export type RawPiece = { id: number | null; coordinates: number[][] };

// Raw file `rawId` cut into stretches by which backend trajectory kept them. A stretch
// is kept when both its ends are points of the same backend trajectory, so the links
// across the backend's splits count as dropped.
// REVERT: raw-pieces (see raw-pieces-note.md)
export async function getRawPieces(rawId: number): Promise<RawPiece[]> {
  mapping ??= loadMapping();
  const ids = (await mapping).flatMap((r, id) => (r === rawId ? [id] : []));
  const points = (await query(
    `SELECT r.lon, r.lat, b.trajectory_id
     FROM read_parquet($1, file_row_number = true) r
     LEFT JOIN (SELECT * FROM read_parquet($2) WHERE trajectory_id BETWEEN $3 AND $4) b
       ON b.t = r.t AND b.lat = r.lat AND b.lon = r.lon
     WHERE r.trajectory_id = $5 ORDER BY r.file_row_number`,
    // The mapping follows file order, so a file's backend ids are consecutive
    [RAW_FILE, parquetFile("original"), ids[0] ?? -1, ids.at(-1) ?? -1, rawId],
  )) as [number, number, number | null][];

  const pieces: RawPiece[] = [];
  for (let i = 1; i < points.length; i++) {
    const [lon0, lat0, a] = points[i - 1];
    const [lon1, lat1, b] = points[i];
    const id = a !== null && a === b ? a : null;
    const last = pieces.at(-1);
    if (last && last.id === id) last.coordinates.push([lon1, lat1]);
    else
      pieces.push({
        id,
        coordinates: [
          [lon0, lat0],
          [lon1, lat1],
        ],
      });
  }
  return pieces;
}
