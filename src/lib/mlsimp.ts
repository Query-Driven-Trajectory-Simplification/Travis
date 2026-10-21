import type { PrintSet } from "./backend-print";
import { formatNumber } from "./utils";

export type LngLat = [lon: number, lat: number];

// The folder the app shows: public/data/parquet/<DATASET>/ holds original.parquet plus
// one <rate>.parquet per compression rate (e.g. 0.0025.parquet), and
// `bun run parquet:build <DATASET>` tiles them to public/tiles/<DATASET>/.
// Trajectory id i is the same trajectory in every file.
export const DATASET = "geolife";

// A compression rate: its file name without .parquet, e.g. "0.0025". null when the
// folder only has the original.
export type MlsimpRate = string | null;

// Raw GeoLife before the backend's filtering, for comparison (bun run geolife:raw).
// Drawn under everything, and not part of the table or selection: its ids are .plt
// files, not the backend's trajectories.
export const RAW_TILES = "pmtiles:///tiles/geolife_raw/original.pmtiles";

// A set of files the map can draw: the compressed file at the chosen rate, or the original
export type Dataset = "data" | "original";

// What the map shows: whether the simplification is drawn, at which rate, whether the
// original and the raw GeoLife are drawn alongside it, whether the background map
// is drawn under it, and whether the backend's heatmap and range queries are drawn, from
// which of its sets and for which week (all when null) (see backend-print.ts)
export type MlsimpView = {
  show: boolean;
  rate: MlsimpRate;
  original: boolean;
  raw: boolean;
  basemap: boolean;
  heatmap: boolean;
  boxes: boolean;
  printSet: PrintSet;
  week: number | null;
};

// The datasets on the map: the simplification if shown, plus the original when it's
// turned on. Without a compressed file there's only the original, on unless turned off.
export const shownDatasets = ({
  show,
  rate,
  original,
}: MlsimpView): Dataset[] =>
  rate === null
    ? original
      ? ["original"]
      : []
    : [
        ...(show ? (["data"] as const) : []),
        ...(original ? (["original"] as const) : []),
      ];

// The table lists one file: the simplification, or the original when it's hidden
export const tableDataset = (view: MlsimpView): Dataset =>
  shownDatasets(view)[0] ?? "original";

// "0.0025" -> "0.25%"
export const formatRate = (rate: MlsimpRate) =>
  rate === null ? "original only" : `${formatNumber(Number(rate) * 100, 2)}%`;

// File name without extension: <name>.parquet and <name>.pmtiles. Without a rate the
// compressed dataset falls back to the original (it's never shown then, see shownDatasets).
export const fileName = (dataset: Dataset, rate: MlsimpRate) =>
  dataset === "original" || rate === null ? "original" : rate;
export const tilesUrl = (dataset: Dataset, rate: MlsimpRate) =>
  `pmtiles:///tiles/${DATASET}/${fileName(dataset, rate)}.pmtiles`;

// One row per trajectory (see summaries.ts)
export type MlsimpRow = {
  id: number;
  points: number;
  start: LngLat;
  end: LngLat;
  bbox: [west: number, south: number, east: number, north: number];
  seconds: number;
};

// URL parameters (?v=0&cr=0.004; og=1 adds the original, or og=0 hides it when there are
// no compressed files; raw=1 adds the raw GeoLife; bg=0 hides the background map; hm=1 and bq=1 add the
// backend's heatmap and range queries, ps=test shows the backend's test set rather than
// its training set, and wk=<week index> narrows both to one week); anything unknown falls back to the default. `rates` are the folder's rates
// (see listRates), smallest first.
export function parseView(
  params: {
    v?: string;
    cr?: string;
    og?: string;
    raw?: string;
    bg?: string;
    hm?: string;
    bq?: string;
    ps?: string;
    wk?: string;
  },
  rates: string[],
): MlsimpView {
  const rate = rates.find((r) => r === params.cr) ?? rates[0] ?? null;
  return {
    show: params.v !== "0",
    rate,
    original: rate === null ? params.og !== "0" : params.og === "1",
    raw: params.raw === "1",
    basemap: params.bg !== "0",
    heatmap: params.hm === "1",
    boxes: params.bq === "1",
    printSet: params.ps === "test" ? "test" : "training",
    week: parseIndex(params.wk),
  };
}

// A whole number from the URL, or null when it's missing or anything else
const parseIndex = (param: string | undefined) =>
  param !== undefined && /^\d+$/.test(param) ? Number(param) : null;

// Writes the view into URL parameters, leaving out defaults
export function setViewParams(
  params: URLSearchParams,
  {
    show,
    rate,
    original,
    raw,
    basemap,
    heatmap,
    boxes,
    printSet,
    week,
  }: MlsimpView,
) {
  if (!show) params.set("v", "0");
  else params.delete("v");
  if (rate !== null) params.set("cr", rate);
  else params.delete("cr");
  // Without compressed files the original is on by default, so only "off" is written
  if (rate === null) {
    if (original) params.delete("og");
    else params.set("og", "0");
  } else if (original) params.set("og", "1");
  else params.delete("og");
  if (raw) params.set("raw", "1");
  else params.delete("raw");
  if (!basemap) params.set("bg", "0");
  else params.delete("bg");
  if (heatmap) params.set("hm", "1");
  else params.delete("hm");
  if (boxes) params.set("bq", "1");
  else params.delete("bq");
  if (printSet === "test") params.set("ps", "test");
  else params.delete("ps");
  if (week !== null) params.set("wk", String(week));
  else params.delete("wk");
}
