"use client";

import { ListRestart, LocateFixed } from "lucide-react";
import { BasemapToggle } from "@/components/map/basemap-toggle";
import { MAP_BUTTON, MAP_CENTER, MAP_ZOOM } from "@/components/map/constants";
import { useMapContext } from "@/components/map/map-context";
import { useSelect, useView } from "@/components/view/view-context";
import { activeAnalysis } from "@/lib/dataset";

// Tabs without a query of their own: their "Show all" clears the selected
// trajectory instead, so the selection badge drops its clear button there
export const showAllClearsSelection = (
  analysis: ReturnType<typeof activeAnalysis>,
) => analysis === "overview" || analysis === "heatmap";

// The map's version of each analysis card's "Show all …" button
function ShowAll({ hasSelection }: { hasSelection: boolean }) {
  const { view, change } = useView();
  const select = useSelect();
  const { activeRangeQuery, setActiveRangeQuery } = useMapContext();
  const analysis = activeAnalysis(view);
  const action = showAllClearsSelection(analysis)
    ? {
        label: "Show all trajectories",
        all: !hasSelection,
        run: () => select(null),
      }
    : analysis === "knn"
      ? {
          label: "Show all queries",
          all: view.knnQuery === "all",
          run: () => change({ knnQuery: "all" }),
        }
      : analysis === "range"
        ? {
            label: "Show all queries",
            all: activeRangeQuery === null,
            run: () => setActiveRangeQuery(null),
          }
        : analysis === "join"
          ? {
              label: "Show all trajectories",
              all: view.joinTrajectory === "all",
              run: () => change({ joinTrajectory: "all" }),
            }
          : analysis === "clustering"
            ? {
                label: "Show all clusters",
                all: view.cluster === "all",
                run: () => change({ cluster: "all" }),
              }
            : null;
  if (!action) return null;
  return (
    <button
      type="button"
      onClick={action.run}
      disabled={action.all}
      title={action.all ? "Already showing all" : `${action.label} (Esc)`}
      className={MAP_BUTTON}
    >
      <ListRestart className="size-3.5" aria-hidden />
      {action.label}
    </button>
  );
}

function ResetView() {
  const { mapRef, loaded } = useMapContext();
  return (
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
      title="Reset the map to its starting view"
      className={MAP_BUTTON}
    >
      <LocateFixed className="size-3.5" aria-hidden />
      Reset view
    </button>
  );
}

export function MapControls({ hasSelection }: { hasSelection: boolean }) {
  return (
    <div className="absolute right-4 bottom-4 z-20 flex flex-col items-end gap-2">
      <ShowAll hasSelection={hasSelection} />
      <ResetView />
      <BasemapToggle />
    </div>
  );
}
