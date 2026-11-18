import { existsSync } from "node:fs";
import path from "node:path";
import { Suspense } from "react";
import MapView from "@/components/map/map";
import { MapProvider } from "@/components/map/map-context";
import { MapLegend } from "@/components/map/legend";
import { MapControls } from "@/components/map/map-controls";
import { SelectionBadge } from "@/components/map/selection-badge";
import { PendingBadge, PendingDim } from "@/components/pending";
import { TrajTable } from "@/components/datatable/trajtable";
import { Sidebar } from "@/components/sidebar/sidebar";
import {
  activeAnalysis,
  parseView,
  RAW_DATASET,
  trajectoryWeek,
} from "@/lib/dataset";
import {
  getStats,
  getTrajectoryIdsForWeek,
  getSummary,
  getSummaryPage,
  parseSel,
  parseSummaryParams,
} from "@/lib/summaries";
import { getSelectedTracks } from "@/lib/tracks";
import { getRawEnds, getRawId, getRawPieces } from "@/lib/raw";
import { getKnn, getKnnOverview } from "@/lib/knn";
import { getRangeOverview } from "@/lib/range";
import { getJoin, getJoinOverview } from "@/lib/join";
import { getClustering, getClusteringOverview } from "@/lib/clustering";
import { listDatasets, listStaleDatasets } from "@/lib/backend-data";
import { Stats } from "@/components/stats";
import { KnnCard } from "@/components/analysis/knn";
import { RangeCard } from "@/components/analysis/range";
import { JoinCard } from "@/components/analysis/join";
import { ClusteringCard } from "@/components/analysis/clustering";
import { HeatmapCard } from "@/components/analysis/heatmap";
import {
  DatasetScores,
  DatasetScoresPending,
} from "@/components/analysis/dataset-scores";
import { ViewProvider } from "@/components/view/view-context";

const PAGE_SIZE = 20;

const rawAvailable = () =>
  existsSync(
    path.join(
      process.cwd(),
      "public",
      "tiles",
      RAW_DATASET,
      "original.pmtiles",
    ),
  );

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    q?: string;
    sort?: string;
    dir?: string;
    sel?: string;
    raw?: string;
    bg?: string;
    qh?: string;
    qhw?: string;
    qr?: string;
    qrw?: string;
    qk?: string;
    qkq?: string;
    qj?: string;
    qjt?: string;
    qc?: string;
    qcc?: string;
    td?: string;
    dp?: string;
    tw?: string;
  }>;
}) {
  const params = await searchParams;

  const datasets = listDatasets();
  const staleDatasets = listStaleDatasets(datasets);
  const view = { ...parseView(params, datasets) };
  const hasRaw = rawAvailable();
  if (!hasRaw) view.raw = false;
  const analysis = activeAnalysis(view);
  const week = trajectoryWeek(view);
  const sel = analysis === "range" ? null : parseSel(params.sel);
  const selected = sel === null ? null : await getSummary(view, sel);
  const selectedTracks = selected
    ? await getSelectedTracks(view, selected.id)
    : null;
  const rawId = selected ? await getRawId(selected.id) : null;
  const rawEnds = rawId === null ? null : await getRawEnds(rawId);
  const rawPieces =
    rawId !== null && view.raw ? await getRawPieces(rawId) : null;

  const knn = await getKnn(view, staleDatasets);
  const knnOverview =
    analysis === "knn"
      ? await getKnnOverview(view, datasets, staleDatasets)
      : null;
  const rangeOverview =
    analysis === "range"
      ? await getRangeOverview(view, datasets, staleDatasets)
      : null;
  const join = analysis === "join" ? await getJoin(view, staleDatasets) : null;
  const joinOverview =
    analysis === "join"
      ? await getJoinOverview(view, datasets, staleDatasets)
      : null;
  const clustering =
    analysis === "clustering" ? await getClustering(view, staleDatasets) : null;
  const clusteringOverview =
    analysis === "clustering"
      ? await getClusteringOverview(view, datasets, staleDatasets)
      : null;
  if (knn && !knn.active) view.knnQuery = "all";
  if (join && !join.active) view.joinTrajectory = "all";
  if (clustering && !clustering.active) view.cluster = "all";
  const stats = await getStats(view);
  const summary =
    analysis === "overview"
      ? await getSummaryPage({
          view,
          sel: selected?.id ?? null,
          pageSize: PAGE_SIZE,
          ...parseSummaryParams(params),
        })
      : null;

  return (
    <ViewProvider
      view={view}
      rawAvailable={hasRaw}
      datasets={datasets}
      staleDatasets={staleDatasets}
    >
      <Sidebar />
      <MapProvider>
        <main className="flex flex-col pb-16 lg:grid lg:pb-0 lg:pl-18 lg:h-screen lg:grid-cols-2">
          <h1 className="sr-only">
            Travis · query-driven trajectory simplification
          </h1>
          <div
            id="map"
            className="flex flex-col gap-4 p-4 pb-0 lg:h-screen lg:pb-4 lg:pr-0"
          >
            <div className="relative h-[60vh] rounded-2xl bg-card shadow-sm lg:h-auto lg:min-h-0 lg:flex-1">
              <MapView
                view={view}
                selected={selected}
                selectedTracks={selectedTracks}
                rawEnds={rawEnds}
                rawPieces={rawPieces}
                knn={knn}
                comparison={join?.comparison ?? clustering?.comparison ?? null}
                trajectoryWeekIds={
                  week !== null
                    ? await getTrajectoryIdsForWeek(view, week)
                    : null
                }
              />
              <MapLegend
                hasSelection={selected !== null}
                hasTaken={
                  clustering?.comparison.members.some(
                    ({ kind }) => kind === "taken",
                  ) ?? false
                }
              />
              <MapControls hasSelection={selected !== null} />
              {selected && <SelectionBadge selected={selected} />}
              <PendingBadge />
              <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                <div className="size-full rounded-2xl shadow-[0_0_0_2rem_var(--background)] ring-1 ring-border ring-inset" />
              </div>
            </div>
          </div>
          <PendingDim className="flex flex-col gap-4 p-4 lg:overflow-y-auto">
            <Stats stats={stats} />
            {analysis === "overview" &&
              view.trajectoryDataset !== "original" &&
              !staleDatasets.includes(view.trajectoryDataset) && (
                <Suspense
                  fallback={
                    <DatasetScoresPending dataset={view.trajectoryDataset} />
                  }
                >
                  <DatasetScores
                    view={view}
                    datasets={datasets}
                    staleDatasets={staleDatasets}
                  />
                </Suspense>
              )}
            {analysis === "knn" && <KnnCard knn={knn} overview={knnOverview} />}
            {analysis === "range" && <RangeCard overview={rangeOverview} />}
            {analysis === "join" && (
              <JoinCard join={join} overview={joinOverview} />
            )}
            {analysis === "clustering" && (
              <ClusteringCard
                clustering={clustering}
                overview={clusteringOverview}
              />
            )}
            {analysis === "heatmap" && <HeatmapCard />}
            {summary && (
              <TrajTable
                {...summary}
                stale={staleDatasets.includes(view.trajectoryDataset)}
              />
            )}
          </PendingDim>
        </main>
      </MapProvider>
    </ViewProvider>
  );
}
