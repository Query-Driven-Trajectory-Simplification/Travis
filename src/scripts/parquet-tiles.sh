#!/bin/sh
# Runs inside the tippecanoe Docker image (bun run parquet:build <folder>)
# Tiles every public/data/parquet/<folder>/*.parquet (columns trajectory_id, t, lat, lon)
# to public/tiles/<folder>/<name>.pmtiles: one line per trajectory in layer "tracks".
# Nothing is dropped: at max zoom every line has every point as a vertex. The selected
# trajectory's points are drawn from the parquet by the app instead.
set -e

name="$1"
src="public/data/parquet/$name"
if [ -z "$name" ] || ! ls "$src"/*.parquet > /dev/null 2>&1; then
  echo "usage: bun run parquet:build <folder>  (needs $src/*.parquet)" >&2
  exit 1
fi
build="public/data/build/$name"
mkdir -p "$build"

# Status line with the time since the build started, so a long run shows where it is
start=$(date +%s)
step() {
  elapsed=$(($(date +%s) - start))
  printf '[%02d:%02d] %s\n' $((elapsed / 60)) $((elapsed % 60)) "$*"
}

for f in "$src"/*.parquet; do
  base="$(basename "$f" .parquet)"
  if [ "$base" = original ]; then
    # Let tippecanoe thin the full data when zoomed out, but keep it exact at max zoom
    simplify="--simplify-only-low-zooms"
  else
    # Show compressed lines exactly as the compression left them
    simplify="--no-line-simplification"
  fi

  # Points are ordered by their row, which is file order: GeoLife has many points in the
  # same second, which time alone would put in any order.
  # -dark-mode: duckdb otherwise asks the terminal for its colours and waits 5 s.
  # 2 threads and no insertion order keep raw GeoLife (25M points) to ~3 GB; with the
  # defaults it runs out of Docker's memory.
  step "$base.parquet: writing lines"
  duckdb -dark-mode -c "
    SET threads = 2;
    SET preserve_insertion_order = false;
    COPY (
      SELECT 'Feature' AS type,
        {layer: 'tracks'} AS tippecanoe,
        {id: trajectory_id, points: count(*), start: min(t), \"end\": max(t)} AS properties,
        {type: 'LineString', coordinates: list([lon, lat] ORDER BY file_row_number)} AS geometry
      FROM read_parquet('$f', file_row_number = true)
      GROUP BY trajectory_id
      HAVING count(*) > 1
    ) TO '$build/$base.geojsonl' (FORMAT json)"

  # -P reads the line-delimited input in parallel
  step "$base.parquet: tiling (tippecanoe reports its own progress)"
  tippecanoe -o "$build/$base.pmtiles" -Z0 -z14 -r1 -P $simplify \
    --no-feature-limit --no-tile-size-limit --force --progress-interval=5 \
    "$build/$base.geojsonl"
  rm "$build/$base.geojsonl"
  step "$base.parquet: done ($(du -h "$build/$base.pmtiles" | cut -f1))"
done

# Only replace the served tiles once every file built
mkdir -p "public/tiles/$name"
mv "$build"/*.pmtiles "public/tiles/$name/"
step "all done: public/tiles/$name/"
