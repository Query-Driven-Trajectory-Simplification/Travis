import { existsSync } from "node:fs";
import path from "node:path";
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
  methodFamily,
  parseView,
  RAW_DATASET,
  splitDataset,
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
import { listDatasets } from "@/lib/backend-data";
import { listStaleDatasets } from "@/lib/backend-parquet";
import { getRetention } from "@/lib/retention";
import { DataBar } from "@/components/data-bar";
import { KnnCard } from "@/components/analysis/knn";
import { RangeCard } from "@/components/analysis/range";
import { JoinCard } from "@/components/analysis/join";
import { OverviewCard } from "@/components/analysis/overview";
import { StudentCard } from "@/components/analysis/student";
import { TeacherCard } from "@/components/analysis/teacher";
import { getStudent, studentHeldOut } from "@/lib/student";
import { getTeacher } from "@/lib/teacher";
import { getScorecard } from "@/lib/scorecard";
import { getTestScores } from "@/lib/test-scores";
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
    qr?: string;
    qrw?: string;
    qk?: string;
    qkq?: string;
    qj?: string;
    qjt?: string;
    qt?: string;
    qs?: string;
    td?: string;
    dp?: string;
    tw?: string;
    he?: string;
    r?: string;
  }>;
}) {
  const params = await searchParams;

  const all = listDatasets();
  const heldOut = await studentHeldOut();
  const datasets =
    params.qs === "1" || heldOut
      ? all
      : all.filter(
          (dataset) =>
            methodFamily(splitDataset(dataset)?.method ?? "") !== "STUDENT",
        );
  const staleDatasets = await listStaleDatasets(datasets);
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
  const selectedOriginal =
    selected && view.trajectoryDataset !== "original"
      ? await getSelectedTracks(
          { ...view, trajectoryDataset: "original" },
          selected.id,
        )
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
  if (knn && !knn.active) view.knnQuery = "all";
  if (join && !join.active) view.joinTrajectory = "all";
  const [stats, retention, testScores] = await Promise.all([
    getStats(view),
    getRetention(datasets, staleDatasets),
    getTestScores(),
  ]);
  const scorecard =
    analysis === "overview" || analysis === "teacher" || analysis === "student"
      ? await getScorecard(view, datasets, staleDatasets, testScores)
      : null;
  const teacher =
    analysis === "teacher"
      ? await getTeacher(view, selected?.id ?? null, staleDatasets)
      : null;
  const student =
    analysis === "student"
      ? await getStudent(view, selected?.id ?? null)
      : null;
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
      retention={retention}
      floors={testScores.floors}
      outside={datasets.filter(
        (dataset) => !testScores.normalised.has(dataset),
      )}
      studentHeldOut={heldOut}
    >
      <Sidebar />
      <MapProvider>
        <main className="flex flex-col gap-4 p-4 pb-20 lg:h-screen lg:pb-4 lg:pl-22">
          <h1 className="sr-only">
            Travis · query-driven trajectory simplification
          </h1>
          <DataBar stats={stats} />
          <div className="flex flex-col gap-4 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-2">
            <div
              id="map"
              className="relative h-[60vh] rounded-2xl bg-card shadow-sm lg:h-auto lg:min-h-0"
            >
              <MapView
                view={view}
                selected={selected}
                selectedTracks={selectedTracks}
                selectedOriginal={selectedOriginal}
                rawEnds={rawEnds}
                rawPieces={rawPieces}
                knn={knn}
                comparison={join?.comparison ?? null}
                trajectoryWeekIds={
                  week !== null
                    ? await getTrajectoryIdsForWeek(view, week)
                    : null
                }
              />
              <MapLegend hasSelection={selected !== null} />
              <MapControls hasSelection={selected !== null} />
              {selected && <SelectionBadge selected={selected} />}
              <PendingBadge />
              <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                <div className="size-full rounded-2xl shadow-[0_0_0_2rem_var(--background)] ring-1 ring-border ring-inset" />
              </div>
            </div>
            <PendingDim className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto">
              {analysis === "knn" && (
                <KnnCard knn={knn} overview={knnOverview} />
              )}
              {analysis === "range" && <RangeCard overview={rangeOverview} />}
              {analysis === "join" && (
                <JoinCard join={join} overview={joinOverview} />
              )}
              {analysis === "teacher" && (
                <TeacherCard
                  teacher={teacher}
                  scores={scorecard}
                  selected={selected?.id ?? null}
                />
              )}
              {analysis === "student" && (
                <StudentCard
                  student={student}
                  scores={scorecard}
                  selected={selected?.id ?? null}
                />
              )}
              {analysis === "overview" && (
                <OverviewCard
                  scorecard={scorecard}
                  selected={selected?.id ?? null}
                  trajectories={
                    summary && (
                      <TrajTable
                        {...summary}
                        stale={staleDatasets.includes(view.trajectoryDataset)}
                      />
                    )
                  }
                />
              )}
            </PendingDim>
          </div>
        </main>
      </MapProvider>
    </ViewProvider>
  );
}
