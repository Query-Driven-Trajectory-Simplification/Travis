"use client";

import type {
  ErrorEvent,
  GeoJSONSource,
  Map,
  MapSourceDataEvent,
} from "maplibre-gl";
import {
  createContext,
  useCallback,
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
  loading: string[];
  track: <T>(what: string, promise: Promise<T>) => Promise<T>;
  loadSource: (what: string, sourceId: string, url: string) => void;
  activeRangeQuery: number | null;
  setActiveRangeQuery: (query: number | null) => void;
  // The kNN trajectory under the mouse, on the map or in the list
  hoveredKnn: number | null;
  setHoveredKnn: (id: number | null) => void;
};

const MapContext = createContext<MapContextValue | null>(null);

export function MapProvider({ children }: { children: ReactNode }) {
  const mapRef = useRef<Map | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState<string[]>([]);
  const [activeRangeQuery, setActiveRangeQuery] = useState<number | null>(null);
  const [hoveredKnn, setHoveredKnn] = useState<number | null>(null);

  const track = useCallback(
    <T,>(what: string, promise: Promise<T>): Promise<T> => {
      setLoading((items) => [...items, what]);
      const done = () =>
        setLoading((items) => {
          const index = items.indexOf(what);
          return index === -1
            ? items
            : [...items.slice(0, index), ...items.slice(index + 1)];
        });
      promise.then(() => {
        const map = mapRef.current;
        if (!map) return done();
        map.once("idle", done);
        map.triggerRepaint();
      }, done);
      return promise;
    },
    [],
  );

  const loadSource = useCallback(
    (what: string, sourceId: string, url: string) => {
      const map = mapRef.current;
      const source = map?.getSource<GeoJSONSource>(sourceId);
      if (!map || !source) return;
      track(
        what,
        new Promise<void>((resolve, reject) => {
          const finish = (error?: unknown) => {
            map.off("sourcedata", onData);
            map.off("error", onError);
            clearTimeout(timeout);
            if (error) reject(error);
            else resolve();
          };
          const onData = (event: MapSourceDataEvent) => {
            if (event.sourceId === sourceId && event.isSourceLoaded) finish();
          };
          const onError = (event: ErrorEvent & { sourceId?: string }) => {
            if (event.sourceId === sourceId) finish(event.error);
          };
          const timeout = setTimeout(finish, 60_000);
          map.on("sourcedata", onData);
          map.on("error", onError);
          source.setData(url);
        }),
      ).catch((error) => console.error(`Couldn't load ${what}`, error));
    },
    [track],
  );

  const value = useMemo(
    () => ({
      mapRef,
      loaded,
      setLoaded,
      loading,
      track,
      loadSource,
      activeRangeQuery,
      setActiveRangeQuery,
      hoveredKnn,
      setHoveredKnn,
    }),
    [loaded, loading, track, loadSource, activeRangeQuery, hoveredKnn],
  );
  return <MapContext.Provider value={value}>{children}</MapContext.Provider>;
}

export function useMapContext() {
  const context = useContext(MapContext);
  if (!context) throw new Error("useMapContext needs a <MapProvider>");
  return context;
}
