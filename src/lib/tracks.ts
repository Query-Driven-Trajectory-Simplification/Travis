import { fileName, shownVersions, type Version, type View } from "./dataset";
import { parquetFile, query } from "./parquet";

export type TrackPoint = [lon: number, lat: number, time: number];

export type SelectedTracks = { version: Version; points: TrackPoint[] }[];

export async function getSelectedTracks(
  view: View,
  id: number,
): Promise<SelectedTracks | null> {
  const versions: Version[] = [
    "original",
    ...shownVersions(view).filter((version) => version !== "original"),
  ];
  const tracks = await Promise.all(
    versions.map(async (version) => ({
      version,
      points: (await query(
        `SELECT lon, lat, t::DOUBLE FROM read_parquet($1, file_row_number = true)
         WHERE trajectory_id = $2 ORDER BY file_row_number`,
        [parquetFile(fileName(version, view.rate)), id],
      )) as TrackPoint[],
    })),
  );
  return tracks.every((track) => track.points.length > 0) ? tracks : null;
}
