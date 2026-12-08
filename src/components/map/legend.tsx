"use client";

import { useMapContext } from "@/components/map/map-context";
import { useView } from "@/components/view/view-context";
import { activeAnalysis, datasetLabel } from "@/lib/dataset";
import {
  END_COLOR,
  KNN_LOST_COLOR,
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  LOST_DASH,
  ORIGINAL_ROUTE_COLOR,
  QUERY_RANGE_COLOR,
  RANGE_EXTRA_COLOR,
  RANGE_HIT_COLOR,
  RAW_COLOR,
  SCORE_GRADIENT,
  START_COLOR,
  TRACK_COLOR,
} from "@/components/map/constants";

type Swatch = "line" | "dot" | "box" | "ramp";

function Item({
  color,
  swatch,
  label,
}: {
  color: string;
  swatch: Swatch;
  label: string;
}) {
  if (swatch === "ramp")
    return (
      <li className="flex flex-col gap-1">
        {label}
        <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
          0
          <span
            aria-hidden
            className="h-1.5 w-20 rounded-full"
            style={{ background: color }}
          />
          1
        </span>
      </li>
    );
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
  const simplified = view.trajectoryDataset !== "original";
  const comparing = analysis === "join";
  const picked = analysis === "join" && view.joinTrajectory !== "all";
  const scored =
    (analysis === "knn" && view.knnQuery === "all") ||
    (analysis === "range" &&
      view.queryRangeWeek === null &&
      activeRangeQuery === null) ||
    (analysis === "join" && !picked);
  const of = simplified ? ` of ${datasetLabel(view.trajectoryDataset)}` : "";

  return (
    <div className="pointer-events-none absolute bottom-4 left-4 z-20 rounded-lg border bg-background/85 px-3 py-2 text-xs text-foreground shadow-float backdrop-blur-sm">
      {scored && !simplified && (
        <p className="mb-1.5 max-w-56 text-warning">
          Original scores 1 everywhere. Pick a method in the table to colour by
          its score.
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {showRoutes &&
          analysis !== "knn" &&
          !comparing &&
          !(analysis === "range" && activeRangeQuery !== null) && (
            <Item
              color={TRACK_COLOR}
              swatch={view.trajectoryDisplay === "points" ? "dot" : "line"}
              label={`${view.trajectoryDisplay === "points" ? "Points" : "Trajectories"} · ${datasetLabel(view.trajectoryDataset)}`}
            />
          )}
        {analysis === "knn" && view.knnQuery === "all" && (
          <Item
            color={SCORE_GRADIENT}
            swatch="ramp"
            label={`Query · Recall@k${of}`}
          />
        )}
        {analysis === "knn" && view.knnQuery !== "all" && (
          <>
            <Item color={KNN_QUERY_COLOR} swatch="line" label="Query" />
            <Item
              color={KNN_NEIGHBOUR_COLOR}
              swatch="line"
              label="Nearest neighbours"
            />
            {view.trajectoryDataset !== "original" && (
              <Item
                color={LOST_DASH()}
                swatch="line"
                label="Lost · neighbour on Original only"
              />
            )}
          </>
        )}
        {analysis === "range" &&
          (view.queryRangeWeek !== null || activeRangeQuery !== null ? (
            <Item color={QUERY_RANGE_COLOR} swatch="box" label="Query region" />
          ) : (
            <Item
              color={SCORE_GRADIENT}
              swatch="ramp"
              label={`Query · F1${of}`}
            />
          ))}
        {analysis === "range" && activeRangeQuery !== null && (
          <Item
            color={RANGE_HIT_COLOR}
            swatch="line"
            label={
              view.trajectoryDataset === "original"
                ? `Matches of query #${activeRangeQuery}`
                : `Kept · matches of query #${activeRangeQuery}`
            }
          />
        )}
        {analysis === "range" &&
          activeRangeQuery !== null &&
          view.trajectoryDataset !== "original" && (
            <>
              <Item
                color={LOST_DASH()}
                swatch="line"
                label="Lost · match on Original only"
              />
              <Item
                color={RANGE_EXTRA_COLOR}
                swatch="line"
                label="New · not a match on Original"
              />
            </>
          )}
        {analysis === "join" && !picked && (
          <>
            {simplified && (
              <Item
                color={SCORE_GRADIENT}
                swatch="ramp"
                label={`Trajectory · F1${of}`}
              />
            )}
            <Item
              color={KNN_LOST_COLOR}
              swatch="dot"
              label="Larger dot · more partners on Original"
            />
          </>
        )}
        {comparing && picked && (
          <>
            <Item color={KNN_QUERY_COLOR} swatch="line" label="Trajectory" />
            <Item
              color={KNN_NEIGHBOUR_COLOR}
              swatch="line"
              label={
                simplified
                  ? "Partners · also on Original"
                  : "Partners · within the join distance"
              }
            />
            {simplified && (
              <>
                <Item
                  color={RANGE_EXTRA_COLOR}
                  swatch="line"
                  label="New · not on Original"
                />
                <Item
                  color={LOST_DASH()}
                  swatch="line"
                  label="Lost · on Original only"
                />
              </>
            )}
          </>
        )}
        {hasSelection && simplified && (
          <>
            <Item color={TRACK_COLOR} swatch="dot" label="Kept points" />
            <Item
              color={LOST_DASH(ORIGINAL_ROUTE_COLOR)}
              swatch="line"
              label="Original route"
            />
          </>
        )}
        {view.raw && <Item color={RAW_COLOR} swatch="line" label="Raw GPS" />}
        {(hasSelection ||
          (analysis === "knn" && view.knnQuery !== "all") ||
          (comparing && picked)) && (
          <>
            <Item color={START_COLOR} swatch="dot" label="Start" />
            <Item color={END_COLOR} swatch="dot" label="End" />
          </>
        )}
      </ul>
    </div>
  );
}
