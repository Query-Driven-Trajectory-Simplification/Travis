import { formatNumber } from "./utils";

export type LngLat = [lon: number, lat: number];

export const DATASET = process.env.NEXT_PUBLIC_DATASET ?? "geolife";

export type Rate = string | null;

export const RAW_DATASET = `${DATASET}_raw`;
export const RAW_TILES = `pmtiles:///tiles/${RAW_DATASET}/original.pmtiles`;

export type Version = "data" | "original";

export type View = {
  show: boolean;
  rate: Rate;
  original: boolean;
  raw: boolean;
  basemap: boolean;
  queryHeatmap: boolean;
  queryHeatmapWeek: number | null;
  queryRange: boolean;
  queryRangeWeek: number | null;
  queryKnn: boolean;
  // null = the first query, "all" = one dot per query
  knnQuery: number | "all" | null;
  panelCompression: boolean;
  panelStats: boolean;
  panelTrajectories: boolean;
};

export const shownVersions = ({ show, rate, original }: View): Version[] =>
  rate === null
    ? original
      ? ["original"]
      : []
    : [
        ...(show ? (["data"] as const) : []),
        ...(original ? (["original"] as const) : []),
      ];

export const tableVersion = (view: View): Version =>
  shownVersions(view)[0] ?? "original";

export const formatRate = (rate: Rate) =>
  rate === null ? "original only" : `${formatNumber(Number(rate) * 100, 2)}%`;

export const fileName = (version: Version, rate: Rate) =>
  version === "original" || rate === null ? "original" : rate;
export const tilesUrl = (version: Version, rate: Rate) =>
  `pmtiles:///tiles/${DATASET}/${fileName(version, rate)}.pmtiles`;

export type TrajectoryRow = {
  id: number;
  points: number;
  start: LngLat;
  end: LngLat;
  bbox: [west: number, south: number, east: number, north: number];
  seconds: number;
  startTime: number;
};

export function parseView(
  params: {
    v?: string;
    cr?: string;
    og?: string;
    raw?: string;
    bg?: string;
    qh?: string;
    qhw?: string;
    qr?: string;
    qrw?: string;
    qk?: string;
    qkq?: string;
    pc?: string;
    ps?: string;
    pt?: string;
  },
  rates: string[],
): View {
  const rate = rates.find((r) => r === params.cr) ?? rates[0] ?? null;
  return {
    show: params.v !== "0",
    rate,
    original: rate === null ? params.og !== "0" : params.og === "1",
    raw: params.raw === "1",
    basemap: params.bg !== "0",
    queryHeatmap: params.qh === "1",
    queryHeatmapWeek: parseIndex(params.qhw),
    queryRange: params.qr === "1",
    queryRangeWeek: parseIndex(params.qrw),
    queryKnn: params.qk === "1",
    knnQuery: params.qkq === "all" ? "all" : parseIndex(params.qkq),
    panelCompression: params.pc === "1",
    panelStats: params.ps === "1",
    panelTrajectories: params.pt === "1",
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
    queryHeatmap,
    queryHeatmapWeek,
    queryRange,
    queryRangeWeek,
    queryKnn,
    knnQuery,
    panelCompression,
    panelStats,
    panelTrajectories,
  }: View,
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
  if (queryHeatmap) params.set("qh", "1");
  else params.delete("qh");
  if (queryHeatmapWeek !== null) params.set("qhw", String(queryHeatmapWeek));
  else params.delete("qhw");
  if (queryRange) params.set("qr", "1");
  else params.delete("qr");
  if (queryRangeWeek !== null) params.set("qrw", String(queryRangeWeek));
  else params.delete("qrw");
  if (queryKnn) params.set("qk", "1");
  else params.delete("qk");
  if (knnQuery !== null) params.set("qkq", String(knnQuery));
  else params.delete("qkq");
  if (panelCompression) params.set("pc", "1");
  else params.delete("pc");
  if (panelStats) params.set("ps", "1");
  else params.delete("ps");
  if (panelTrajectories) params.set("pt", "1");
  else params.delete("pt");
}
