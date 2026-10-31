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
export type TrajectoryDataset = KnnDataset;
export type TrajectoryDisplay = "none" | "points" | "routes" | "both";
export const TRAJECTORY_DATASET_LABELS: Record<TrajectoryDataset, string> = {
  original: "Original",
  "RDP_0.25pct": "RDP · 0.25%",
  "RDP_0.5pct": "RDP · 0.5%",
  RDP_1pct: "RDP · 1%",
  RDP_2pct: "RDP · 2%",
  "SED_0.25pct": "SED · 0.25%",
  "SED_0.5pct": "SED · 0.5%",
  SED_1pct: "SED · 1%",
  SED_2pct: "SED · 2%",
};

export type View = {
  raw: boolean;
  basemap: boolean;
  queryHeatmap: boolean;
  queryHeatmapWeek: number | null;
  queryRange: boolean;
  queryRangeWeek: number | null;
  queryKnn: boolean;
  knnDataset: KnnDataset;
  trajectoryDataset: TrajectoryDataset;
  rangeDataset: TrajectoryDataset;
  trajectoryDisplay: TrajectoryDisplay;
  trajectoryWeekOnly: boolean;
  // null = the first query, "all" = one dot per query
  knnQuery: number | "all" | null;
};

export type Analysis = "overview" | "knn" | "range" | "heatmap";

export const activeAnalysis = (view: View): Analysis =>
  view.queryKnn
    ? "knn"
    : view.queryRange
      ? "range"
      : view.queryHeatmap
        ? "heatmap"
        : "overview";

export const trajectoryWeek = (view: View): number | null => {
  if (!view.trajectoryWeekOnly) return null;
  const analysis = activeAnalysis(view);
  if (analysis === "range") return view.queryRangeWeek;
  if (analysis === "heatmap") return view.queryHeatmapWeek;
  return null;
};

export const analysisPatch = (analysis: Analysis): Partial<View> => ({
  queryKnn: analysis === "knn",
  queryRange: analysis === "range",
  queryHeatmap: analysis === "heatmap",
});

export const datasetPatch = (dataset: TrajectoryDataset): Partial<View> => ({
  trajectoryDataset: dataset,
  knnDataset: dataset,
  rangeDataset: dataset,
  knnQuery: null,
});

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
  td?: string;
  dp?: string;
  tw?: string;
}): View {
  const dataset = parseKnnDataset(params.td);
  return {
    raw: params.raw === "1",
    basemap: params.bg !== "0",
    queryHeatmap: params.qh === "1",
    queryHeatmapWeek: parseIndex(params.qhw),
    queryRange: params.qr === "1",
    queryRangeWeek: parseIndex(params.qrw),
    queryKnn: params.qk === "1",
    knnDataset: dataset,
    trajectoryDataset: dataset,
    rangeDataset: dataset,
    trajectoryDisplay: parseTrajectoryDisplay(params.dp),
    trajectoryWeekOnly: params.tw === "1",
    knnQuery: params.qkq === "all" ? "all" : parseIndex(params.qkq),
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

const parseTrajectoryDisplay = (
  value: string | undefined,
): TrajectoryDisplay =>
  value === "none" || value === "points" || value === "both" ? value : "routes";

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
    trajectoryDataset,
    trajectoryDisplay,
    trajectoryWeekOnly,
    knnQuery,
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
  if (trajectoryDataset !== "original") params.set("td", trajectoryDataset);
  else params.delete("td");
  if (trajectoryDisplay !== "routes") params.set("dp", trajectoryDisplay);
  else params.delete("dp");
  if (trajectoryWeekOnly) params.set("tw", "1");
  else params.delete("tw");
  if (knnQuery !== null) params.set("qkq", String(knnQuery));
  else params.delete("qkq");
  for (const old of ["knd", "rd", "ps", "pt"]) params.delete(old);
}
