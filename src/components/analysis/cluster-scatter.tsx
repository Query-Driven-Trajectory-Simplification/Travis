"use client";

import { useState } from "react";
import { scoreColor } from "@/components/map/constants";
import type { ClusterRow } from "@/lib/clustering";
import { formatNumber, formatScore } from "@/lib/utils";

const WIDTH = 560;
const HEIGHT = 260;
const PAD = { top: 12, right: 16, bottom: 36, left: 44 };
const SIZE_TICKS = [5, 10, 20, 50, 100, 200, 500];
const SCORE_TICKS = [0, 0.25, 0.5, 0.75, 1];

type ScoredRow = ClusterRow & { score: number };

export function ClusterScatter({
  rows,
  active,
  onPick,
}: {
  rows: ClusterRow[];
  active: number | null;
  onPick: (id: number) => void;
}) {
  const [hovered, setHovered] = useState<ScoredRow | null>(null);
  const scored = rows.filter((row): row is ScoredRow => row.score !== null);
  const smallest = Math.min(5, ...scored.map(({ size }) => size));
  const largest = Math.max(10, ...scored.map(({ size }) => size));
  const x = (size: number) =>
    PAD.left +
    ((Math.log(size) - Math.log(smallest)) /
      (Math.log(largest) - Math.log(smallest))) *
      (WIDTH - PAD.left - PAD.right);
  const y = (score: number) =>
    PAD.top + (1 - score) * (HEIGHT - PAD.top - PAD.bottom);
  const sizeTicks = SIZE_TICKS.filter((t) => t >= smallest && t <= largest);
  const shown = hovered ?? scored.find(({ id }) => id === active) ?? null;

  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="text-xs text-muted-foreground">
        One dot per cluster: its size and how well it matches Original&apos;s
        best cluster. Click a dot to show it on the map.
      </figcaption>
      <div className="relative w-full max-w-xl">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full text-muted-foreground"
          role="img"
          aria-label="Cluster size against best match F1"
          onMouseLeave={() => setHovered(null)}
        >
          {SCORE_TICKS.map((tick) => (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="currentColor"
                strokeOpacity={0.15}
              />
              <text
                x={PAD.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize={11}
                fill="currentColor"
              >
                {tick.toFixed(2)}
              </text>
            </g>
          ))}
          {sizeTicks.map((tick) => (
            <text
              key={tick}
              x={x(tick)}
              y={HEIGHT - PAD.bottom + 16}
              textAnchor="middle"
              fontSize={11}
              fill="currentColor"
            >
              {tick}
            </text>
          ))}
          <text
            x={(PAD.left + WIDTH - PAD.right) / 2}
            y={HEIGHT - 4}
            textAnchor="middle"
            fontSize={11}
            fill="currentColor"
          >
            Trajectories in the cluster (log scale)
          </text>
          <text
            x={12}
            y={(PAD.top + HEIGHT - PAD.bottom) / 2}
            textAnchor="middle"
            fontSize={11}
            fill="currentColor"
            transform={`rotate(-90 12 ${(PAD.top + HEIGHT - PAD.bottom) / 2})`}
          >
            Best match F1
          </text>
          {scored.map((row) => (
            <circle
              key={row.id}
              cx={x(row.size)}
              cy={y(row.score)}
              r={row.id === active ? 6 : 4}
              fill={scoreColor(row.score)}
              fillOpacity={0.85}
              stroke={row.id === active ? "white" : "var(--card)"}
              strokeWidth={row.id === active ? 2 : 1.5}
            />
          ))}
          {scored.map((row) => (
            <circle
              key={`hit-${row.id}`}
              cx={x(row.size)}
              cy={y(row.score)}
              r={9}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHovered(row)}
              onClick={() => onPick(row.id)}
            >
              <title>{`Cluster around #${row.id}`}</title>
            </circle>
          ))}
        </svg>
        {shown && (
          <div
            className="pointer-events-none absolute rounded-md border bg-background/95 px-2 py-1 text-xs shadow-sm"
            style={{
              left: `${(x(shown.size) / WIDTH) * 100}%`,
              top: `${(y(shown.score) / HEIGHT) * 100}%`,
              transform: `translate(${x(shown.size) > WIDTH / 2 ? "calc(-100% - 10px)" : "10px"}, -50%)`,
            }}
          >
            <div className="font-medium">Cluster around #{shown.id}</div>
            <div className="text-muted-foreground tabular-nums">
              {formatNumber(shown.size)} trajectories · F1{" "}
              {formatScore(shown.score)}
            </div>
          </div>
        )}
      </div>
    </figure>
  );
}
