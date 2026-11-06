import type { View } from "./dataset";
import { parquetFile, query } from "./parquet";

export type TrackPoint = [lon: number, lat: number, time: number];

export type SelectedTracks = TrackPoint[];

export async function getSelectedTracks(
  view: View,
  id: number,
): Promise<SelectedTracks | null> {
  const read = async (dataset: string) =>
    (await query(
      `SELECT lon, lat, t::DOUBLE FROM read_parquet($1, file_row_number = true)
       WHERE trajectory_id = $2 ORDER BY file_row_number`,
      [parquetFile(dataset), id],
    )) as TrackPoint[];
  let points = await read(view.trajectoryDataset);
  if (points.length === 0 && view.trajectoryDataset !== "original")
    points = await read("original");
  return points.length > 0 ? points : null;
}
