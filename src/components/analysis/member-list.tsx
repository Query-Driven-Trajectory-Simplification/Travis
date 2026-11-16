"use client";

import {
  KNN_NEIGHBOUR_COLOR,
  KNN_QUERY_COLOR,
  LOST_DASH,
  RANGE_EXTRA_COLOR,
  TAKEN_COLOR,
} from "@/components/map/constants";
import { useMapContext } from "@/components/map/map-context";
import { Button } from "@/components/ui/button";
import { useSelect } from "@/components/view/view-context";
import type { ComparedTrajectory, MemberKind } from "@/lib/comparison";
import { formatDay } from "@/lib/queries";
import { cn, formatNumber } from "@/lib/utils";

export const FOCUS_COLOR = KNN_QUERY_COLOR;

export const KIND_STYLE: Record<MemberKind, { background: string }> = {
  kept: { background: KNN_NEIGHBOUR_COLOR },
  new: { background: RANGE_EXTRA_COLOR },
  lost: { background: LOST_DASH() },
  taken: { background: TAKEN_COLOR },
};

const LISTED = ["kept", "new", "lost"] as const;

export function MemberList({
  focus,
  focusLabel,
  members,
  labels,
}: {
  focus: number;
  focusLabel: string;
  members: ComparedTrajectory[];
  labels: Record<(typeof LISTED)[number], string>;
}) {
  const groups = LISTED.flatMap((kind) => {
    const items = members.filter((member) => member.kind === kind);
    return items.length > 0 ? [{ kind, items }] : [];
  });
  return (
    <div className="flex flex-col gap-3 text-xs">
      <ol className="flex flex-col">
        <MemberRow
          id={focus}
          label={focusLabel}
          style={{ background: FOCUS_COLOR }}
        />
      </ol>
      {groups.map(({ kind, items }) => (
        <div key={kind} className="flex flex-col">
          <span className="text-muted-foreground">
            {labels[kind]} · {formatNumber(items.length)}
          </span>
          <ol className="flex flex-col">
            {items.map((member) => (
              <MemberRow
                key={member.id}
                id={member.id}
                style={KIND_STYLE[kind]}
                detail={`${formatNumber(member.points)} pts · ${formatDay(member.startTime)}`}
              />
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

function MemberRow({
  id,
  label,
  style,
  detail,
}: {
  id: number;
  label?: string;
  style: { background: string };
  detail?: string;
}) {
  const { hoveredKnn, setHoveredKnn } = useMapContext();
  const select = useSelect();
  return (
    <li>
      <Button
        type="button"
        onMouseEnter={() => setHoveredKnn(id)}
        onMouseLeave={() => setHoveredKnn(null)}
        onFocus={() => setHoveredKnn(id)}
        onBlur={() => setHoveredKnn(null)}
        onClick={() => select(id)}
        variant="ghost"
        className={cn(
          "h-auto w-full justify-start gap-2 px-1.5 py-1.5 text-left text-xs tabular-nums",
          hoveredKnn === id && "bg-muted",
        )}
      >
        <span className="h-1 w-4 shrink-0 rounded-full" style={style} />
        {label && (
          <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
        )}
        <span className="font-medium">#{id}</span>
        {detail && (
          <span className="ml-auto shrink-0 text-right text-muted-foreground">
            {detail}
          </span>
        )}
      </Button>
    </li>
  );
}
