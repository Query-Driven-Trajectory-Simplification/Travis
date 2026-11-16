import { useEffect, useRef } from "react";
import { useMapContext } from "@/components/map/map-context";
import { useSelect, useView } from "@/components/view/view-context";
import type { TrajectoryRow } from "@/lib/dataset";

// Esc undoes the latest pick:
// the selected trajectory first, then the range query, then the kNN query,
// join trajectory or cluster (back to all of them).
export function useDeselect(selected: TrajectoryRow | null) {
  const { view, change } = useView();
  const select = useSelect();
  const { activeRangeQuery, setActiveRangeQuery } = useMapContext();

  const deselect = useRef<() => boolean>(() => false);
  useEffect(() => {
    deselect.current = () => {
      if (selected !== null) {
        select(null);
        return true;
      }
      if (view.queryRange && activeRangeQuery !== null) {
        setActiveRangeQuery(null);
        return true;
      }
      if (view.queryKnn && view.knnQuery !== "all") {
        change({ knnQuery: "all" });
        return true;
      }
      if (view.queryJoin && view.joinTrajectory !== "all") {
        change({ joinTrajectory: "all" });
        return true;
      }
      if (view.queryClustering && view.cluster !== "all") {
        change({ cluster: "all" });
        return true;
      }
      return false;
    };
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Leave Esc to text fields, e.g. to clear a search
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (deselect.current()) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
