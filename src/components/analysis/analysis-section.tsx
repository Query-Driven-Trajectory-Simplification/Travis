"use client";

import { useState, type ReactNode } from "react";
import { Notice, Section } from "@/components/section";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useView } from "@/components/view/view-context";
import { datasetLabel, datasetPatch } from "@/lib/dataset";

export function EmptyResults({ query, file }: { query: string; file: string }) {
  const { view, staleDatasets } = useView();
  return staleDatasets.includes(view.trajectoryDataset) ? (
    <Notice tone="stale">
      {datasetLabel(view.trajectoryDataset)} was answered on other queries than
      Original, so its {query} results can&apos;t be compared. Run the backend
      again to compare it.
    </Notice>
  ) : (
    <Notice tone="empty">
      No {query} results. Check BACKEND_DATA_DIR in .env.local and that the
      backend wrote {file}.
    </Notice>
  );
}

export function ShowOnMap({ dataset }: { dataset: string | null }) {
  const { view, datasets, change } = useView();
  if (!dataset || !datasets.includes(dataset)) return null;
  if (dataset === view.trajectoryDataset) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => change(datasetPatch(dataset))}
    >
      Show {datasetLabel(dataset)} on the map
    </Button>
  );
}

type Pane = "compare" | "explore";

export function AnalysisSection({
  title,
  description,
  compareLabel = "Compare methods",
  exploreLabel,
  focus,
  notice,
  compare,
  explore,
}: {
  title: string;
  description?: string;
  compareLabel?: string;
  exploreLabel: string;
  focus: number | null;
  notice?: ReactNode;
  compare: ReactNode;
  explore: ReactNode;
}) {
  const [pane, setPane] = useState<Pane>(
    focus === null ? "compare" : "explore",
  );
  const [seenFocus, setSeenFocus] = useState(focus);
  if (focus !== seenFocus) {
    setSeenFocus(focus);
    if (focus !== null) setPane("explore");
  }
  const shown = compare ? pane : "explore";

  return (
    <Tabs value={shown} onValueChange={(value: Pane) => setPane(value)}>
      <Section
        title={title}
        description={description}
        actions={
          compare && (
            <TabsList className="h-8">
              <TabsTrigger value="compare" className="px-3 text-xs">
                {compareLabel}
              </TabsTrigger>
              <TabsTrigger value="explore" className="px-3 text-xs">
                {exploreLabel}
              </TabsTrigger>
            </TabsList>
          )
        }
      >
        {notice}
        {compare && (
          <TabsContent value="compare" keepMounted>
            {compare}
          </TabsContent>
        )}
        <TabsContent
          value="explore"
          keepMounted
          className="flex flex-col gap-4"
        >
          {explore}
        </TabsContent>
      </Section>
    </Tabs>
  );
}
