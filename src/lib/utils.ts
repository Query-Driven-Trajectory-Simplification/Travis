export { cn } from "cn";

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(minimum: number, maximum: number): Intl.NumberFormat {
  const key = `${minimum}:${maximum}`;
  let format = formatters.get(key);
  if (!format) {
    format = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: minimum,
      maximumFractionDigits: maximum,
    });
    formatters.set(key, format);
  }
  return format;
}

export function formatNumber(n: number, maximumFractionDigits = 0): string {
  return formatter(0, maximumFractionDigits).format(n);
}

// A share from 0 to 1 as a percentage, e.g. 0.609 -> "60.9%"
export function formatPercent(share: number, fractionDigits = 1): string {
  // Always the same number of decimals, so a column of them lines up
  return `${formatter(fractionDigits, fractionDigits).format(share * 100)}%`;
}

export function formatScore(score: number, fractionDigits = 3): string {
  return formatter(fractionDigits, fractionDigits).format(score);
}

export function formatSeconds(seconds: number): string {
  if (seconds < 0.1) return `${formatter(0, 1).format(seconds * 1000)} ms`;
  if (seconds < 60) return `${formatter(0, 1).format(seconds)} s`;
  return `${formatter(0, 1).format(seconds / 60)} min`;
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}
