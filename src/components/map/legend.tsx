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
  QUERY_RANGE_COLOR,
  RANGE_EXTRA_COLOR,
  RANGE_HIT_COLOR,
  RAW_COLOR,
  SCORE_GRADIENT,
  START_COLOR,
  TAKEN_COLOR,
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

export function MapLegend({
  hasSelection,
  hasTaken,
}: {
  hasSelection: boolean;
  hasTaken: boolean;
}) {
  const { view } = useView();
  const { activeRangeQuery } = useMapContext();
  const analysis = activeAnalysis(view);
  const showRoutes = view.trajectoryDisplay !== "none";
  const simplified = view.trajectoryDataset !== "original";
  const comparing = analysis === "join" || analysis === "clustering";
  const picked =
    (analysis === "join" && view.joinTrajectory !== "all") ||
    (analysis === "clustering" && view.cluster !== "all");

  return (
    <div className="pointer-events-none absolute bottom-4 left-4 z-20 rounded-lg border bg-background/85 px-3 py-2 text-xs text-foreground shadow-[0_2px_8px_rgb(0_0_0/0.35)] backdrop-blur-sm">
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
            swatch="line"
            label="Query · Recall@k, 0 → 1"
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
              swatch="line"
              label="Query · Recall, 0 → 1"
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
            <Item
              color={SCORE_GRADIENT}
              swatch="dot"
              label="Trajectory · F1, 0 → 1"
            />
            <Item
              color={KNN_LOST_COLOR}
              swatch="dot"
              label="Larger dot · more partners on Original"
            />
          </>
        )}
        {analysis === "clustering" && !picked && (
          <Item
            color={simplified ? SCORE_GRADIENT : KNN_LOST_COLOR}
            swatch="line"
            label={
              simplified
                ? "Cluster · 150 m either side of the medoid route, F1 0 → 1"
                : "Cluster · 150 m either side of the medoid route"
            }
          />
        )}
        {comparing && picked && (
          <>
            <Item
              color={KNN_QUERY_COLOR}
              swatch="line"
              label={analysis === "join" ? "Trajectory" : "Medoid"}
            />
            <Item
              color={KNN_NEIGHBOUR_COLOR}
              swatch="line"
              label={
                analysis === "join"
                  ? simplified
                    ? "Partners · also on Original"
                    : "Partners · within the join distance"
                  : simplified
                    ? "Members · also in Original's cluster"
                    : "Members"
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
            {analysis === "clustering" && hasTaken && (
              <Item
                color={TAKEN_COLOR}
                swatch="line"
                label="Neighbour of the medoid · in an earlier cluster"
              />
            )}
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
