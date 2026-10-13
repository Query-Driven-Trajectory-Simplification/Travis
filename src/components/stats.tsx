import { formatRate, type MlsimpRate } from "@/lib/mlsimp";
import type { DatasetStats } from "@/lib/summaries";
import { formatNumber } from "@/lib/utils";
import { DATASET_COLORS } from "@/components/map/constants";

function Tile({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {note && (
        <div className="text-xs text-muted-foreground tabular-nums">{note}</div>
      )}
    </div>
  );
}

// One row of tiles per dataset on the map, with a kept/removed bar
function DatasetRow({
  stats,
  isOriginal,
}: {
  stats: DatasetStats;
  isOriginal: boolean;
}) {
  const removed = stats.originalPoints - stats.points;
  const keptShare = stats.originalPoints
    ? stats.points / stats.originalPoints
    : 1;
  const color = DATASET_COLORS[stats.dataset];

  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-2 text-sm font-medium">
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: color }}
        />
        {isOriginal ? "Original" : stats.dataset}
      </span>
      <div className="grid grid-cols-3 gap-4">
        <Tile label="Trajectories" value={formatNumber(stats.trajectories)} />
        <Tile
          label="Points"
          value={formatNumber(stats.points)}
          note={
            isOriginal
              ? undefined
              : `of ${formatNumber(stats.originalPoints)} original`
          }
        />
        <Tile
          label="Removed"
          value={isOriginal ? "—" : formatNumber(removed)}
          note={
            isOriginal
              ? undefined
              : `${formatNumber((1 - keptShare) * 100, 1)}% of points`
          }
        />
      </div>
      {!isOriginal && (
        <div
          role="img"
          aria-label={`${formatNumber(keptShare * 100, 1)}% of points kept`}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${keptShare * 100}%`, backgroundColor: color }}
          />
        </div>
      )}
    </div>
  );
}

export function Stats({
  stats,
  rate,
}: {
  stats: DatasetStats[];
  rate: MlsimpRate;
}) {
  return (
    <div className="mb-4 flex flex-col gap-4 rounded-xl border bg-card p-4 text-card-foreground shadow-sm">
      <h2 className="text-lg font-semibold">
        Stats{" "}
        <span className="font-normal text-muted-foreground">
          · {formatRate(rate)}
        </span>
      </h2>
      {stats.map((s) => (
        <DatasetRow
          key={s.dataset}
          stats={s}
          isOriginal={s.dataset === "original"}
        />
      ))}
    </div>
  );
}
