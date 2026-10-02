import { formatNumber } from "./utils";

export type LngLat = [lon: number, lat: number];

// MLSimp simplified trajectories (bun run mlsimp:build), one file per variant and
// compression rate. Trajectory id i is the same trajectory in every file.
export const MLSIMP_VARIANTS = ["data", "gau"] as const;
export type MlsimpVariant = (typeof MLSIMP_VARIANTS)[number];
export const MLSIMP_RATES = [0.0025, 0.003, 0.0035, 0.004, 0.0045, 0.01, 0.02];

// The slider's steps: every compression rate, then the original 1000-point trajectories
// (rebuilt from raw GeoLife by bun run mlsimp:build)
export type MlsimpRate = number | "original";
export const RATE_STEPS: MlsimpRate[] = [...MLSIMP_RATES, "original"];

// Which variants the map draws at a compression rate
export const VARIANT_CHOICES = ["data", "gau", "both", "none"] as const;
export type VariantChoice = (typeof VARIANT_CHOICES)[number];
export const shownVariants = (show: VariantChoice): MlsimpVariant[] =>
  show === "both" ? ["data", "gau"] : show === "none" ? [] : [show];

// Turns one variant on or off, keeping the other as it is
export function toggleVariant(show: VariantChoice, variant: MlsimpVariant): VariantChoice {
  const shown = shownVariants(show);
  const next = shown.includes(variant)
    ? shown.filter((v) => v !== variant)
    : [...shown, variant];
  return next.length === 2 ? "both" : (next[0] ?? "none");
}

// A set of files the map can draw: one per variant, plus the original
export type Dataset = MlsimpVariant | "original";

// What the map shows: which variants at which rate, and whether the background map is
// drawn under it
export type MlsimpView = { show: VariantChoice; rate: MlsimpRate; basemap: boolean };

export const DEFAULT_VIEW: MlsimpView = {
  show: "data",
  rate: MLSIMP_RATES[0],
  basemap: true,
};

// The datasets on the map: the original on the Original step, else the chosen variants
export const shownDatasets = ({ show, rate }: MlsimpView): Dataset[] =>
  rate === "original" ? ["original"] : shownVariants(show);

// The table lists one file: the first shown variant, or the original when none is
// shown or on the Original step
export const tableDataset = (view: MlsimpView): Dataset =>
  shownDatasets(view)[0] ?? "original";

// 0.0025 -> "0.25%"
export const formatRate = (rate: MlsimpRate) =>
  rate === "original"
    ? "Original"
    : `${formatNumber(rate * 100, 2)}%`;

// File name without extension; the build writes <name>.pmtiles, <name>.summaries.json
// and <name>.tracks.json
export const fileName = (dataset: Dataset, rate: MlsimpRate) =>
  dataset === "original" || rate === "original"
    ? "original"
    : `distri_${dataset}_cr_${rate}`;
export const tilesUrl = (dataset: Dataset, rate: MlsimpRate) =>
  `pmtiles:///tiles/mlsimp/${fileName(dataset, rate)}.pmtiles`;

// One row per trajectory in <name>.summaries.json
export type MlsimpRow = {
  id: number;
  points: number;
  start: LngLat;
  end: LngLat;
  bbox: [west: number, south: number, east: number, north: number];
  seconds: number;
};

// URL parameters (?v=both&cr=0.004, or cr=original; bg=0 hides the background map);
// anything unknown falls back to the default
export function parseView(params: { v?: string; cr?: string; bg?: string }): MlsimpView {
  const show = VARIANT_CHOICES.find((v) => v === params.v) ?? DEFAULT_VIEW.show;
  const rate =
    params.cr === "original"
      ? "original"
      : (MLSIMP_RATES.find((r) => String(r) === params.cr) ?? DEFAULT_VIEW.rate);
  return { show, rate, basemap: params.bg !== "0" };
}

// Writes the view into URL parameters, leaving out defaults
export function setViewParams(params: URLSearchParams, { show, rate, basemap }: MlsimpView) {
  if (show !== DEFAULT_VIEW.show) params.set("v", show);
  else params.delete("v");
  if (rate !== DEFAULT_VIEW.rate) params.set("cr", String(rate));
  else params.delete("cr");
  if (!basemap) params.set("bg", "0");
  else params.delete("bg");
}
