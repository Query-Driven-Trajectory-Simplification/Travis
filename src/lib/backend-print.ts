// What the backend prints to public/data/backend print/<folder>/, for its training and
// its test set: the heatmap it samples query boxes from (one cell per area and week), and
// the range queries themselves, per seed. Each file is fetched once and shared by the map
// and the controls.
const BACKEND_PRINT = "/data/backend print";

export type PrintSet = "training" | "test";
export const PRINT_SETS: PrintSet[] = ["training", "test"];
const PRINT_FOLDERS: Record<PrintSet, string> = {
  training: "database",
  test: "queries",
};

type Box = {
  min_lat: number;
  max_lat: number;
  min_lon: number;
  max_lon: number;
};

export type HeatmapCell = Box & {
  lat_idx: number;
  lon_idx: number;
  t_idx: number;
  t_start: number;
  t_end: number;
  weight: number;
};

export type BoxQuery = Box & {
  trajectory_id: number;
  // When it was asked, in Unix seconds: the middle of its time window
  t: number;
  results: number;
};

export type BoxSeed = { seed: number; queries: BoxQuery[] };

// A week of the heatmap: its index in the file, and its start and end in Unix seconds
export type HeatmapWeek = { index: number; start: number; end: number };

// One fetch per set
function cached<T>(load: (set: PrintSet) => Promise<T>) {
  const promises = new Map<PrintSet, Promise<T>>();
  return (set: PrintSet) => {
    let promise = promises.get(set);
    if (!promise) {
      promise = load(set).catch((error) => {
        // Try again next time, e.g. once the file is in place
        promises.delete(set);
        throw error;
      });
      promises.set(set, promise);
    }
    return promise;
  };
}

async function fetchJson<T>(set: PrintSet, file: string): Promise<T> {
  const path = `${PRINT_FOLDERS[set]}/${file}`;
  const response = await fetch(`${BACKEND_PRINT}/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

export const fetchHeatmap = cached(
  async (set) =>
    (await fetchJson<{ cells: HeatmapCell[] }>(set, "heatmap.json")).cells,
);

// range_queries.json holds one seed's queries ({ seed, queries }), or several as
// { seeds: [{ seed, queries }] }
export const fetchBoxSeeds = cached(async (set) => {
  const file = await fetchJson<{ seeds: BoxSeed[] } | BoxSeed>(
    set,
    "range_queries.json",
  );
  return "seeds" in file ? file.seeds : [file];
});

// The weeks that have any cells, earliest first
export function heatmapWeeks(cells: HeatmapCell[]): HeatmapWeek[] {
  const weeks = new Map<number, HeatmapWeek>();
  for (const { t_idx, t_start, t_end } of cells) {
    if (!weeks.has(t_idx)) {
      weeks.set(t_idx, { index: t_idx, start: t_start, end: t_end });
    }
  }
  return [...weeks.values()].sort((a, b) => a.index - b.index);
}

// The heatmap's weeks are equally long and counted from one start, so any one of them
// gives every week's dates: `weekAt` finds a week by its index, and `weekOf` finds which
// week a moment falls in
function weekGrid([first]: HeatmapWeek[]) {
  const length = first.end - first.start;
  const origin = first.start - first.index * length;
  return {
    weekAt: (index: number): HeatmapWeek => ({
      index,
      start: origin + index * length,
      end: origin + (index + 1) * length,
    }),
    weekOf: (seconds: number) => Math.floor((seconds - origin) / length),
  };
}

export const weekAt = (weeks: HeatmapWeek[], index: number) =>
  weeks.length > 0 ? weekGrid(weeks).weekAt(index) : null;

const weekOfFor = (weeks: HeatmapWeek[]) =>
  weeks.length > 0 ? weekGrid(weeks).weekOf : () => -1;

const rectangle = ({ min_lat, max_lat, min_lon, max_lon }: Box) => ({
  type: "Polygon" as const,
  coordinates: [
    [
      [min_lon, min_lat],
      [max_lon, min_lat],
      [max_lon, max_lat],
      [min_lon, max_lat],
      [min_lon, min_lat],
    ],
  ],
});

// What a heatmap cell on the map carries, for its colour and the hover card
export type HeatmapCellProps = {
  key: string;
  weight: number;
  // How many weeks it was summed over (1 when one week is shown)
  weeks: number;
  level: number;
} & Box;

// Where a weight sits on the colour scale, 0 to 1: log scale from 1 to the heaviest
// cell shown, as a few cells hold most of the weight. Halfway is √max.
export const heatmapLevel = (weight: number, max: number) =>
  max > 1 ? Math.log(Math.max(weight, 1)) / Math.log(max) : 1;

// The cells of one week, or of every week summed per area when `week` is null, with the
// heaviest of them (the top of the colour scale)
export function heatmapGeoJSON(
  cells: HeatmapCell[],
  week: number | null,
): { data: GeoJSON.FeatureCollection; max: number } {
  const areas = new Map<string, HeatmapCellProps>();
  for (const cell of cells) {
    if (week !== null && cell.t_idx !== week) continue;
    const key = `${cell.lat_idx},${cell.lon_idx}`;
    const seen = areas.get(key);
    if (seen) {
      seen.weight += cell.weight;
      seen.weeks += 1;
    } else {
      const { min_lat, max_lat, min_lon, max_lon, weight } = cell;
      areas.set(key, {
        key,
        weight,
        weeks: 1,
        level: 0,
        min_lat,
        max_lat,
        min_lon,
        max_lon,
      });
    }
  }
  let max = 0;
  for (const { weight } of areas.values()) max = Math.max(max, weight);
  const features = [...areas.values()].map((props): GeoJSON.Feature => ({
    type: "Feature",
    geometry: rectangle(props),
    properties: { ...props, level: heatmapLevel(props.weight, max) },
  }));
  return { data: { type: "FeatureCollection", features }, max };
}

// Each query tagged with its seed and the heatmap week it was asked in, for the map's
// filters (see useBackendPrint)
export function boxesGeoJSON(
  seeds: BoxSeed[],
  weeks: HeatmapWeek[],
): GeoJSON.FeatureCollection {
  const weekOf = weekOfFor(weeks);
  return {
    type: "FeatureCollection",
    features: seeds.flatMap(({ seed, queries }) =>
      queries.map((query) => ({
        type: "Feature" as const,
        geometry: rectangle(query),
        properties: {
          seed,
          week: weekOf(query.t),
          trajectory_id: query.trajectory_id,
          results: query.results,
        },
      })),
    ),
  };
}

// How many queries were asked in a week (or at all, when null)
export function countQueries(
  seeds: BoxSeed[],
  weeks: HeatmapWeek[],
  week: number | null,
) {
  const weekOf = weekOfFor(weeks);
  let count = 0;
  for (const { queries } of seeds) {
    for (const { t } of queries) {
      if (week === null || weekOf(t) === week) count++;
    }
  }
  return count;
}

// "2007-04-20"
export const formatDay = (seconds: number) =>
  new Date(seconds * 1000).toISOString().slice(0, 10);
