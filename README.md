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

| File                                                | Contents                                                                                                     |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `trajectories_<dataset>.parquet`                    | The simplified trajectories (`trajectory_id`, `t`, `lat`, `lon`)                                             |
| `knn_original.parquet`, `knn_<dataset>.parquet`     | Neighbours per query (`query_trajectory_id`, `rank`, `neighbor_trajectory_id`)                               |
| `range_queries.parquet`                             | The range query boxes (`query_index`, `t_min`, `t_max`, corner `lon` and `lat` lists)                        |
| `range_original.parquet`, `range_<dataset>.parquet` | Matches per range query (`query_index`, `trajectory_id`)                                                     |
| `join_original.parquet`, `join_<dataset>.parquet`   | Trajectory pairs within the join distance (`first_trajectory_id`, `second_trajectory_id`)                    |
| `timing_<dataset>.parquet`                          | Seconds per stage it took to make the dataset (`stage`, `seconds`), shown as Time                            |
| `scores_<dataset>.parquet`                          | Test scores (`metric`, `value`, `floor`, `normalized`): the normalised scores and J4 methods are compared on |

`<dataset>` is `<method>_<rate>pct`, with `_a<alpha>` for allocation exponents
other than 1. Teacher arms (`BUDGET_*`) are grouped under Teacher and
`STUDENT` under Student; turn them on in the backend's `teacher.json` and
`student.json`. The frontend compares each dataset's answers with `_original`
and shows per-query and aggregate scores. Pick a method and rate under Data to
show those simplified trajectories on the map. The methods and rates come from
the `trajectories_<dataset>.parquet` files in `BACKEND_DATA_DIR`, so new
backend results show up without changing the frontend.

### Teacher and Student

The Teacher tab reads the trace the backend writes per budget share when the
teacher is enabled and `export_results` is set:

| File                                     | Contents                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------- |
| `teacher_trajectories_<rate>pct.parquet` | Per trajectory: cap, equal, curve and final budget, recipe at each step      |
| `teacher_curves_<rate>pct.parquet`       | Per trajectory and budget: best value, its recipe, RDP's value               |
| `teacher_steps_<rate>pct.parquet`        | J_T and normalised terms after each arm, loop pass and refine or trade round |
| `teacher_moves_<rate>pct.parquet`        | Every accepted recipe switch, knot move and point trade                      |

Its table "Where the gain comes from" lists RDP on an equal split, the best
baseline, each teacher arm and the student with scores and time at one budget
share. Teacher arms without a `timing_` file take their time from
`teacher_steps_`. Picking a trajectory shows its value curve and how the
teacher changed it step by step: points, recipe, knot moves, trades and their
J_T gain.

The Student tab needs `student.model` set in the backend config:
`student_trajectories_<rate>pct.parquet` holds each trajectory's predicted
budget and selector weights, and `student_training.csv` the loss per epoch.
It shows how much of the teacher's gain the student keeps at every share and
at what time, then Stage 1 (loss, budgets against the teacher's) and Stage 2
(loss, selector weights). Picking a trajectory puts the student's budget on
the teacher's value curve; its list has the largest budget errors. The student
is trained on half of the pipeline's database, so its scores are marked as not
held out.

Teacher's panes are Steps and Trajectories, Student's Stages and
Trajectories; both take the budget share from the data bar. Overview shows
J4 and the four normalised scores by budget share, then every method at one
share.
Recipe, knot move, trade, where-at and selector are explained where they are
used. Value curves are drawn as a multiple of RDP at the equal split.
Times are wall-clock on the whole database: teacher arms leave out building
their training queries, the student its training.

Each chart's download button saves it as an SVG with its title and legend.

### Scores

Methods are compared on normalised scores: (value − floor) / (1 − floor), where
the floor keeps only each trajectory's endpoints, so 0 is endpoints only and 1
is Original. J4, the headline, is the mean of normalised kNN, Range, Where-at
and Join (Join averaged over its distance thresholds). They come from
`scores_<dataset>.parquet`:

- kNN: Recall@k, averaged over the queries.
- Range: F1 between the trajectories each box finds on Original and on the
  dataset, averaged over the queries.
- Where-at: how close the simplified trajectory is at sampled times.
- Join: F1 between each held-out query trajectory's partners on Original and
  on the dataset, averaged over the queries.

Methods made outside the backend (MLSimp, RL4) have no scores file: their kNN,
Range and Join are computed from their answer files and normalised with the
same floor, and they have no Where-at or J4. Single queries and trajectories
in the kNN, Range and Join tabs keep raw scores. A dataset whose kNN queries
differ from Original's was answered on other queries and is left out.

The Teacher tab's training terms are normalised the same way on the teacher's
own training queries. The rate `s` is the budget share of interior points; the
share of all points kept is shown next to it.

`original.parquet` remains local to the frontend because the vector tiles are
built from it. Server-side trajectory reads can instead use
`BACKEND_ORIGINAL_PARQUET`, for example:

```env
BACKEND_ORIGINAL_PARQUET=C:/Users/nicol/Documents/GitHub/Backend/data/geolife.parquet
```
