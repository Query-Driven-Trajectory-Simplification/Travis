import type { MlsimpRow } from "@/lib/mlsimp";
import { formatNumber } from "@/lib/utils";

export function SelectionBadge({
  selected,
  onClear,
}: {
  selected: MlsimpRow;
  onClear: () => void;
}) {
  return (
    <div className="absolute top-3 left-3 flex items-center gap-3 rounded-lg border bg-card/95 px-3 py-2 text-sm text-card-foreground shadow-md">
      <span>
        Selected: <span className="font-semibold">#{selected.id}</span>
        <span className="ml-2 text-muted-foreground">
          {formatNumber(selected.points)} points
        </span>
      </span>
      <button
        type="button"
        onClick={onClear}
        className="rounded-md border px-2 py-1 hover:bg-muted"
      >
        Show all
      </button>
    </div>
  );
}
