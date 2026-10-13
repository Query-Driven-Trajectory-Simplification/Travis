"use client";

import type { Map } from "maplibre-gl";
import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

type MapContextValue = {
  mapRef: RefObject<Map | null>;
  loaded: boolean;
  setLoaded: (loaded: boolean) => void;
};

const MapContext = createContext<MapContextValue | null>(null);

export function MapProvider({ children }: { children: ReactNode }) {
  const mapRef = useRef<Map | null>(null);
  const [loaded, setLoaded] = useState(false);
  const value = useMemo(() => ({ mapRef, loaded, setLoaded }), [loaded]);
  return <MapContext.Provider value={value}>{children}</MapContext.Provider>;
}

export function useMapContext() {
  const context = useContext(MapContext);
  if (!context) throw new Error("useMapContext needs a <MapProvider>");
  return context;
}
