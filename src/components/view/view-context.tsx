"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  useTransition,
  type ReactNode,
  type TransitionStartFunction,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  analysisPatch,
  pickedTrajectory,
  showAllClearsSelection,
  type Analysis,
  type Retention,
  type TrajectoryDataset,
  type View,
} from "@/lib/dataset";
import { useSelection, useSetView } from "@/components/view/use-selection";

type ViewContextValue = {
  view: View;
  change: (patch: Partial<View>, sel?: number | null) => void;
  pending: boolean;
  startTransition: TransitionStartFunction;
  rawAvailable: boolean;
  datasets: TrajectoryDataset[];
  // Datasets from an older backend run (see listStaleDatasets)
  staleDatasets: TrajectoryDataset[];
  retention: Retention;
};

const ViewContext = createContext<ViewContextValue | null>(null);

export function ViewProvider({
  view: urlView,
  rawAvailable,
  datasets,
  staleDatasets,
  retention,
  children,
}: {
  view: View;
  rawAvailable: boolean;
  datasets: TrajectoryDataset[];
  staleDatasets: TrajectoryDataset[];
  retention: Retention;
  children: ReactNode;
}) {
  const setUrlView = useSetView();
  const [pending, startTransition] = useTransition();
  const [view, setView] = useState(urlView);
  const [prevUrlView, setPrevUrlView] = useState(urlView);
  if (JSON.stringify(urlView) !== JSON.stringify(prevUrlView)) {
    setPrevUrlView(urlView);
    setView(urlView);
  }

  const change = (patch: Partial<View>, sel?: number | null) => {
    const next = { ...view, ...patch };
    setView(next);
    startTransition(() => setUrlView(next, sel));
  };

  return (
    <ViewContext.Provider
      value={{
        view,
        change,
        pending,
        startTransition,
        rawAvailable,
        datasets,
        staleDatasets,
        retention,
      }}
    >
      {children}
    </ViewContext.Provider>
  );
}

export function useView() {
  const context = useContext(ViewContext);
  if (!context) throw new Error("useView needs a <ViewProvider>");
  return context;
}

export function useSwitchAnalysis() {
  const { view, change } = useView();
  const sel = useSearchParams().get("sel");
  return (analysis: Analysis) => {
    const selected = sel && /^\d+$/.test(sel) ? Number(sel) : null;
    const sharesSelection = showAllClearsSelection(analysis);
    change(
      analysisPatch(analysis, pickedTrajectory(view) ?? selected),
      sharesSelection ? selected : null,
    );
  };
}

export function useSelect() {
  const { startTransition } = useView();
  const select = useSelection();
  return useCallback(
    (id: number | null) => startTransition(() => select(id)),
    [startTransition, select],
  );
}
