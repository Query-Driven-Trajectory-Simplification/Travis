#!/bin/sh
# Runs inside the tippecanoe Docker image (bun run mlsimp:build)
set -e

python3 src/scripts/mlsimp-to-geojson.py

for f in public/data/build/mlsimp/*.geojsonl; do
  if [ "$(basename "$f")" = original.geojsonl ]; then
    # ~2M points: let tippecanoe thin the lines when zoomed out, but keep them exact at max zoom
    simplify="--simplify-only-low-zooms"
  else
    # Show the simplified lines exactly as MLSimp left them
    simplify="--no-line-simplification"
  fi
  tippecanoe -o "${f%.geojsonl}.pmtiles" -Z0 -z14 -r1 $simplify \
    --no-feature-limit --no-tile-size-limit --force -q "$f"
done

# Only replace the served tiles once every file built
mkdir -p public/tiles/mlsimp
mv public/data/build/mlsimp/*.pmtiles public/tiles/mlsimp/
