import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSource,
  Map,
  MapLayerMouseEvent,
} from "maplibre-gl";
import { Popup } from "maplibre-gl";
import { useEffect, useRef, type RefObject } from "react";
import type { View } from "@/lib/dataset";
import type { Comparison, MemberKind } from "@/lib/comparison";
import {
  KNN_NEIGHBOUR_COLOR,
  NONE,
  onlyId,
  KNN_LOST_COLOR,
  RANGE_EXTRA_COLOR,
  scoreColor,
  TAKEN_COLOR,
} from "@/components/map/constants";
import {
  COMPARE_FOCUS,
  COMPARE_FOCUS_CASING,
  COMPARE_FOCUS_SIMPLIFIED,
  COMPARE_FOCUS_SIMPLIFIED_CASING,
  COMPARE_HOVER,
  COMPARE_LOST,
  COMPARE_MEMBERS,
  COMPARE_MEMBERS_SIMPLIFIED,
  COMPARE_POINTS,
  COMPARE_TUBES,
} from "@/components/map/layers";
import { useMapContext } from "@/components/map/map-context";
import { useSetView } from "@/components/view/use-selection";
import { useSelect } from "@/components/view/view-context";

const visibility = (visible: boolean) => (visible ? "visible" : "none");

const PICKABLE = [
  COMPARE_FOCUS,
  COMPARE_FOCUS_SIMPLIFIED,
  COMPARE_MEMBERS,
  COMPARE_MEMBERS_SIMPLIFIED,
  COMPARE_LOST,
];

const SIDES = [
  {
    simplified: false,
    property: "id",
    focus: [COMPARE_FOCUS_CASING, COMPARE_FOCUS],
    members: COMPARE_MEMBERS,
  },
  {
    simplified: true,
    property: "trajectory_id",
    focus: [COMPARE_FOCUS_SIMPLIFIED_CASING, COMPARE_FOCUS_SIMPLIFIED],
    members: COMPARE_MEMBERS_SIMPLIFIED,
  },
] as const;

const KIND_LABEL: Record<MemberKind, string> = {
  kept: "",
  new: "<br>new, not on Original",
  lost: "<br>lost, on Original only",
  taken: "<br>neighbour of the medoid, taken by the cluster around",
};

const withIds = (property: string, ids: number[]): FilterSpecification =>
  ids.length === 0 ? NONE : ["in", ["get", property], ["literal", ids]];

