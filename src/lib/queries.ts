const QUERIES = "/api/backend-data";
const WEEK = 7 * 24 * 60 * 60;
// Weeks start on Monday 00:00 UTC, like the backend's heatmap weeks
// (1970-01-01 was a Thursday, so Mondays are 4 days off the epoch)
const MONDAY = 4 * 24 * 60 * 60;

export type QueryWeek = { start: number; end: number };

export type CellRange = { min: number; max: number };

const weekOf = (t: number) => Math.floor((t - MONDAY) / WEEK) * WEEK + MONDAY;

const toWeeks = (starts: Iterable<number>): QueryWeek[] =>
  [...new Set(starts)]
    .sort((a, b) => a - b)
    .map((start) => ({ start, end: start + WEEK }));

function cached<T>(load: () => Promise<T>) {
  let promise: Promise<T> | null = null;
  return () => {
    promise ??= load().catch((error) => {
      promise = null;
      throw error;
    });
    return promise;
  };
}

async function fetchJson<T>(file: string): Promise<T> {
  const response = await fetch(`${QUERIES}/${file}`);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return response.json();
}

// Cells without a week are the all-time totals; the rest have the start of
// their week. `ranges` has the fewest and most trajectories in a cell per
// week (null = all time).
export const fetchHeatmap = cached(async () => {
  const data = await fetchJson<GeoJSON.FeatureCollection>("heatmap.geojson");
  const ranges = new Map<number | null, CellRange>();
  for (const { properties } of data.features) {
    const week = properties!.week ?? null;
    const value = properties!.trajectories;
    const range = ranges.get(week);
    if (range) {
      range.min = Math.min(range.min, value);
      range.max = Math.max(range.max, value);
    } else ranges.set(week, { min: value, max: value });
  }
  const weeks = toWeeks(
    [...ranges.keys()].filter((week): week is number => week !== null),
  );
  return { data, ranges, weeks };
});

// Each range query covers one week from its t_min; it's put in the week its
// t_min falls in.
export const fetchRange = cached(async () => {
  const data = await fetchJson<GeoJSON.FeatureCollection>("range.geojson");
  for (const { properties } of data.features) {
    properties!.week = weekOf(properties!.t_min);
  }
  const weeks = toWeeks(data.features.map((f) => f.properties!.week));
  return { data, weeks };
});

export const formatDay = (seconds: number) =>
  new Date(seconds * 1000).toISOString().slice(0, 10);
