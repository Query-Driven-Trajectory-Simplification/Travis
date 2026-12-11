import { backendResponse } from "@/lib/backend-parquet";

const unavailable = () =>
  new Response("Backend data file is unavailable", { status: 404 });

export async function GET(
  request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  try {
    const response = await backendResponse(file);
    if (response === undefined)
      return new Response("Not found", { status: 404 });
    if (response === null) return unavailable();
    const etag = `"${response.version}"`;
    const headers = { ETag: etag, "Cache-Control": "no-cache" };
    if (request.headers.get("if-none-match") === etag)
      return new Response(null, { status: 304, headers });
    return new Response(response.body, {
      headers: { ...headers, "Content-Type": response.contentType },
    });
  } catch (error) {
    console.error(`Could not read backend data file ${file}`, error);
    return unavailable();
  }
}
