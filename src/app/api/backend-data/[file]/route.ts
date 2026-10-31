import { readFile } from "node:fs/promises";
import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import { backendDataFile } from "@/lib/backend-data";

const gunzipAsync = promisify(gunzip);

const contentTypes: Record<string, string> = {
  "heatmap.geojson": "application/geo+json",
  "range.geojson": "application/geo+json",
  "knn_queries.json": "application/json",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  const contentType = contentTypes[file];
  if (!contentType) return new Response("Not found", { status: 404 });

  try {
    const source = await readFile(backendDataFile(file));
    const data = file === "heatmap.geojson" ? await gunzipAsync(source) : source;
    return new Response(data, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(`Could not read backend data file ${file}`, error);
    return new Response("Backend data file is unavailable", { status: 404 });
  }
}
