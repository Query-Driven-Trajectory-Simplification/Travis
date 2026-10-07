import { formatNumber } from "./utils";

export type LngLat = [lon: number, lat: number];

// MLSimp simplified trajectories (bun run mlsimp:build), one file per compression rate.
// Trajectory id i is the same trajectory in every file.
export const MLSIMP_RATES = [0.0025, 0.003, 0.0035, 0.004, 0.0045, 0.01, 0.02];

// The slider's steps: every compression rate, then the original 1000-point trajectories
// (rebuilt from raw GeoLife by bun run mlsimp:build)
export type MlsimpRate = number | "original";
export const RATE_STEPS: MlsimpRate[] = [...MLSIMP_RATES, "original"];

// A set of files the map can draw: the MLSimp simplification, or the original
export type Dataset = "data" | "original";

// What the map shows: whether the simplification is drawn, at which rate, and whether
// the background map is drawn under it
export type MlsimpView = { show: boolean; rate: MlsimpRate; basemap: boolean };

export const DEFAULT_VIEW: MlsimpView = {
  show: true,
  rate: MLSIMP_RATES[0],
  basemap: true,
};

// The datasets on the map: the original on the Original step, else the simplification
// if shown
export const shownDatasets = ({ show, rate }: MlsimpView): Dataset[] =>
  rate === "original" ? ["original"] : show ? ["data"] : [];

// The table lists one file: the simplification, or the original when it's hidden or
// on the Original step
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

// URL parameters (?v=0&cr=0.004, or cr=original; bg=0 hides the background map);
// anything unknown falls back to the default
export function parseView(params: { v?: string; cr?: string; bg?: string }): MlsimpView {
  const rate =
    params.cr === "original"
      ? "original"
      : (MLSIMP_RATES.find((r) => String(r) === params.cr) ?? DEFAULT_VIEW.rate);
  return { show: params.v !== "0", rate, basemap: params.bg !== "0" };
}

// Writes the view into URL parameters, leaving out defaults
export function setViewParams(params: URLSearchParams, { show, rate, basemap }: MlsimpView) {
  if (!show) params.set("v", "0");
  else params.delete("v");
  if (rate !== DEFAULT_VIEW.rate) params.set("cr", String(rate));
  else params.delete("cr");
  if (!basemap) params.set("bg", "0");
  else params.delete("bg");
}
