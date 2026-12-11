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
  datasetPatch,
  methodDataset,
  pickedTrajectory,
  splitDataset,
  TEACHER_ARMS,
  showAllClearsSelection,
  type Analysis,
  type Retention,
  type TrajectoryDataset,
  type View,
} from "@/lib/dataset";
import { useSelection, useSetView } from "@/components/view/use-selection";
import type { Floors } from "@/lib/metrics";

type ViewContextValue = {
  view: View;
  change: (patch: Partial<View>, sel?: number | null) => void;
  pending: boolean;
  startTransition: TransitionStartFunction;
  rawAvailable: boolean;
  datasets: TrajectoryDataset[];
  // Datasets whose kNN queries differ from Original's (see listStaleDatasets)
  staleDatasets: TrajectoryDataset[];
  retention: Retention;
  floors: Floors;
  // Datasets made outside the backend, with no scores file
  outside: TrajectoryDataset[];
  studentHeldOut: boolean;
};

const ViewContext = createContext<ViewContextValue | null>(null);

export function ViewProvider({
  view: urlView,
  rawAvailable,
  datasets,
  staleDatasets,
  retention,
  floors,
  outside,
  studentHeldOut,
  children,
}: {
  view: View;
  rawAvailable: boolean;
  datasets: TrajectoryDataset[];
  staleDatasets: TrajectoryDataset[];
  retention: Retention;
  floors: Floors;
  outside: TrajectoryDataset[];
  studentHeldOut: boolean;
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
        floors,
        outside,
        studentHeldOut,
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
  const { view, change, datasets } = useView();
  const sel = useSearchParams().get("sel");
  return (analysis: Analysis) => {
    const selected = sel && /^\d+$/.test(sel) ? Number(sel) : null;
    const sharesSelection = showAllClearsSelection(analysis);
    const current = splitDataset(view.trajectoryDataset);
    const belongs =
      analysis === "teacher"
        ? TEACHER_ARMS.includes(current?.method ?? "")
        : analysis === "student"
          ? current?.method === "STUDENT"
          : true;
    const shown = belongs
      ? null
      : methodDataset(
          analysis,
          current?.rate ?? view.preferredRate ?? "1",
          datasets,
        );
    change(
      {
        ...analysisPatch(analysis, pickedTrajectory(view) ?? selected),
        ...(shown ? datasetPatch(shown) : {}),
      },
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
