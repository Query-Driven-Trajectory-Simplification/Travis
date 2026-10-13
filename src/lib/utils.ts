export { cn } from "cn";

// English number formatting everywhere (2,000 and 0.25), whatever the server's or
// browser's locale; also keeps server and client output identical
export function formatNumber(n: number, maximumFractionDigits = 0): string {
  return n.toLocaleString("en-US", { maximumFractionDigits });
}

// Formats a number of seconds as hh:mm:ss (hours can exceed 24)
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}
