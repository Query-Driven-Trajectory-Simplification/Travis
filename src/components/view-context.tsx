"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { View } from "@/lib/dataset";
import { useSetView } from "./map/use-selection";

type ViewContextValue = {
  view: View;
  change: (patch: Partial<View>) => void;
};

const ViewContext = createContext<ViewContextValue | null>(null);

export function ViewProvider({
  view: urlView,
  children,
}: {
  view: View;
  children: ReactNode;
}) {
  const setUrlView = useSetView();
  const [view, setView] = useState(urlView);
  const [prevUrlView, setPrevUrlView] = useState(urlView);
  if (JSON.stringify(urlView) !== JSON.stringify(prevUrlView)) {
    setPrevUrlView(urlView);
    setView(urlView);
  }

  const change = (patch: Partial<View>) => {
    const next = { ...view, ...patch };
    setView(next);
    setUrlView(next);
  };

  return (
    <ViewContext.Provider value={{ view, change }}>
      {children}
    </ViewContext.Provider>
  );
}

export function useView() {
  const context = useContext(ViewContext);
  if (!context) throw new Error("useView needs a <ViewProvider>");
  return context;
}
