"use client";

import { useState, type ReactNode } from "react";
import { Section } from "@/components/section";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Pane = "compare" | "explore";

export function AnalysisSection({
  title,
  exploreLabel,
  focus,
  notice,
  compare,
  explore,
}: {
  title: string;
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
        actions={
          compare && (
            <TabsList className="h-8">
              <TabsTrigger value="compare" className="px-3 text-xs">
                Compare methods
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
