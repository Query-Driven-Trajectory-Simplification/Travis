# Travis

```bash
bun i
bun dev
```

Open http://localhost:3000.

Before committing, run `bun run typecheck`, `bun run lint` and `bun run format:check` (`bun run format` fixes formatting).

## Data

The app compares compressed trajectories with their originals. It reads one dataset folder, `public/data/parquet/<DATASET>/`:

- `original.parquet`: the uncompressed trajectories
- `<rate>.parquet`, one per compression rate, named by the rate, e.g. `0.0025.parquet`. These fill the slider. Without any, the app shows only the original.

Every file has the columns `trajectory_id`, `t` (unix time), `lat` and `lon`, and the same trajectory ids, numbered 0, 1, 2, … without gaps. The server reads the table, stats and playback straight from these files with DuckDB. The map needs tiles built from them.

`DATASET` is `geolife` unless `.env.local` sets another folder:

```bash
NEXT_PUBLIC_DATASET=geolife
```

Restart `bun dev` after changing it: Next.js reads the value when it starts.

### Map tiles

The map tiles are made with [tippecanoe](https://github.com/felt/tippecanoe), which doesn't run natively on Windows, so the build runs in Docker ([Docker Desktop](https://www.docker.com/products/docker-desktop/) must be running). Build the image once per machine, and again when `docker/tippecanoe.Dockerfile` changes:

```bash
bun run tiles:image
```

Then tile the dataset folder (run it again whenever its files change):

```bash
bun run tiles:build geolife
```

This replaces `public/tiles/geolife/` with one `<name>.pmtiles` per `.parquet` file, with one line per trajectory in layer `tracks` (properties `id`, `points`, `start`, `end`). Nothing is dropped: tippecanoe only thins `original`'s lines when zoomed out, and at zoom 14 every line has every point as a vertex. Compressed lines are drawn exactly as stored. The selected trajectory's points are drawn from the parquet, not the tiles.

### Raw data

The map's "Show raw data" toggle draws `public/data/parquet/<DATASET>_raw/original.parquet` (same columns, tiled with `tiles:build <DATASET>_raw`) under everything else. With a trajectory selected, it shows only the raw trajectory that one was cut from, split into the pieces the backend kept and dropped (see `raw-pieces-note.md`). Raw trajectories are only drawn: they aren't in the table and can't be selected.

For GeoLife, extract it to `public/data/Geolife/Data` and run:

```bash
bun run import:geolife
```

This converts every `.plt` file to `public/data/parquet/geolife_raw/original.parquet`, one trajectory per file, then tiles it with `tiles:build`. Run `bun run check:raw` to check that every trajectory maps to its raw file in order.

### Backend prints

The heatmap and box-query toggles read `heatmap.json` and `box_queries.json`, printed by the backend, from `public/data/backend print/`. Copy them there by hand; the folder is gitignored.

## SQL console

The SQL console runs DuckDB in the browser on `original.parquet`, as the table `trajectories` (`trajectory_id`, `t`, `lat`, `lon`).
