const QUERIES = "/api/backend-data";
export const WEEK = 7 * 24 * 60 * 60;
// Weeks start on Monday 00:00 UTC, like the backend's heatmap weeks
// (1970-01-01 was a Thursday, so Mondays are 4 days off the epoch)
const MONDAY = 4 * 24 * 60 * 60;

export type QueryWeek = { start: number; end: number };

export type CellRange = { min: number; max: number };
export type RangeData = {
  data: GeoJSON.FeatureCollection;
  weeks: QueryWeek[];
};

export const weekOf = (t: number) =>
  Math.floor((t - MONDAY) / WEEK) * WEEK + MONDAY;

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

function cachedByKey<T>(load: (key: string) => Promise<T>) {
  const promises = new Map<string, Promise<T>>();
  return (key: string) => {
    let promise = promises.get(key);
    if (!promise) {
      promise = load(key).catch((error) => {
        promises.delete(key);
        throw error;
      });
      promises.set(key, promise);
    }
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
export const heatmapCellsUrl = (week: number | null) =>
  `${QUERIES}/heatmap-cells-${week ?? "all"}.json`;

export const fetchHeatmap = cached(async () => {
  const { ranges: rows } = await fetchJson<{
    ranges: [number | null, number, number][];
  }>("heatmap-summary.json");
  const ranges = new Map<number | null, CellRange>(
    rows.map(([week, min, max]) => [week, { min, max }]),
  );
  const weeks = toWeeks(
    [...ranges.keys()].filter((week): week is number => week !== null),
  );
  return { ranges, weeks };
});

// The query boxes and Original's matches, fetched once for every dataset
const fetchRangeQueries = cached(() =>
  fetchJson<GeoJSON.FeatureCollection>("range.geojson"),
);

// Each range query covers one week from its t_min; it's put in the week its
// t_min falls in.
export const fetchRange = cachedByKey(async (dataset) => {
  const queries = await fetchRangeQueries();
  const originalIds = queries.features.map(
    (feature) => feature.properties?.ids as number[],
  );
  const selectedIds =
    dataset === "original"
      ? originalIds
      : await fetchJson<number[][]>(`range_${dataset}.json`);
  if (selectedIds.length !== queries.features.length) {
    throw new Error(
      `range_${dataset}.json has ${selectedIds.length} queries; expected ${queries.features.length}`,
    );
  }
  const features = queries.features.map((feature, index) => {
    const ids = selectedIds[index] ?? [];
    const original = new Set(originalIds[index]);
    const hits = ids.filter((id) => original.has(id)).length;
    return {
      ...feature,
      properties: {
        ...feature.properties,
        ids,
        originalIds: originalIds[index],
        original: original.size,
        selected: ids.length,
        hits,
        f1: rangeF1(hits, original.size, ids.length),
        week: weekOf(feature.properties?.t_min as number),
      },
    };
  });
  const data: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features,
  };
  const weeks = toWeeks(features.map((f) => f.properties.week));
  return { data, weeks } satisfies RangeData;
});

const rangeF1 = (hits: number, expected: number, found: number) =>
  expected + found === 0 ? 1 : (2 * hits) / (expected + found);

export const formatDay = (seconds: number) =>
  new Date(seconds * 1000).toISOString().slice(0, 10);
