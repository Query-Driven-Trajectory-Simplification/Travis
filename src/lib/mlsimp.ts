import type { PrintSet } from "./backend-print";
import { formatNumber } from "./utils";

export type LngLat = [lon: number, lat: number];

export const DATASET = "geolife";

export type MlsimpRate = string | null;

export const RAW_TILES = "pmtiles:///tiles/geolife_raw/original.pmtiles";

export type Dataset = "data" | "original";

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

export const tableDataset = (view: MlsimpView): Dataset =>
  shownDatasets(view)[0] ?? "original";

export const formatRate = (rate: MlsimpRate) =>
  rate === null ? "original only" : `${formatNumber(Number(rate) * 100, 2)}%`;

export const fileName = (dataset: Dataset, rate: MlsimpRate) =>
  dataset === "original" || rate === null ? "original" : rate;
export const tilesUrl = (dataset: Dataset, rate: MlsimpRate) =>
  `pmtiles:///tiles/${DATASET}/${fileName(dataset, rate)}.pmtiles`;

export type MlsimpRow = {
  id: number;
  points: number;
  start: LngLat;
  end: LngLat;
  bbox: [west: number, south: number, east: number, north: number];
  seconds: number;
};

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

const parseIndex = (param: string | undefined) =>
  param !== undefined && /^\d+$/.test(param) ? Number(param) : null;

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
