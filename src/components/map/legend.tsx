"use client";

import { useMapContext } from "@/components/map/map-context";
import { useView } from "@/components/view/view-context";
import { activeAnalysis, datasetLabel } from "@/lib/dataset";
import {
  END_COLOR,
  KNN_LOST_COLOR,
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  QUERY_RANGE_COLOR,
  RANGE_HIT_GRADIENT,
  RAW_COLOR,
  START_COLOR,
  TRACK_COLOR,
} from "@/components/map/constants";

type Swatch = "line" | "dot" | "box";

function Item({
  color,
  swatch,
  label,
}: {
  color: string;
  swatch: Swatch;
  label: string;
}) {
  return (
    <li className="flex items-center gap-2">
      <span
        aria-hidden
        className={
          swatch === "line"
            ? "h-0.5 w-4 rounded-full"
            : swatch === "dot"
              ? "size-2 rounded-full"
              : "size-2.5 rounded-[2px] border"
        }
        style={
          swatch === "box"
            ? { borderColor: color, backgroundColor: `${color}33` }
            : { background: color }
        }
      />
      {label}
    </li>
  );
}

export function MapLegend({ hasSelection }: { hasSelection: boolean }) {
  const { view } = useView();
  const { activeRangeQuery } = useMapContext();
  const analysis = activeAnalysis(view);
  const showRoutes = view.trajectoryDisplay !== "none";

  return (
    <div className="pointer-events-none absolute bottom-4 left-4 z-20 rounded-lg border bg-background/85 px-3 py-2 text-xs text-foreground shadow-[0_2px_8px_rgb(0_0_0/0.35)] backdrop-blur-sm">
      <ul className="flex flex-col gap-1">
        {showRoutes && analysis !== "knn" && (
          <Item
            color={TRACK_COLOR}
            swatch="line"
            label={`Trajectories · ${datasetLabel(view.trajectoryDataset)}`}
          />
        )}
        {analysis === "knn" && (
          <>
            <Item color={KNN_QUERY_COLOR} swatch="line" label="Query" />
            <Item
              color={KNN_NEIGHBOUR_COLOR}
              swatch="line"
              label="Nearest neighbours"
            />
            {view.trajectoryDataset !== "original" && (
              <Item
                color={KNN_LOST_COLOR}
                swatch="line"
                label="Lost · neighbour on Original only"
              />
            )}
          </>
        )}
        {analysis === "range" && (
          <Item color={QUERY_RANGE_COLOR} swatch="box" label="Query region" />
        )}
        {analysis === "range" && activeRangeQuery !== null && (
          <Item
            color={RANGE_HIT_GRADIENT}
            swatch="line"
            label={`Matches of query #${activeRangeQuery}`}
          />
        )}
        {view.raw && <Item color={RAW_COLOR} swatch="line" label="Raw GPS" />}
        {(hasSelection || analysis === "knn") && (
          <>
            <Item color={START_COLOR} swatch="dot" label="Start" />
            <Item color={END_COLOR} swatch="dot" label="End" />
          </>
        )}
      </ul>
    </div>
  );
}
