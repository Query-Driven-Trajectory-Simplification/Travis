// Runs build-tiles.sh in the tippecanoe image (see README, Map tiles).
// For the main dataset it tiles the backend's parquet (BACKEND_ORIGINAL_PARQUET
// in .env.local) as original.pmtiles, so the map's trajectory ids always match
// the backend output. Bun loads .env.local itself.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const dataset = process.env.NEXT_PUBLIC_DATASET ?? "geolife";
// Defaults to the main dataset, e.g. `bun run tiles:build` = `bun run tiles:build geolife`
const name = process.argv[2] ?? dataset;
const backendParquet = process.env.BACKEND_ORIGINAL_PARQUET;

const args = ["run", "--rm", "--init", "-t", "-v", `${process.cwd()}:/data`];
if (name === dataset && backendParquet) {
  if (!existsSync(backendParquet)) {
    console.error(`BACKEND_ORIGINAL_PARQUET not found: ${backendParquet}`);
    process.exit(1);
  }
  const file = path.resolve(backendParquet);
  args.push("-v", `${path.dirname(file)}:/backend:ro`);
  args.push("-e", `ORIGINAL=/backend/${path.basename(file)}`);
  console.log(`original.pmtiles from ${file}`);
}
args.push("tippecanoe", "sh", "src/scripts/build-tiles.sh", name);

const { status, error } = spawnSync("docker", args, { stdio: "inherit" });
if (error) console.error(error.message);
process.exit(status ?? 1);
