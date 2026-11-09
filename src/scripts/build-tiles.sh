#!/bin/sh
set -e

name="$1"
src="public/data/parquet/$name"

# Files to tile. $ORIGINAL (set by build-tiles.ts) replaces $src/original.parquet.
set --
for f in "$src"/*.parquet; do
  [ -e "$f" ] || continue
  if [ -n "$ORIGINAL" ] && [ "$(basename "$f")" = original.parquet ]; then
    continue
  fi
  set -- "$@" "$f"
done
if [ -n "$ORIGINAL" ]; then
  set -- "$ORIGINAL" "$@"
fi

if [ -z "$name" ] || [ $# -eq 0 ]; then
  echo "usage: bun run tiles:build <folder>  (needs $src/*.parquet)" >&2
  exit 1
fi
build="public/data/build/$name"
rm -rf "$build"
mkdir -p "$build"

start=$(date +%s)
step() {
  elapsed=$(($(date +%s) - start))
  printf '[%02d:%02d] %s\n' $((elapsed / 60)) $((elapsed % 60)) "$*"
}

for f in "$@"; do
  if [ "$f" = "$ORIGINAL" ]; then
    base=original
  else
    base="$(basename "$f" .parquet)"
  fi
  if [ "$base" = original ]; then
    simplify="--simplify-only-low-zooms"
  else
    simplify="--no-line-simplification"
  fi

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

  step "$base.parquet: tiling (tippecanoe reports its own progress)"
  tippecanoe -o "$build/$base.pmtiles" -Z0 -z14 -r1 -P $simplify \
    --no-feature-limit --no-tile-size-limit --force --progress-interval=5 \
    "$build/$base.geojsonl"
  rm "$build/$base.geojsonl"
  step "$base.parquet: done ($(du -h "$build/$base.pmtiles" | cut -f1))"
done

mkdir -p public/tiles
rm -rf "public/tiles/$name"
mv "$build" "public/tiles/$name"
step "all done: public/tiles/$name/"
