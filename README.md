# Travis

```bash
bun i
bun dev
```

Open http://localhost:3000.

## Data

The app compares compressed trajectories with their originals. It reads one folder, `public/data/parquet/<DATASET>/` (`DATASET` in `src/lib/mlsimp.ts`, currently `geolife`):

- `original.parquet`: the uncompressed trajectories
- `<rate>.parquet`, one per compression rate, named by the rate, e.g. `0.0025.parquet`. These fill the slider. Without any, the app shows only the original.

Every file has the columns `trajectory_id`, `t` (unix time), `lat` and `lon`, and the same trajectory ids, numbered 0, 1, 2, … without gaps. The server reads the table, stats and playback straight from these files with DuckDB. The map needs tiles built from them.

The map tiles are made with [tippecanoe](https://github.com/felt/tippecanoe), which doesn't run natively on Windows, so the build runs in Docker ([Docker Desktop](https://www.docker.com/products/docker-desktop/) must be running). Build the image once per machine, and again when `docker/tippecanoe.Dockerfile` changes:

```bash
bun run tiles:image
```

Then tile the folder (run it again whenever its files change):

```bash
bun run parquet:build geolife
```

This writes `public/tiles/geolife/<name>.pmtiles` for every `.parquet` file, with one line per trajectory in layer `tracks` (properties `id`, `points`, `start`, `end`). Nothing is dropped: tippecanoe only thins `original`'s lines when zoomed out, and at zoom 14 every line has every point as a vertex. Compressed lines are drawn exactly as stored. The selected trajectory's points are drawn from the parquet, not the tiles.

### Raw GeoLife

To compare the backend's filtered data with raw GeoLife, extract GeoLife to `public/data/Geolife/Data` and run:

```bash
bun run geolife:raw
```

This converts every `.plt` file to `public/data/parquet/geolife_raw/original.parquet` (same columns, one trajectory per file), then tiles it with `parquet:build`. The map's "Show raw GeoLife" toggle draws it under everything else. It's only drawn: it isn't in the table, and can't be selected, since its trajectories are whole `.plt` files rather than the backend's.

## MLSimp pickles (not used by the app)

The older pipeline converts the MLSimp pickles (`public/data/MLSimp/*.pickle`) and rebuilds their originals from the raw GeoLife files in `public/data/Geolife/Data`. Build everything (about 6 minutes):

```bash
bun run mlsimp:build
```

This runs `src/scripts/mlsimp-tiles.sh`, which:

1. Runs `src/scripts/mlsimp-to-geojson.py` to convert each pickle (lists of `[lon, lat, unix_time]` points) and rebuild the originals, writing to `public/data/build/mlsimp/`:
   - `<name>.geojsonl`: input for tippecanoe
   - `<name>.summaries.json`: one row per trajectory, for the table
   - `<name>.tracks.json`: every trajectory's points with times, for playback
2. Tiles each file to `public/tiles/mlsimp/<name>.pmtiles`, with lines in layer `tracks` and every point in layer `points`. Tippecanoe's own line simplification is turned off for the MLSimp files, so the lines appear exactly as MLSimp simplified them. The tiles are only moved into `public/` once every file built, so an interrupted run never leaves a broken file behind.

Trajectory `id` _i_ (its position in the pickle) is the same trajectory in every file. Lines have the properties `id`, `points`, `start` and `end` (unix time); points have `id`, `index`, `points` and `time`.

### The originals

`original.*` holds the unsimplified trajectories (~1000 points each), rebuilt from the raw GeoLife files: the original of trajectory _i_ is the run of raw points from its first to its last simplified point, which MLSimp always keeps. The pickles' timestamps are 1–2 hours behind the raw GeoLife UTC times (Danish local time), so the matching tries both offsets. The original's points are only drawn from zoom 11, except each trajectory's start and end.
