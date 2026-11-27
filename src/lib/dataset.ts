export type LngLat = [lon: number, lat: number];

export const DATASET = process.env.NEXT_PUBLIC_DATASET ?? "geolife";

export const RAW_DATASET = `${DATASET}_raw`;
export const RAW_TILES = `pmtiles:///tiles/${RAW_DATASET}/original.pmtiles`;

export type TrajectoryDataset = string;
export type TrajectoryDisplay = "none" | "points" | "routes" | "both";

// e.g. RDP_0.5pct or RDP_0.5pct_a0.25. The backend splits each trajectory's
// point budget by size^alpha, and leaves the suffix off for the default alpha of 1.
export const SIMPLIFIED =
  /^([A-Za-z0-9-]+)_(\d+(?:\.\d+)?)pct(?:_a(\d+(?:\.\d+)?))?$/;

export const DEFAULT_ALPHA = "1";

export type DatasetParts = { method: string; rate: string; alpha: string };

export function splitDataset(dataset: TrajectoryDataset): DatasetParts | null {
  const match = SIMPLIFIED.exec(dataset);
  return match
    ? { method: match[1], rate: match[2], alpha: match[3] ?? DEFAULT_ALPHA }
    : null;
}

export function joinDataset({ method, rate, alpha }: DatasetParts) {
  return `${method}_${rate}pct${alpha === DEFAULT_ALPHA ? "" : `_a${alpha}`}`;
}

// One simplified dataset's score against Original, for the score tables. Higher is better.
export type DatasetScore = DatasetParts & {
  dataset: TrajectoryDataset;
  value: number;
  title?: string;
  // From an older backend run, so it can't be compared with Original
  stale?: boolean;
};

export const alphaLabel = (alpha: string) => `α ${alpha}`;

type Variant = { label: string; description: string; allocation?: string };

const VARIANTS: Record<string, Variant> = {
  "MLSimp-allboxes": {
    label: "All queries",
    description:
      "MLSimp with our model: half model score, half a bonus for lying in any of the 256,000 training range queries, drawn over the whole database.",
  },
  "MLSimp-coverage-all": {
    label: "Coverage",
    description:
      "Our own variant, not the paper's: as All queries, but each range query's bonus counts once per trajectory, as one kept point is enough to find it.",
  },
};

const VARIANT_ORDER = Object.keys(VARIANTS);

export function methodFamily(method: string) {
  const dash = method.indexOf("-");
  return dash < 0 ? method : method.slice(0, dash);
}

export const variantOf = (method: string): Variant | undefined =>
  VARIANTS[method];

const FAMILY_LABELS: Record<string, string> = { UNIFORM: "Uniform" };

export const familyLabel = (family: string) => FAMILY_LABELS[family] ?? family;

export function methodLabel(method: string) {
  const variant = VARIANTS[method];
  return variant
    ? `${familyLabel(methodFamily(method))} · ${variant.label}`
    : familyLabel(method);
}

export function compareMethods(a: string, b: string) {
  const family = methodFamily(a).localeCompare(methodFamily(b));
  if (family !== 0) return family;
  const rank = (method: string) => {
    const index = VARIANT_ORDER.indexOf(method);
    return index < 0 ? VARIANT_ORDER.length : index;
  };
  return rank(a) - rank(b) || a.localeCompare(b);
}

export function datasetLabel(dataset: TrajectoryDataset) {
  const parts = splitDataset(dataset);
  if (!parts) return "Original";
  const label = `${methodLabel(parts.method)} · ${parts.rate}%`;
  return parts.alpha === DEFAULT_ALPHA
    ? label
    : `${label} · ${alphaLabel(parts.alpha)}`;
}

export type View = {
  raw: boolean;
  basemap: boolean;
  queryHeatmap: boolean;
  queryHeatmapWeek: number | null;
  queryRange: boolean;
  queryRangeWeek: number | null;
  queryKnn: boolean;
  trajectoryDataset: TrajectoryDataset;
  trajectoryDisplay: TrajectoryDisplay;
  trajectoryWeekOnly: boolean;
  hideEndpoints: boolean;
  preferredRate: string | null;
  // "all" = one dot per query
  knnQuery: number | "all";
  queryJoin: boolean;
  joinTrajectory: number | "all";
  queryClustering: boolean;
  cluster: number | "all";
};

