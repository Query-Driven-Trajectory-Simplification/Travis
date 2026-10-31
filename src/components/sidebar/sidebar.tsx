"use client";

import type { ReactNode } from "react";
import { useView } from "@/components/view-context";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type NavItem = {
  id: string;
  label: string;
  description: string;
  key:
    | "panelStats"
    | "panelTrajectories"
    | "queryKnn"
    | "queryRange"
    | "queryHeatmap";
  icon: ReactNode;
};

type PanelKey = "panelStats" | "panelTrajectories";
type AnalysisKey = "queryKnn" | "queryRange" | "queryHeatmap";

const iconProps = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const NAV_ITEMS: NavItem[] = [
  {
    id: "stats",
    label: "Stats",
    description: "Show trajectory statistics",
    key: "panelStats",
    icon: (
      <svg {...iconProps}>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </svg>
    ),
  },
  {
    id: "trajectories",
    label: "Trajectories",
    description: "Show the trajectory table",
    key: "panelTrajectories",
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M3 15h18M9 10v10" />
      </svg>
    ),
  },
  {
    id: "kNN",
    label: "kNN",
    description: "Show the k-nearest-neighbours analysis",
    key: "queryKnn",
    icon: (
      <svg {...iconProps}>
        <circle cx="12" cy="12" r="2.5" fill="currentColor" />
        <circle cx="5" cy="5" r="2" />
        <circle cx="19" cy="6" r="2" />
        <circle cx="18" cy="19" r="2" />
        <path d="M9.5 9.5 6.4 6.4M14.7 9.7l2.8-2.4M14.3 14.7l2.4 2.8" />
      </svg>
    ),
  },
  {
    id: "range",
    label: "Range",
    description: "Show the range query analysis",
    key: "queryRange",
    icon: (
      <svg {...iconProps}>
        <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
        <path d="m7 15 3-4 3 2 4-5" />
      </svg>
    ),
  },
  {
    id: "heatmap",
    label: "Heatmap",
    description: "Show the trajectory density heatmap",
    key: "queryHeatmap",
    icon: (
      <svg {...iconProps} stroke="none" fill="currentColor">
        <rect x="3" y="3" width="5" height="5" rx="1" fillOpacity="0.25" />
        <rect x="9.5" y="3" width="5" height="5" rx="1" fillOpacity="0.5" />
        <rect x="16" y="3" width="5" height="5" rx="1" fillOpacity="0.25" />
        <rect x="3" y="9.5" width="5" height="5" rx="1" fillOpacity="0.5" />
        <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
        <rect x="16" y="9.5" width="5" height="5" rx="1" fillOpacity="0.6" />
        <rect x="3" y="16" width="5" height="5" rx="1" fillOpacity="0.2" />
        <rect x="9.5" y="16" width="5" height="5" rx="1" fillOpacity="0.6" />
        <rect x="16" y="16" width="5" height="5" rx="1" fillOpacity="0.35" />
      </svg>
    ),
  },
];

const Logo = () => (
  <svg
    width="36"
    height="36"
    viewBox="0 0 32 32"
    fill="none"
    aria-label="Travis"
  >
    <rect width="32" height="32" rx="8" className="fill-sidebar-primary" />
    <path
      fill="white"
      d="M5.5 7H26.5L27.2 13.2C26.4 11.2 25 10.3 22.5 10.2H17.6V23C17.6 24.3 18.6 24.8 21 25V26H11V25C13.4 24.8 14.4 24.3 14.4 23V10.2H9.5C7 10.3 5.6 11.2 4.8 13.2Z"
    />
  </svg>
);

const NavLink = ({
  item,
  active,
  onToggle,
}: {
  item: NavItem;
  active: boolean;
  onToggle: () => void;
}) => (
  <Tooltip>
    <TooltipTrigger
      render={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggle}
          aria-label={item.label}
          aria-pressed={active}
          className={cn(
            "group relative size-10 rounded-lg text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground",
            "focus-visible:ring-sidebar-ring",
            active &&
              "bg-sidebar-accent text-sidebar-foreground ring-1 ring-sidebar-primary/60",
          )}
        />
      }
    >
      <span
        className={cn(
          "absolute -left-3 h-5 w-0.5 rounded-r-full bg-sidebar-primary transition-opacity",
          active ? "opacity-100" : "opacity-0",
        )}
      />
      {item.icon}
      <span
        aria-hidden="true"
        className={cn(
          "absolute right-1 top-1 size-1.5 rounded-full bg-sidebar-primary transition-opacity",
          active ? "opacity-100" : "opacity-0",
        )}
      />
    </TooltipTrigger>
    <TooltipContent side="right">
      {item.description} · {active ? "On" : "Off"}
    </TooltipContent>
  </Tooltip>
);

export const Sidebar = () => {
  const { view, change } = useView();
  const panels = NAV_ITEMS.slice(0, 2);
  const analyses = NAV_ITEMS.slice(2);

  const togglePanel = (key: PanelKey) => {
    change({ [key]: !view[key] });
  };

  const selectAnalysis = (key: AnalysisKey) => {
    const active = view[key];
    change({
      queryKnn: false,
      queryRange: false,
      queryHeatmap: false,
      [key]: !active,
    });
  };

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-16 flex-col items-center border-r border-sidebar-border bg-sidebar py-4">
      <div className="mb-6 flex items-center justify-center">
        <Logo />
      </div>

      <nav className="flex flex-1 flex-col items-center gap-1">
        <div className="flex flex-col items-center gap-1" aria-label="Panels">
          {panels.map((item) => (
            <NavLink
              key={item.id}
              item={item}
              active={view[item.key]}
              onToggle={() => togglePanel(item.key as PanelKey)}
            />
          ))}
        </div>
        <div className="my-3 h-px w-8 bg-sidebar-border" />
        <div className="flex flex-col items-center gap-1" aria-label="Analyses">
          {analyses.map((item) => (
            <NavLink
              key={item.id}
              item={item}
              active={view[item.key]}
              onToggle={() => selectAnalysis(item.key as AnalysisKey)}
            />
          ))}
        </div>
      </nav>
    </aside>
  );
};
