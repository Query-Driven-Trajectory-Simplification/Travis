"use client";

import { ListRestart, LocateFixed } from "lucide-react";
import { useEffect, useRef } from "react";
import { MAP_BUTTON, MAP_CENTER, MAP_ZOOM } from "@/components/map/constants";
import { LayersMenu } from "@/components/map/layers-menu";
import { useMapContext } from "@/components/map/map-context";
import { Tip } from "@/components/tip";
import { Kbd } from "@/components/ui/kbd";
import { useSelect, useView } from "@/components/view/view-context";
import { activeAnalysis, type Analysis } from "@/lib/dataset";

// Tabs without a query of their own: their "Show all" clears the selected
// trajectory instead, so the selection badge drops its clear button there
export const showAllClearsSelection = (analysis: Analysis) =>
  analysis === "overview" || analysis === "heatmap";

function useShowAll(hasSelection: boolean) {
  const { view, change } = useView();
  const select = useSelect();
  const { activeRangeQuery, setActiveRangeQuery } = useMapContext();
  switch (activeAnalysis(view)) {
    case "overview":
    case "heatmap":
      return {
        label: "Show all trajectories",
        all: !hasSelection,
        run: () => select(null),
      };
    case "knn":
      return {
        label: "Show all queries",
        all: view.knnQuery === "all",
        run: () => change({ knnQuery: "all" }),
      };
    case "range":
      return {
        label: "Show all queries",
        all: activeRangeQuery === null,
        run: () => setActiveRangeQuery(null),
      };
    case "join":
      return {
        label: "Show all trajectories",
        all: view.joinTrajectory === "all",
        run: () => change({ joinTrajectory: "all" }),
      };
    case "clustering":
      return {
        label: "Show all clusters",
        all: view.cluster === "all",
        run: () => change({ cluster: "all" }),
      };
  }
}

function ShowAll({ hasSelection }: { hasSelection: boolean }) {
  const action = useShowAll(hasSelection);
  if (action.all) return null;
  return (
    <Tip
      side="left"
      content={
        <>
          {action.label} <Kbd>Esc</Kbd>
        </>
      }
    >
      <button type="button" onClick={action.run} className={MAP_BUTTON}>
        <ListRestart className="size-3.5" aria-hidden />
        {action.label}
      </button>
    </Tip>
  );
}

function ResetView() {
  const { mapRef, loaded } = useMapContext();
  return (
    <Tip side="left" content="Back to the starting view">
      <button
        type="button"
        disabled={!loaded}
        onClick={() =>
          mapRef.current?.flyTo({
            center: MAP_CENTER,
            zoom: MAP_ZOOM,
            bearing: 0,
            pitch: 0,
          })
        }
        className={MAP_BUTTON}
      >
        <LocateFixed className="size-3.5" aria-hidden />
        Reset view
      </button>
    </Tip>
  );
}

function useFlyHomeWhenCleared(hasSelection: boolean) {
  const { view } = useView();
  const { mapRef, activeRangeQuery } = useMapContext();
  const analysis = activeAnalysis(view);
  const picked =
    hasSelection ||
    (analysis === "knn" && view.knnQuery !== "all") ||
    (analysis === "range" && activeRangeQuery !== null) ||
    (analysis === "join" && view.joinTrajectory !== "all") ||
    (analysis === "clustering" && view.cluster !== "all");
  const keepFrame = analysis === "range" && view.queryRangeWeek !== null;
  const wasPicked = useRef(picked);
  useEffect(() => {
    if (wasPicked.current && !picked && !keepFrame)
      mapRef.current?.flyTo({
        center: MAP_CENTER,
        zoom: MAP_ZOOM,
        bearing: 0,
        pitch: 0,
      });
    wasPicked.current = picked;
  }, [picked, keepFrame, mapRef]);
}

export function MapControls({ hasSelection }: { hasSelection: boolean }) {
  useFlyHomeWhenCleared(hasSelection);
  return (
    <div className="absolute right-4 bottom-4 z-20 flex flex-col items-end gap-2">
      <ShowAll hasSelection={hasSelection} />
      <ResetView />
      <LayersMenu />
    </div>
  );
}
