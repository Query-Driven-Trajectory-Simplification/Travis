import { readFile } from "node:fs/promises";
import { backendDataFile } from "./backend-data";
import {
  activeAnalysis,
  type TrajectoryDataset,
  type TrajectoryRow,
  type View,
} from "./dataset";
import { parquetFile, query } from "./parquet";
import { WEEK, weekOf } from "./queries";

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
  averageKept: number;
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
    ).then((result) => {
      const rows: TrajectoryRow[] = [];
      for (const [id, points, start, end, bbox, seconds, startTime] of result) {
        if (typeof id !== "number" || id < 0 || !Number.isInteger(id)) {
          throw new Error(`${name}.parquet: invalid trajectory id ${id}`);
        }
        rows[id] = {
          id,
          points,
          start,
          end,
          bbox,
          seconds,
          startTime,
        } as TrajectoryRow;
      }
      return rows;
    });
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

const tableFile = (view: View) => view.trajectoryDataset;

async function loadRows(view: View): Promise<SummaryRow[]> {
  const [rows, originals] = await Promise.all([
    loadAllSummaries(tableFile(view)),
    loadAllSummaries("original"),
  ]);
  return rows.filter(Boolean).map((row) => ({
    ...row,
    originalPoints: originals[row.id].points,
  }));
}

export type VersionStats = {
  version: TrajectoryDataset;
  trajectories: number;
  points: number;
  originalPoints: number;
  originalTrajectories: number;
};

const sumPoints = (rows: TrajectoryRow[]) =>
  rows.reduce((sum, row) => sum + row.points, 0);

export async function getStats(view: View): Promise<VersionStats[]> {
  const originals = await loadAllSummaries("original");
  const rows = await loadAllSummaries(view.trajectoryDataset);
  return [
    {
      version: view.trajectoryDataset,
      trajectories: rows.filter(Boolean).length,
      points: sumPoints(rows),
      originalPoints: rows.reduce(
        (sum, row) => sum + (originals[row.id]?.points ?? 0),
        0,
      ),
      originalTrajectories: originals.filter(Boolean).length,
    },
  ];
}

export async function getSummary(
  view: View,
  id: number,
): Promise<TrajectoryRow | null> {
  const row = (await loadAllSummaries(tableFile(view)))[id];
  if (row) return row;
  return (await loadAllSummaries("original"))[id] ?? null;
}

export async function getTrajectoryIdsForWeek(
  view: View,
  week: number,
): Promise<number[]> {
  if (activeAnalysis(view) === "range") return rangeIdsForWeek(view, week);
  const rows = await loadAllSummaries(view.trajectoryDataset);
  return rows
    .filter(
      (row) =>
        row &&
        row.startTime < week + WEEK &&
        row.startTime + row.seconds >= week,
    )
    .map((row) => row.id);
}

async function rangeIdsForWeek(view: View, week: number): Promise<number[]> {
  const readJson = async <T>(name: string) =>
    JSON.parse(await readFile(backendDataFile(name), "utf8")) as T;
  const { features } =
    await readJson<GeoJSON.FeatureCollection>("range.geojson");
  const found =
    view.trajectoryDataset === "original"
      ? features.map((feature) => feature.properties?.ids as number[])
      : await readJson<number[][]>(`range_${view.trajectoryDataset}.json`);
  const ids = new Set<number>();
  features.forEach((feature, index) => {
    if (weekOf(feature.properties?.t_min as number) !== week) return;
    for (const id of found[index] ?? []) ids.add(id);
  });
  return [...ids].sort((a, b) => a - b);
}

export async function getSummaryPage(
  query: SummaryQuery,
): Promise<SummaryPage> {
  const all = await loadRows(query.view);
  const { sel, pageSize, q, sort, dir } = query;
  const pinned =
    sel === null ? null : (all.find((row) => row.id === sel) ?? null);

  const needle = q.trim();
  const matchesSearch = (row: SummaryRow) => String(row.id).startsWith(needle);
  const matches = all.filter((row) => row !== pinned && matchesSearch(row));

  const sign = dir === "asc" ? 1 : -1;
  matches.sort((a, b) => sign * compare[sort](a, b) || compare.id(a, b));

  const total = matches.length + (pinned && matchesSearch(pinned) ? 1 : 0);
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(Math.max(1, query.page), totalPages);
  const start = (page - 1) * pageSize;

  const kept = all.reduce((sum, row) => sum + row.points, 0);
  const original = all.reduce((sum, row) => sum + row.originalPoints, 0);

  return {
    ...query,
    page,
    pinned,
    averageKept: original === 0 ? 1 : kept / original,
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
