import {
  fileName,
  shownVersions,
  tableVersion,
  type Version,
  type TrajectoryRow,
  type View,
} from "./dataset";
import { parquetFile, query } from "./parquet";

export const SORT_KEYS = ["id", "points", "kept", "seconds"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = "asc" | "desc";

export type SummaryQuery = {
  view: View;
  sel: number | null;
  page: number;
  pageSize: number;
  q: string;
  sort: SortKey;
  dir: SortDir;
};

export type SummaryRow = TrajectoryRow & { originalPoints: number };

export type SummaryPage = SummaryQuery & {
  pinned: SummaryRow | null;
  rows: SummaryRow[];
  total: number;
  totalPages: number;
};

const cache = new Map<string, Promise<TrajectoryRow[]>>();

export function loadAllSummaries(name: string): Promise<TrajectoryRow[]> {
  if (!cache.has(name)) {
    const rows = query(
      `SELECT trajectory_id, count(*)::INTEGER,
         arg_min([lon, lat], file_row_number), arg_max([lon, lat], file_row_number),
         [min(lon), min(lat), max(lon), max(lat)],
         (max(t) - min(t))::INTEGER, min(t)::DOUBLE
       FROM read_parquet($1, file_row_number = true)
       GROUP BY trajectory_id ORDER BY trajectory_id`,
      [parquetFile(name)],
    ).then((result) =>
      result.map(([id, points, start, end, bbox, seconds, startTime], i) => {
        if (id !== i)
          throw new Error(
            `${name}.parquet: expected trajectory ${i}, got ${id}`,
          );
        return {
          id,
          points,
          start,
          end,
          bbox,
          seconds,
          startTime,
        } as TrajectoryRow;
      }),
    );
    rows.catch(() => cache.delete(name));
    cache.set(name, rows);
  }
  return cache.get(name)!;
}

export const keptShare = (row: SummaryRow) => row.points / row.originalPoints;

const compare: Record<SortKey, (a: SummaryRow, b: SummaryRow) => number> = {
  id: (a, b) => a.id - b.id,
  points: (a, b) => a.points - b.points,
  kept: (a, b) => keptShare(a) - keptShare(b),
  seconds: (a, b) => a.seconds - b.seconds,
};

const tableFile = (view: View) => fileName(tableVersion(view), view.rate);

async function loadRows(view: View): Promise<SummaryRow[]> {
  const [rows, originals] = await Promise.all([
    loadAllSummaries(tableFile(view)),
    loadAllSummaries("original"),
  ]);
  return rows.map((row) => ({
    ...row,
    originalPoints: originals[row.id].points,
  }));
}

export type VersionStats = {
  version: Version;
  trajectories: number;
  points: number;
  originalPoints: number;
};

const sumPoints = (rows: TrajectoryRow[]) =>
  rows.reduce((sum, row) => sum + row.points, 0);

export async function getStats(view: View): Promise<VersionStats[]> {
  const versions = shownVersions(view);
  const originalPoints = sumPoints(await loadAllSummaries("original"));
  return Promise.all(
    (versions.length > 0 ? versions : (["original"] as const)).map(
      async (version) => {
        const rows = await loadAllSummaries(fileName(version, view.rate));
        return {
          version,
          trajectories: rows.length,
          points: sumPoints(rows),
          originalPoints,
        };
      },
    ),
  );
}

export async function getSummary(
  view: View,
  id: number,
): Promise<TrajectoryRow | null> {
  return (await loadAllSummaries(tableFile(view)))[id] ?? null;
}

export async function getSummaryPage(
  query: SummaryQuery,
): Promise<SummaryPage> {
  const all = await loadRows(query.view);
  const { sel, pageSize, q, sort, dir } = query;
  const pinned = sel === null ? null : (all[sel] ?? null);

  const needle = q.trim();
  const matchesSearch = (row: SummaryRow) => String(row.id).startsWith(needle);
  const matches = all.filter((row) => row !== pinned && matchesSearch(row));

  const sign = dir === "asc" ? 1 : -1;
  matches.sort((a, b) => sign * compare[sort](a, b) || compare.id(a, b));

  const total = matches.length + (pinned && matchesSearch(pinned) ? 1 : 0);
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(Math.max(1, query.page), totalPages);
  const start = (page - 1) * pageSize;

  return {
    ...query,
    page,
    pinned,
    rows: matches.slice(start, start + pageSize),
    total,
    totalPages,
  };
}

export function parseSummaryParams(params: {
  page?: string;
  q?: string;
  sort?: string;
  dir?: string;
}): Omit<SummaryQuery, "view" | "sel" | "pageSize"> {
  return {
    page: Math.floor(Number(params.page)) || 1,
    q: params.q ?? "",
    sort: SORT_KEYS.includes(params.sort as SortKey)
      ? (params.sort as SortKey)
      : "id",
    dir: params.dir === "desc" ? "desc" : "asc",
  };
}

export function parseSel(sel: string | undefined): number | null {
  if (sel === undefined || !/^\d+$/.test(sel)) return null;
  return Number(sel);
}
