export type LngLat = [lon: number, lat: number];

export const DATASET = process.env.NEXT_PUBLIC_DATASET ?? "geolife";

export const RAW_DATASET = `${DATASET}_raw`;
export const RAW_TILES = `pmtiles:///tiles/${RAW_DATASET}/original.pmtiles`;

export type Version = "original";
export type KnnDataset =
  | "original"
  | "RDP_0.25pct"
  | "RDP_0.5pct"
  | "RDP_1pct"
  | "RDP_2pct"
  | "SED_0.25pct"
  | "SED_0.5pct"
  | "SED_1pct"
  | "SED_2pct";

export type View = {
  raw: boolean;
  basemap: boolean;
  queryHeatmap: boolean;
  queryHeatmapWeek: number | null;
  queryRange: boolean;
  queryRangeWeek: number | null;
  queryKnn: boolean;
  knnDataset: KnnDataset;
  // null = the first query, "all" = one dot per query
  knnQuery: number | "all" | null;
  panelStats: boolean;
  panelTrajectories: boolean;
};

export const tilesUrl = () => `pmtiles:///tiles/${DATASET}/original.pmtiles`;

export type TrajectoryRow = {
  id: number;
  points: number;
  start: LngLat;
  end: LngLat;
  bbox: [west: number, south: number, east: number, north: number];
  seconds: number;
  startTime: number;
};

export function parseView(params: {
  v?: string;
  raw?: string;
  bg?: string;
  qh?: string;
  qhw?: string;
  qr?: string;
  qrw?: string;
  qk?: string;
  qkq?: string;
  knd?: string;
  ps?: string;
  pt?: string;
}): View {
  return {
    raw: params.raw === "1",
    basemap: params.bg !== "0",
    queryHeatmap: params.qh === "1",
    queryHeatmapWeek: parseIndex(params.qhw),
    queryRange: params.qr === "1",
    queryRangeWeek: parseIndex(params.qrw),
    queryKnn: params.qk === "1",
    knnDataset: parseKnnDataset(params.knd),
    knnQuery: params.qkq === "all" ? "all" : parseIndex(params.qkq),
    panelStats: params.ps === "1",
    panelTrajectories: params.pt === "1",
  };
}

const parseIndex = (param: string | undefined) =>
  param !== undefined && /^\d+$/.test(param) ? Number(param) : null;

const KNN_DATASETS: KnnDataset[] = [
  "original",
  "RDP_0.25pct",
  "RDP_0.5pct",
  "RDP_1pct",
  "RDP_2pct",
  "SED_0.25pct",
  "SED_0.5pct",
  "SED_1pct",
  "SED_2pct",
];

const parseKnnDataset = (value: string | undefined): KnnDataset =>
  KNN_DATASETS.includes(value as KnnDataset)
    ? (value as KnnDataset)
    : "original";

export function setViewParams(
  params: URLSearchParams,
  {
    raw,
    basemap,
    queryHeatmap,
    queryHeatmapWeek,
    queryRange,
    queryRangeWeek,
    queryKnn,
    knnDataset,
    knnQuery,
    panelStats,
    panelTrajectories,
  }: View,
) {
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
  if (knnDataset !== "original") params.set("knd", knnDataset);
  else params.delete("knd");
  if (knnQuery !== null) params.set("qkq", String(knnQuery));
  else params.delete("qkq");
  if (panelStats) params.set("ps", "1");
  else params.delete("ps");
  if (panelTrajectories) params.set("pt", "1");
  else params.delete("pt");
}
