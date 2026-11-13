import type { LngLat, TrajectoryRow } from "./dataset";

export type MemberKind = "kept" | "lost" | "new" | "taken";

export type ComparedTrajectory = Pick<
  TrajectoryRow,
  "id" | "points" | "startTime"
> & { kind: MemberKind; by?: number };

export type Comparison = {
  focus: Pick<TrajectoryRow, "id" | "start" | "end"> | null;
  members: ComparedTrajectory[];
  dots: { id: number; start: LngLat; score: number | null; weight: number }[];
  tubes: { id: number; size: number; score: number | null }[];
  bbox: TrajectoryRow["bbox"] | null;
};

export const EMPTY_COMPARISON: Comparison = {
  focus: null,
  members: [],
  dots: [],
  tubes: [],
  bbox: null,
};

export function compared(
  rows: TrajectoryRow[],
  ids: number[],
  kind: MemberKind,
): ComparedTrajectory[] {
  return ids.flatMap((id) => {
    const row = rows[id];
    return row
      ? [{ id, kind, points: row.points, startTime: row.startTime }]
      : [];
  });
}

export function boundsOf(
  rows: TrajectoryRow[],
  ids: number[],
): TrajectoryRow["bbox"] | null {
  const boxes = ids.flatMap((id) => (rows[id] ? [rows[id].bbox] : []));
  if (boxes.length === 0) return null;
  return [
    Math.min(...boxes.map((box) => box[0])),
    Math.min(...boxes.map((box) => box[1])),
    Math.max(...boxes.map((box) => box[2])),
    Math.max(...boxes.map((box) => box[3])),
  ];
}
