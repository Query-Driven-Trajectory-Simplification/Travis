"use client";

import { Layers } from "lucide-react";
import { useView } from "@/components/view/view-context";
import { MAP_BUTTON } from "@/components/map/constants";

export function BasemapToggle() {
  const { view, change } = useView();
  return (
    <button
      type="button"
      onClick={() => change({ basemap: !view.basemap })}
      aria-pressed={view.basemap}
      title={view.basemap ? "Hide basemap" : "Show basemap"}
      className={MAP_BUTTON}
    >
      <Layers className="size-3.5" aria-hidden />
      Basemap {view.basemap ? "on" : "off"}
    </button>
  );
}
