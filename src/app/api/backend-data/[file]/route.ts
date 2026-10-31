import { readFile, stat } from "node:fs/promises";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { backendDataFile } from "@/lib/backend-data";

const gunzipAsync = promisify(gunzip);

const contentTypes: Record<string, string> = {
  "heatmap.geojson": "application/geo+json",
  "range.geojson": "application/geo+json",
  "knn_queries.json": "application/json",
};

const isBackendJson = (file: string) =>
  /^knn_(RDP|SED)_(0\.25|0\.5|1|2)pct\.json$/.test(file) ||
  /^trajectories_(RDP|SED)_(0\.25|0\.5|1|2)pct\.json$/.test(file) ||
  /^range_(RDP|SED)_(0\.25|0\.5|1|2)pct\.json$/.test(file);

type HeatmapIndex = {
  version: string;
  ranges: [number | null, number, number][];
  cells: Map<number | null, string>;
};
let heatmapCache: Promise<HeatmapIndex> | null = null;
let heatmapVersion: string | null = null;

async function heatmapIndex(): Promise<HeatmapIndex> {
  const file = backendDataFile("heatmap.geojson");
  const { mtimeMs, size } = await stat(file);
  const version = `${mtimeMs}-${size}`;
  if (!heatmapCache || heatmapVersion !== version) {
    heatmapVersion = version;
    heatmapCache = buildHeatmapIndex(file, version);
    heatmapCache.catch(() => {
      heatmapCache = null;
    });
  }
  return heatmapCache;
}

async function buildHeatmapIndex(
  file: string,
  version: string,
): Promise<HeatmapIndex> {
  const data = JSON.parse(
    (await gunzipAsync(await readFile(file))).toString("utf8"),
  ) as GeoJSON.FeatureCollection;
  const ranges = new Map<number | null, [number, number]>();
  const byWeek = new Map<number | null, GeoJSON.Feature[]>();
  for (const feature of data.features) {
    const week = (feature.properties?.week as number | undefined) ?? null;
    const value = feature.properties?.trajectories as number;
    const range = ranges.get(week);
    if (range) {
      range[0] = Math.min(range[0], value);
      range[1] = Math.max(range[1], value);
    } else ranges.set(week, [value, value]);
    const list = byWeek.get(week);
    if (list) list.push(feature);
    else byWeek.set(week, [feature]);
  }
  return {
    version,
    ranges: [...ranges].map(([week, [min, max]]) => [week, min, max]),
    cells: new Map(
      [...byWeek].map(([week, features]) => [
        week,
        JSON.stringify({ type: "FeatureCollection", features }),
      ]),
    ),
  };
}

function cached(
  request: Request,
  version: string,
  contentType: string,
  body: () => BodyInit,
) {
  const etag = `"${version}"`;
  const headers = { ETag: etag, "Cache-Control": "no-cache" };
  if (request.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers });
  return new Response(body(), {
    headers: { ...headers, "Content-Type": contentType },
  });
}

const unavailable = () =>
  new Response("Backend data file is unavailable", { status: 404 });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;

  const cells = /^heatmap-cells-(all|\d+)\.json$/.exec(file);
  if (file === "heatmap-summary.json" || cells) {
    try {
      const index = await heatmapIndex();
      if (!cells)
        return cached(request, index.version, "application/json", () =>
          JSON.stringify({ ranges: index.ranges }),
        );
      const week = cells[1] === "all" ? null : Number(cells[1]);
      const body = index.cells.get(week);
      if (body === undefined) return new Response("Not found", { status: 404 });
      return cached(request, index.version, "application/geo+json", () => body);
    } catch (error) {
      console.error("Could not read the heatmap", error);
      return unavailable();
    }
  }

  const contentType =
    contentTypes[file] ?? (isBackendJson(file) ? "application/json" : null);
  if (!contentType) return new Response("Not found", { status: 404 });

  try {
    const path = backendDataFile(file);
    const { mtimeMs, size } = await stat(path);
    const version = `${mtimeMs}-${size}`;
    if (request.headers.get("if-none-match") === `"${version}"`)
      return cached(request, version, contentType, () => "");
    const source = await readFile(path);
    const data =
      file === "heatmap.geojson" ? await gunzipAsync(source) : source;
    return cached(request, version, contentType, () => new Uint8Array(data));
  } catch (error) {
    console.error(`Could not read backend data file ${file}`, error);
    return unavailable();
  }
}
