-- Raw GeoLife (public/data/Geolife/Data/*/Trajectory/*.plt) as one parquet with the same
-- columns as the backend's, one trajectory per .plt file, so tiles:build can tile it.
-- Run by `bun run import:geolife`.
-- Rows stay in file order (like the backend's parquet), so a trajectory's points can be
-- ordered by their row: GeoLife has many points in the same second, so time can't.
-- One thread, so row_number() OVER () numbers the lines in the order they're read.
SET threads = 1;
COPY (
  WITH lines AS (
    SELECT row_number() OVER () AS line, filename, lat, lon,
      epoch(date + time)::BIGINT AS t  -- GeoLife times are UTC
    FROM read_csv(
      'public/data/Geolife/Data/*/Trajectory/*.plt',
      skip = 6, header = false, filename = true,
      columns = {'lat': 'DOUBLE', 'lon': 'DOUBLE', 'zero': 'INTEGER', 'altitude': 'DOUBLE',
                 'days': 'DOUBLE', 'date': 'DATE', 'time': 'TIME'}
    )
  ),
  files AS (
    SELECT filename, (row_number() OVER (ORDER BY filename) - 1)::INTEGER AS trajectory_id
    FROM (SELECT DISTINCT filename FROM lines)
  )
  SELECT trajectory_id, t, lat, lon FROM lines JOIN files USING (filename) ORDER BY line
) TO 'public/data/parquet/geolife_raw/original.parquet';
