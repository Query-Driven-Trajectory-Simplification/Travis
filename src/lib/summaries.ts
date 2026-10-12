import { readFile } from "fs/promises";
import { mlsimpSummaryFile } from "./build-files";
import {
  fileName,
  shownDatasets,
  tableDataset,
  type Dataset,
  type MlsimpRow,
  type MlsimpView,
} from "./mlsimp";

export const SORT_KEYS = ["id", "points", "kept", "seconds"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDir = "asc" | "desc";

export type SummaryQuery = {
  view: MlsimpView;
  sel: number | null;
  page: number;
  pageSize: number;
  q: string;
  sort: SortKey;
  dir: SortDir;
};

// A table row: the trajectory in the chosen file, and how many points its original has
export type SummaryRow = MlsimpRow & { originalPoints: number };

export type SummaryPage = SummaryQuery & {
  // The selected trajectory, shown above the list whatever the sort, page or search
  pinned: SummaryRow | null;
  rows: SummaryRow[];
  total: number;
  totalPages: number;
};

const cache = new Map<string, MlsimpRow[]>();

// Loads one file's precomputed summaries once and keeps them in memory
async function loadAllSummaries(name: string): Promise<MlsimpRow[]> {
  const cached = cache.get(name);
  if (cached) return cached;
  const file = mlsimpSummaryFile(name);
  try {
    const rows = JSON.parse(await readFile(file, "utf8")) as MlsimpRow[];
    cache.set(name, rows);
    return rows;
  } catch (error) {
    throw new Error(`Could not read ${file}. Run \`bun run mlsimp:build\` first.`, {
      cause: error,
    });
  }
}

// Share of the original's points that the simplification kept (1 for the original)
export const keptShare = (row: SummaryRow) => row.points / row.originalPoints;

const compare: Record<SortKey, (a: SummaryRow, b: SummaryRow) => number> = {
  id: (a, b) => a.id - b.id,
  points: (a, b) => a.points - b.points,
  kept: (a, b) => keptShare(a) - keptShare(b),
  seconds: (a, b) => a.seconds - b.seconds,
};

// The table's file (see tableDataset)
const tableFile = (view: MlsimpView) => fileName(tableDataset(view), view.rate);

// The table file's rows, each with its original's point count
async function loadRows(view: MlsimpView): Promise<SummaryRow[]> {
  const [rows, originals] = await Promise.all([
    loadAllSummaries(tableFile(view)),
    loadAllSummaries("original"),
  ]);
  return rows.map((row) => ({ ...row, originalPoints: originals[row.id].points }));
}

// Totals for one file on the map, against the original's point count
export type DatasetStats = {
  dataset: Dataset;
  trajectories: number;
  points: number;
  originalPoints: number;
};

const sumPoints = (rows: MlsimpRow[]) => rows.reduce((sum, row) => sum + row.points, 0);

// One entry per dataset on the map (the original when nothing is shown). Whole files,
// so searching the table doesn't change them
export async function getStats(view: MlsimpView): Promise<DatasetStats[]> {
  const datasets = shownDatasets(view);
  const originalPoints = sumPoints(await loadAllSummaries("original"));
  return Promise.all(
    (datasets.length > 0 ? datasets : (["original"] as const)).map(async (dataset) => {
      const rows = await loadAllSummaries(fileName(dataset, view.rate));
      return { dataset, trajectories: rows.length, points: sumPoints(rows), originalPoints };
    }),
  );
}

export async function getSummary(view: MlsimpView, id: number): Promise<MlsimpRow | null> {
  return (await loadAllSummaries(tableFile(view)))[id] ?? null;
}

export async function getSummaryPage(query: SummaryQuery): Promise<SummaryPage> {
  const all = await loadRows(query.view);
  const { sel, pageSize, q, sort, dir } = query;
  const pinned = sel === null ? null : (all[sel] ?? null);

  // Prefix match, so "12" finds 12, 120–129 and 1200–1299. The pinned row is left out,
  // so it doesn't show twice.
  const needle = q.trim();
  const matches = all.filter(
    (row) => row !== pinned && (!needle || String(row.id).startsWith(needle)),
  );

  // Ties fall back to id order so the result is stable
  const sign = dir === "asc" ? 1 : -1;
  matches.sort((a, b) => sign * compare[sort](a, b) || compare.id(a, b));

  // The count includes the pinned row when it matches the search, so selecting a
  // trajectory doesn't change "of 2000"
  const pinnedMatches = pinned !== null && (!needle || String(pinned.id).startsWith(needle));
  const total = matches.length + (pinnedMatches ? 1 : 0);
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

// Turns raw URL parameters into a valid query; anything unusable falls back to a default
export function parseSummaryParams(params: {
  page?: string;
  q?: string;
  sort?: string;
  dir?: string;
}): Omit<SummaryQuery, "view" | "sel" | "pageSize"> {
  return {
    // getSummaryPage clamps the range; this only guards against non-numbers
    page: Math.floor(Number(params.page)) || 1,
    q: params.q ?? "",
    sort: SORT_KEYS.includes(params.sort as SortKey) ? (params.sort as SortKey) : "id",
    dir: params.dir === "desc" ? "desc" : "asc",
  };
}

// ?sel=12 -> 12; anything that isn't a whole number means no selection
export function parseSel(sel: string | undefined): number | null {
  if (sel === undefined || !/^\d+$/.test(sel)) return null;
  return Number(sel);
}
