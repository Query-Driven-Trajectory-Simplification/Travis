"use client";

import { Layers } from "lucide-react";
import type { ReactNode } from "react";
import { MAP_BUTTON } from "@/components/map/constants";
import { Tip } from "@/components/tip";
import { Checkbox } from "@/components/ui/checkbox";
import { Segmented } from "@/components/ui/segmented";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useView } from "@/components/view/view-context";
import { activeAnalysis } from "@/lib/dataset";
import { cn } from "@/lib/utils";

function LayerToggle({
  label,
  checked,
  disabled = false,
  hint,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  hint?: ReactNode;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Tip content={hint} side="left">
      <label
        className={cn(
          "flex items-center gap-2 rounded-md px-2 py-1.5 text-xs",
          disabled
            ? "cursor-not-allowed text-muted-foreground"
            : "cursor-pointer hover:bg-muted",
        )}
      >
        <Checkbox
          checked={checked}
          disabled={disabled}
          onCheckedChange={(value) => onChange(value === true)}
        />
        {label}
      </label>
    </Tip>
  );
}

export function LayersMenu() {
  const { view, change, rawAvailable } = useView();
  const pointsBlocked =
    view.trajectoryDataset === "original" && activeAnalysis(view) !== "knn";
  const display =
    pointsBlocked && view.trajectoryDisplay === "both"
      ? "routes"
      : pointsBlocked && view.trajectoryDisplay === "points"
        ? "none"
        : view.trajectoryDisplay;
  const showPoints = display === "points" || display === "both";

  return (
    <Popover>
      <PopoverTrigger className={MAP_BUTTON}>
        <Layers className="size-3.5" aria-hidden />
        Layers
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="w-64 gap-0 p-1.5"
        aria-label="Map layers"
      >
        <div className="flex flex-col gap-1.5 px-2 pt-1 pb-2">
          <span className="text-xs text-muted-foreground">
            Draw trajectories as
          </span>
          <Segmented
            label="Draw trajectories as"
            value={display}
            onChange={(next) => change({ trajectoryDisplay: next })}
            options={[
              { value: "none", label: "Off" },
              { value: "routes", label: "Routes" },
              { value: "points", label: "Points", disabled: pointsBlocked },
              { value: "both", label: "Both", disabled: pointsBlocked },
            ]}
            className="w-full"
          />
          {pointsBlocked && (
            <span className="text-xs text-muted-foreground">
              On Original, points only show in kNN: all of it is too much to
              draw.
            </span>
          )}
        </div>
        <LayerToggle
          label="Hide start and end"
          checked={view.hideEndpoints && showPoints && !pointsBlocked}
          disabled={!showPoints || pointsBlocked}
          hint={
            showPoints && !pointsBlocked
              ? "Hides each trajectory's first and last point, which every method keeps."
              : "Turn on Points first."
          }
          onChange={(checked) => change({ hideEndpoints: checked })}
        />
        <LayerToggle
          label="Raw GPS"
          checked={view.raw}
          disabled={!rawAvailable}
          hint={
            !rawAvailable && (
              <>
                Not imported yet. Run <code>bun run import:geolife</code> to add
                it.
              </>
            )
          }
          onChange={(checked) => change({ raw: checked })}
        />
        <div className="my-1 border-t" />
        <LayerToggle
          label="Basemap"
          checked={view.basemap}
          onChange={(checked) => change({ basemap: checked })}
        />
      </PopoverContent>
    </Popover>
  );
}
