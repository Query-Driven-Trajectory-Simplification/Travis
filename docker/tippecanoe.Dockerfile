FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential git ca-certificates curl libsqlite3-dev zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch 2.79.0 https://github.com/felt/tippecanoe.git /src \
    && make -C /src -j"$(nproc)" && make -C /src install
# duckdb reads the .parquet files (src/scripts/parquet-tiles.sh)
RUN curl -fsSL "https://github.com/duckdb/duckdb/releases/download/v1.5.6/duckdb_cli-linux-$(dpkg --print-architecture).gz" \
      | gunzip > /usr/local/bin/duckdb && chmod +x /usr/local/bin/duckdb

FROM ubuntu:24.04
# python3 converts the MLSimp .pickle files to GeoJSON (src/scripts/mlsimp-to-geojson.py)
RUN apt-get update && apt-get install -y --no-install-recommends libsqlite3-0 zlib1g python3 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /usr/local/bin/tippecanoe* /usr/local/bin/tile-join /usr/local/bin/duckdb /usr/local/bin/
WORKDIR /data