export function useComparison(
  mapRef: RefObject<Map | null>,
  loaded: boolean,
  view: View,
  comparison: Comparison | null,
) {
  const { trajectoryDataset, trajectoryDisplay, queryJoin, queryClustering } =
    view;
  const shown = queryJoin || queryClustering ? comparison : null;
  const showRoutes =
    trajectoryDisplay === "routes" || trajectoryDisplay === "both";
  const { hoveredKnn, setHoveredKnn } = useMapContext();
  const select = useSelect();
  const setView = useSetView();
  const fitted = useRef<string | null>(null);
  const viewRef = useRef(view);
  const shownRef = useRef(shown);
  useEffect(() => {
    viewRef.current = view;
    shownRef.current = shown;
  }, [view, shown]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const simplified = trajectoryDataset !== "original";
    const focus = shown?.focus ?? null;
    const lines = shown !== null && showRoutes;
    map.setLayoutProperty(
      COMPARE_LOST,
      "visibility",
      visibility(shown !== null && trajectoryDisplay !== "none"),
    );
    map.setLayoutProperty(
      COMPARE_POINTS,
      "visibility",
      visibility(shown !== null),
    );

    const members = shown?.members ?? [];
    const ids = (kinds: MemberKind[]) =>
      members.filter(({ kind }) => kinds.includes(kind)).map(({ id }) => id);
    const found = ids(["kept", "new", "taken"]);
    const added = ids(["new"]);
    const taken = ids(["taken"]);
    map.setFilter(COMPARE_LOST, withIds("id", ids(["lost"])));
    for (const side of SIDES) {
      const show = visibility(lines && side.simplified === simplified);
      const byId = <T extends string | number>(
        branches: [number[], T][],
        fallback: T,
      ): T | ExpressionSpecification => {
        const used = branches.filter(([list]) => list.length > 0);
        return used.length > 0
          ? ([
              "match",
              ["get", side.property],
              ...used.flat(),
              fallback,
            ] as unknown as ExpressionSpecification)
          : fallback;
      };
      for (const layer of side.focus) {
        map.setLayoutProperty(layer, "visibility", show);
        map.setFilter(layer, focus ? withIds(side.property, [focus.id]) : NONE);
      }
      map.setLayoutProperty(side.members, "visibility", show);
      map.setFilter(side.members, withIds(side.property, found));
      map.setLayoutProperty(
        side.members,
        "line-sort-key",
        byId([[taken, 0]], 1),
      );
      map.setPaintProperty(
        side.members,
        "line-color",
        byId(
          [
            [added, RANGE_EXTRA_COLOR],
            [taken, TAKEN_COLOR],
          ],
          KNN_NEIGHBOUR_COLOR,
        ),
      );
      map.setPaintProperty(
        side.members,
        "line-opacity",
        byId([[taken, 0.55]], 1),
      );
    }
    const tubes = shown?.tubes ?? [];
    map.setLayoutProperty(
      COMPARE_TUBES,
      "visibility",
      visibility(tubes.length > 0),
    );
    map.setFilter(
      COMPARE_TUBES,
      withIds(
        "id",
        tubes.map(({ id }) => id),
      ),
    );
    map.setPaintProperty(
      COMPARE_TUBES,
      "line-color",
      tubes.length > 0
        ? ([
            "match",
            ["get", "id"],
            ...tubes.flatMap(({ id, score }) => [
              id,
              score === null ? KNN_LOST_COLOR : scoreColor(score),
            ]),
            KNN_LOST_COLOR,
          ] as unknown as ExpressionSpecification)
        : KNN_LOST_COLOR,
    );
    const point = (coordinates: number[], kind: string, id: number) => ({
      type: "Feature" as const,
      properties: { kind, id },
      geometry: { type: "Point" as const, coordinates },
    });
    map.getSource<GeoJSONSource>(COMPARE_POINTS)?.setData({
      type: "FeatureCollection",
      features: focus
        ? [
            point(focus.start, "start", focus.id),
            point(focus.end, "end", focus.id),
          ]
        : (shown?.dots ?? [])
            .map(({ id, start, score, weight }) => ({
              ...point(start, "query", id),
              properties: { kind: "query", id, kept: score, weight },
            }))
            .sort(
              (a, b) => (b.properties.kept ?? 1) - (a.properties.kept ?? 1),
            ),
    });

    const key = focus ? `${queryJoin ? "join" : "cluster"}:${focus.id}` : null;
    if (key === null) {
      fitted.current = null;
    } else if (fitted.current !== key && shown?.bbox) {
      fitted.current = key;
      const [west, south, east, north] = shown.bbox;
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: 60, maxZoom: 16 },
      );
    }
  }, [
    mapRef,
    loaded,
    shown,
    showRoutes,
    trajectoryDisplay,
    trajectoryDataset,
    queryJoin,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    map.setLayoutProperty(
      COMPARE_HOVER,
      "visibility",
      visibility(shown !== null && hoveredKnn !== null),
    );
    map.setFilter(
      COMPARE_HOVER,
      shown !== null && hoveredKnn !== null ? onlyId(hoveredKnn) : NONE,
    );
  }, [mapRef, loaded, shown, hoveredKnn]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    const onDot = (event: MapLayerMouseEvent) => {
      const props = event.features?.[0]?.properties;
      if (props?.kind !== "query") return;
      const id = Number(props.id);
      setView(
        viewRef.current.queryJoin
          ? { ...viewRef.current, joinTrajectory: id }
          : { ...viewRef.current, cluster: id },
      );
    };
    const pointer = (cursor: string) => () => {
      map.getCanvas().style.cursor = cursor;
    };
    const onDotEnter = pointer("pointer");
    const onDotLeave = pointer("");

    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });
    const idOf = (event: MapLayerMouseEvent) => {
      const props = event.features?.[0]?.properties;
      const id = props?.id ?? props?.trajectory_id;
      return id === undefined ? null : Number(id);
    };
    const label = (id: number) => {
      const current = shownRef.current;
      if (current?.focus?.id === id)
        return `<strong>${viewRef.current.queryJoin ? "Trajectory" : "Medoid"} #${id}</strong>`;
      const member = current?.members.find((m) => m.id === id);
      return member
        ? `<strong>#${id}</strong>${KIND_LABEL[member.kind]}${member.by === undefined ? "" : ` #${member.by}`}`
        : null;
    };
    const onMove = (event: MapLayerMouseEvent) => {
      const id = idOf(event);
      setHoveredKnn(id);
      map.getCanvas().style.cursor = "pointer";
      const html = id === null ? null : label(id);
      if (html) popup.setLngLat(event.lngLat).setHTML(html).addTo(map);
      else popup.remove();
    };
    const onLeave = () => {
      popup.remove();
      setHoveredKnn(null);
      map.getCanvas().style.cursor = "";
    };
    const onClick = (event: MapLayerMouseEvent) => {
      const id = idOf(event);
      if (id !== null) select(id);
    };

    const onTubeMove = (event: MapLayerMouseEvent) => {
      const id = Number(event.features?.[0]?.properties?.id);
      const tube = shownRef.current?.tubes.find((t) => t.id === id);
      if (!tube) return;
      map.getCanvas().style.cursor = "pointer";
      popup
        .setLngLat(event.lngLat)
        .setHTML(
          `<strong>Cluster around #${id}</strong><br>${tube.size} trajectories` +
            (tube.score === null
              ? ""
              : `<br>best match F1 ${tube.score.toFixed(3)}`),
        )
        .addTo(map);
    };
    const onTubeLeave = () => {
      popup.remove();
      map.getCanvas().style.cursor = "";
    };
    const onTube = (event: MapLayerMouseEvent) => {
      const id = Number(event.features?.[0]?.properties?.id);
      if (Number.isFinite(id)) setView({ ...viewRef.current, cluster: id });
    };
    map.on("mousemove", COMPARE_TUBES, onTubeMove);
    map.on("mouseleave", COMPARE_TUBES, onTubeLeave);
    map.on("click", COMPARE_TUBES, onTube);
    map.on("click", COMPARE_POINTS, onDot);
    map.on("mouseenter", COMPARE_POINTS, onDotEnter);
    map.on("mouseleave", COMPARE_POINTS, onDotLeave);
    for (const layer of PICKABLE) {
      map.on("mousemove", layer, onMove);
      map.on("mouseleave", layer, onLeave);
      map.on("click", layer, onClick);
    }
    return () => {
      map.off("mousemove", COMPARE_TUBES, onTubeMove);
      map.off("mouseleave", COMPARE_TUBES, onTubeLeave);
      map.off("click", COMPARE_TUBES, onTube);
      map.off("click", COMPARE_POINTS, onDot);
      map.off("mouseenter", COMPARE_POINTS, onDotEnter);
      map.off("mouseleave", COMPARE_POINTS, onDotLeave);
      for (const layer of PICKABLE) {
        map.off("mousemove", layer, onMove);
        map.off("mouseleave", layer, onLeave);
        map.off("click", layer, onClick);
      }
      popup.remove();
    };
  }, [mapRef, loaded, setView, setHoveredKnn, select]);
}
