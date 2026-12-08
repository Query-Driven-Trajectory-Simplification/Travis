export type LngLat = [lon: number, lat: number];

export const DATASET = process.env.NEXT_PUBLIC_DATASET ?? "geolife";

export const RAW_DATASET = `${DATASET}_raw`;
export const RAW_TILES = `pmtiles:///tiles/${RAW_DATASET}/original.pmtiles`;

export type TrajectoryDataset = string;
type TrajectoryDisplay = "none" | "points" | "routes" | "both";

// e.g. RDP_0.5pct, RDP_0.5pct_a0.25 or BUDGET_LOOP_REFINE_1pct. The backend splits
// each trajectory's point budget by size^alpha, and leaves the suffix off for the
// default alpha of 1.
export const SIMPLIFIED =
  /^([A-Za-z0-9_-]+?)_(\d+(?:\.\d+)?)pct(?:_a(\d+(?:\.\d+)?))?$/;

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
  // Answered on other queries than Original, so it can't be compared
  stale?: boolean;
};

export const alphaLabel = (alpha: string) => `α ${alpha}`;

export type Retention = Record<TrajectoryDataset, number>;

export function keptAtRate(retention: Retention, rate: string) {
  const shares = Object.entries(retention)
    .filter(([dataset]) => splitDataset(dataset)?.rate === rate)
    .map(([, share]) => share);
  return shares.length === 0
    ? null
    : shares.reduce((sum, share) => sum + share, 0) / shares.length;
}

export const keptLabel = (share: number) => `${(share * 100).toFixed(2)}%`;

type Variant = {
  label: string;
  description: string;
  family?: string;
  allocation?: string;
};

const TEACHER_ALLOCATION =
  "The teacher sets each trajectory's budget from its value curve";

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
  BUDGET_LOOP_REFINE: {
    family: "TEACHER",
    allocation: TEACHER_ALLOCATION,
    label: "Loop + refine",
    description:
      "The teacher: as Loop, then alternating free-knot refinement and one-point budget trades between trajectories.",
  },
  BUDGET_LOOP: {
    family: "TEACHER",
    allocation: TEACHER_ALLOCATION,
    label: "Loop",
    description:
      "As Recipe choice, then a best-response loop on the teacher's tracked objective.",
  },
  BUDGET_CHOICE: {
    family: "TEACHER",
    allocation: TEACHER_ALLOCATION,
    label: "Recipe choice",
    description:
      "Budgets from value curves, and the best simplification recipe picked per trajectory.",
  },
  BUDGET_RDP: {
    family: "TEACHER",
    allocation: TEACHER_ALLOCATION,
    label: "Allocation only",
    description:
      "Budgets from value curves, with RDP's points in every trajectory.",
  },
};

const VARIANT_ORDER = Object.keys(VARIANTS);

export function methodFamily(method: string) {
  const family = VARIANTS[method]?.family;
  if (family) return family;
  if (method.startsWith("BUDGET_")) return "TEACHER";
  const dash = method.indexOf("-");
  return dash < 0 ? method : method.slice(0, dash);
}

export const NOT_HELD_OUT =
  "Not held out: the student was trained on half of this database.";

export const methodDescription = (method: string) =>
  VARIANTS[method]?.description ??
  (method === "STUDENT"
    ? "Learned from the teacher: budgets and point choice from trajectory features only, no queries. Held out: two students, one trained on each half of the database; each trajectory is simplified by the one that never saw it, and the two halves are scored together here."
    : undefined);

export const variantOf = (method: string): Variant | undefined =>
  VARIANTS[method];

const FAMILY_LABELS: Record<string, string> = {
  UNIFORM: "Uniform",
  RDP_GLOBAL: "RDP global",
  TEACHER: "Teacher",
  STUDENT: "Student",
};

export const familyLabel = (family: string) => FAMILY_LABELS[family] ?? family;

export function methodLabel(method: string) {
  const family = methodFamily(method);
  const variant = VARIANTS[method];
  if (variant) return `${familyLabel(family)} · ${variant.label}`;
  return family === method
    ? familyLabel(method)
    : `${familyLabel(family)} · ${method}`;
}

export const LEARNED_FAMILIES = ["TEACHER", "STUDENT"];

export function compareMethods(a: string, b: string) {
  const learned = (method: string) =>
    LEARNED_FAMILIES.indexOf(methodFamily(method));
  const family =
    learned(a) - learned(b) || methodFamily(a).localeCompare(methodFamily(b));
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
  queryTeacher: boolean;
  queryStudent: boolean;
};

export type Analysis =
  "overview" | "knn" | "range" | "join" | "teacher" | "student";

export const activeAnalysis = (view: View): Analysis =>
  view.queryKnn
    ? "knn"
    : view.queryRange
      ? "range"
      : view.queryJoin
        ? "join"
        : view.queryTeacher
          ? "teacher"
          : view.queryStudent
            ? "student"
            : "overview";

// Tabs without a query of their own share the selected trajectory, and their
// "Show all" clears it
export const showAllClearsSelection = (analysis: Analysis) =>
  analysis === "overview" || analysis === "teacher" || analysis === "student";

export const trajectoryWeek = (view: View): number | null => {
  if (!view.trajectoryWeekOnly) return null;
  const analysis = activeAnalysis(view);
  return analysis === "range" ? view.queryRangeWeek : null;
};

export function pickedTrajectory(view: View): number | null {
  const analysis = activeAnalysis(view);
  const pick =
    analysis === "knn"
      ? view.knnQuery
      : analysis === "join"
        ? view.joinTrajectory
        : "all";
  return pick === "all" ? null : pick;
}

export const analysisPatch = (
  analysis: Analysis,
  carry: number | null = null,
): Partial<View> => ({
  knnQuery: analysis === "knn" && carry !== null ? carry : "all",
  joinTrajectory: analysis === "join" && carry !== null ? carry : "all",
  queryKnn: analysis === "knn",
  queryRange: analysis === "range",
  queryJoin: analysis === "join",
  queryTeacher: analysis === "teacher",
  queryStudent: analysis === "student",
});

export const TEACHER_ARMS = [
  "BUDGET_LOOP_REFINE",
  "BUDGET_LOOP",
  "BUDGET_CHOICE",
  "BUDGET_RDP",
];

export const methodDataset = (
  analysis: Analysis,
  rate: string,
  datasets: TrajectoryDataset[],
) =>
  (analysis === "teacher"
    ? TEACHER_ARMS
    : analysis === "student"
      ? ["STUDENT"]
      : []
  )
    .map((method) => joinDataset({ method, rate, alpha: DEFAULT_ALPHA }))
    .find((dataset) => datasets.includes(dataset)) ?? null;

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
    qr?: string;
    qrw?: string;
    qk?: string;
    qkq?: string;
    qj?: string;
    qjt?: string;
    qt?: string;
    qs?: string;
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
    queryTeacher: params.qt === "1",
    queryStudent: params.qs === "1",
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
    queryTeacher,
    queryStudent,
  }: View,
) {
  if (raw) params.set("raw", "1");
  else params.delete("raw");
  if (!basemap) params.set("bg", "0");
  else params.delete("bg");
  if (queryRange) params.set("qr", "1");
  else {
    params.delete("qr");
    params.delete("qrq");
  }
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
  if (queryTeacher) params.set("qt", "1");
  else params.delete("qt");
  if (queryStudent) params.set("qs", "1");
  else params.delete("qs");
  for (const old of ["v", "knd", "rd", "ps", "pt", "qc", "qcc", "qh", "qhw"])
    params.delete(old);
}
