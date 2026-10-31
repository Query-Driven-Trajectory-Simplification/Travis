"use client";

import { useEffect, useState } from "react";
import { WeekSlider } from "@/components/map/layer-controls";
import { useView } from "@/components/view-context";
import { fetchRange, type QueryWeek } from "@/lib/queries";

export function RangeCard() {
  const { view, change } = useView();
  const [weeks, setWeeks] = useState<QueryWeek[] | null>(null);
  useEffect(() => {
    fetchRange()
      .then((range) => setWeeks(range.weeks))
      .catch(() => {});
  }, []);

  return (
    <div className="mb-4 flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 text-sm text-card-foreground">
      <span>Range queries</span>
      {weeks && weeks.length > 0 && (
        <WeekSlider
          weeks={weeks}
          week={view.queryRangeWeek}
          onChange={(week) => change({ queryRangeWeek: week })}
        />
      )}
    </div>
  );
}
