export { cn } from "cn";

export function formatNumber(n: number, maximumFractionDigits = 0): string {
  return n.toLocaleString("en-US", { maximumFractionDigits });
}

// A share from 0 to 1 as a percentage, e.g. 0.609 -> "60.9%"
export function formatPercent(share: number, fractionDigits = 1): string {
  // Always the same number of decimals, so a column of them lines up
  return `${(share * 100).toLocaleString("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })}%`;
}

export function formatScore(score: number, fractionDigits = 3): string {
  return score.toLocaleString("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}
