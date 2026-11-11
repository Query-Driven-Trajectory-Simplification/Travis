"use client";

import { Layers } from "lucide-react";
import { useView } from "@/components/view/view-context";

export function BasemapToggle() {
  const { view, change } = useView();
  return (
    <button
      type="button"
      onClick={() => change({ basemap: !view.basemap })}
      aria-pressed={view.basemap}
      title={view.basemap ? "Hide basemap" : "Show basemap"}
      className="absolute right-4 bottom-4 z-20 flex items-center gap-1.5 rounded-lg border bg-background/85 px-2.5 py-1.5 text-xs text-foreground shadow-[0_2px_8px_rgb(0_0_0/0.35)] backdrop-blur-sm transition-colors hover:bg-muted"
    >
      <Layers className="size-3.5" aria-hidden />
      Basemap {view.basemap ? "on" : "off"}
    </button>
  );
}
