# Travis

```bash
bun i
bun dev
```

Open http://localhost:3000.

Before committing, run `bun run typecheck`, `bun run lint` and `bun run format:check` (`bun run format` fixes formatting).

## Data

The app displays original or backend-generated filtered trajectories and analyses. The
original dataset is kept in `public/data/parquet/<DATASET>/`:

- `original.parquet`: the uncompressed trajectories

The file has the columns `trajectory_id`, `t` (unix time), `lat` and `lon`.
The server reads the trajectory list and stats from this file with DuckDB.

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

This creates `public/tiles/geolife/original.pmtiles` with one line per
trajectory in layer `tracks`. When `BACKEND_ORIGINAL_PARQUET` is set in
`.env.local`, the tiles are made straight from that file, so the map's
trajectory ids match the backend output. Run it again after the backend
regenerates `geolife.parquet`, then restart `bun dev`. The selected trajectory's points are drawn from
the parquet, not the tiles.

### Raw data

The map's Layers › Raw GPS toggle draws `public/data/parquet/<DATASET>_raw/original.parquet` (same columns, tiled with `tiles:build <DATASET>_raw`) under everything else. With a trajectory selected, it shows only the raw trajectory that one was cut from, split into the pieces the backend kept and dropped. Raw trajectories are only drawn: they aren't in the trajectory list and can't be selected.

For GeoLife, extract it to `public/data/Geolife/Data` and run:

```bash
bun run import:geolife
```

This converts every `.plt` file to `public/data/parquet/geolife_raw/original.parquet`, one trajectory per file, then tiles it with `tiles:build`. Run `bun run check:raw` to check that every trajectory maps to its raw file in order.

### Backend output

The kNN, Range and Join tabs read backend-generated files from
`BACKEND_DATA_DIR`. For example, on Windows:

```env
BACKEND_DATA_DIR=C:/Users/nicol/Documents/GitHub/Backend/data/output/geolife
```

The backend writes only Parquet files, and the frontend reads them with DuckDB
at request time. Rerun the backend and refresh the frontend to see new
results; no copying is needed.

| File                                                | Contents                                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `trajectories_<dataset>.parquet`                    | The simplified trajectories (`trajectory_id`, `t`, `lat`, `lon`)                          |
| `knn_original.parquet`, `knn_<dataset>.parquet`     | Neighbours per query (`query_trajectory_id`, `rank`, `neighbor_trajectory_id`)            |
| `range_queries.parquet`                             | The range query boxes (`query_index`, `t_min`, `t_max`, corner `lon` and `lat` lists)     |
| `range_original.parquet`, `range_<dataset>.parquet` | Matches per range query (`query_index`, `trajectory_id`)                                  |
| `join_original.parquet`, `join_<dataset>.parquet`   | Trajectory pairs within the join distance (`first_trajectory_id`, `second_trajectory_id`) |

`<dataset>` is `<method>_<rate>pct`, with `_a<alpha>` for allocation exponents
other than 1. Teacher arms (`BUDGET_*`) are grouped under Teacher and
`STUDENT` under Student; turn them on in the backend's `teacher.json` and
`student.json`. The backend's clustering files are ignored. The frontend compares each dataset's answers with `_original`
and shows per-query and aggregate scores. Pick a method and rate under Data to
show those simplified trajectories on the map. The methods and rates come from
the `trajectories_<dataset>.parquet` files in `BACKEND_DATA_DIR`, so new
backend results show up without changing the frontend.
The current range and heatmap files are still computed on the original
trajectories; the UI labels that distinction explicitly.

### Scores

Scores follow the paper's quality measures and are raw, not normalised:

- kNN: Recall@k, averaged over the queries.
- Range: F1 between the trajectories each box finds on Original and on the
  dataset, averaged over the queries.
- Join: F1 between each trajectory's join partners on Original and on the
  dataset, averaged over the trajectories.

Normalised scores and J4 need the endpoints-only scores and where-at results,
which the backend doesn't export yet. The rate `s` is the budget share of
interior points; the share of all points kept is shown next to it.

The heatmap generator writes `heatmap.geojson.gz` to the backend repository's
`output/geojson` directory; the frontend decompresses it automatically.
`original.parquet` remains local to the frontend because the vector tiles are
built from it. Server-side trajectory reads can instead use
`BACKEND_ORIGINAL_PARQUET`, for example:

```env
BACKEND_ORIGINAL_PARQUET=C:/Users/nicol/Documents/GitHub/Backend/data/geolife.parquet
```