export type Analysis =
  "overview" | "knn" | "range" | "join" | "clustering" | "heatmap";

export const activeAnalysis = (view: View): Analysis =>
  view.queryKnn
    ? "knn"
    : view.queryRange
      ? "range"
      : view.queryJoin
        ? "join"
        : view.queryClustering
          ? "clustering"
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

export function pickedTrajectory(view: View): number | null {
  const analysis = activeAnalysis(view);
  const pick =
    analysis === "knn"
      ? view.knnQuery
      : analysis === "join"
        ? view.joinTrajectory
        : analysis === "clustering"
          ? view.cluster
          : "all";
  return pick === "all" ? null : pick;
}

export const analysisPatch = (
  analysis: Analysis,
  carry: number | null = null,
): Partial<View> => ({
  knnQuery: analysis === "knn" && carry !== null ? carry : "all",
  joinTrajectory: analysis === "join" && carry !== null ? carry : "all",
  cluster: analysis === "clustering" && carry !== null ? carry : "all",
  queryKnn: analysis === "knn",
  queryRange: analysis === "range",
  queryJoin: analysis === "join",
  queryClustering: analysis === "clustering",
  queryHeatmap: analysis === "heatmap",
});

export const datasetPatch = (dataset: TrajectoryDataset): Partial<View> => ({
  trajectoryDataset: dataset,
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

export function parseView(
  params: {
    raw?: string;
    bg?: string;
    qh?: string;
    qhw?: string;
    qr?: string;
    qrw?: string;
    qk?: string;
    qkq?: string;
    qj?: string;
    qjt?: string;
    qc?: string;
    qcc?: string;
    td?: string;
    dp?: string;
    tw?: string;
    he?: string;
    r?: string;
  },
  datasets: TrajectoryDataset[],
): View {
  return {
    raw: params.raw === "1",
    basemap: params.bg !== "0",
    queryHeatmap: params.qh === "1",
    queryHeatmapWeek: parseIndex(params.qhw),
    queryRange: params.qr === "1",
    queryRangeWeek: parseIndex(params.qrw),
    queryKnn: params.qk === "1",
    trajectoryDataset:
      params.td !== undefined && datasets.includes(params.td)
        ? params.td
        : "original",
    trajectoryDisplay: parseTrajectoryDisplay(params.dp),
    trajectoryWeekOnly: params.tw === "1",
    hideEndpoints: params.he === "1",
    preferredRate:
      params.r !== undefined && /^\d+(?:\.\d+)?$/.test(params.r)
        ? params.r
        : null,
    knnQuery: parseIndex(params.qkq) ?? "all",
    queryJoin: params.qj === "1",
    joinTrajectory: parseIndex(params.qjt) ?? "all",
    queryClustering: params.qc === "1",
    cluster: parseIndex(params.qcc) ?? "all",
  };
}

const parseIndex = (param: string | undefined) =>
  param !== undefined && /^\d+$/.test(param) ? Number(param) : null;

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
    hideEndpoints,
    preferredRate,
    knnQuery,
    queryJoin,
    joinTrajectory,
    queryClustering,
    cluster,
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
  if (hideEndpoints) params.set("he", "1");
  else params.delete("he");
  if (preferredRate !== null && trajectoryDataset === "original")
    params.set("r", preferredRate);
  else params.delete("r");
  if (knnQuery !== "all") params.set("qkq", String(knnQuery));
  else params.delete("qkq");
  if (queryJoin) params.set("qj", "1");
  else params.delete("qj");
  if (joinTrajectory !== "all") params.set("qjt", String(joinTrajectory));
  else params.delete("qjt");
  if (queryClustering) params.set("qc", "1");
  else params.delete("qc");
  if (cluster !== "all") params.set("qcc", String(cluster));
  else params.delete("qcc");
  for (const old of ["v", "knd", "rd", "ps", "pt"]) params.delete(old);
}
