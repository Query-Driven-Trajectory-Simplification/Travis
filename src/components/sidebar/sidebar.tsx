"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type NavItem = {
  id: string;
  label: string;
  icon: ReactNode;
};

// Shared props for the 20px stroke icons below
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

// Each id matches a section id on the page, so the links scroll there
const NAV_ITEMS: NavItem[] = [
  {
    id: "map",
    label: "Map",
    icon: (
      <svg {...iconProps}>
        <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" />
        <path d="M9 4v14M15 6v14" />
      </svg>
    ),
  },
  {
    id: "layers",
    label: "Layers",
    icon: (
      <svg {...iconProps}>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </svg>
    ),
  },
  {
    id: "stats",
    label: "Stats",
    icon: (
      <svg {...iconProps}>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </svg>
    ),
  },
  {
    id: "trajectories",
    label: "Trajectories",
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M3 15h18M9 10v10" />
      </svg>
    ),
  },
  {
    id: "sql",
    label: "SQL console",
    icon: (
      <svg {...iconProps}>
        <path d="m5 8 4 4-4 4M12 16h7" />
      </svg>
    ),
  },
];

const BOTTOM_ITEMS: NavItem[] = [
  {
    id: "settings",
    label: "Settings",
    icon: (
      <svg {...iconProps}>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </svg>
    ),
  },
];

// Caslon-style "T": the crossbar ends flare down and outward into wings,
// and the stem sits on a bracketed foot serif. Symmetric around x = 16.
const Logo = () => (
  <svg width="36" height="36" viewBox="0 0 32 32" fill="none" aria-label="Travis">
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
  onSelect,
}: {
  item: NavItem;
  active: boolean;
  onSelect: (id: string) => void;
}) => (
  <a
    href={`#${item.id}`}
    onClick={() => onSelect(item.id)}
    aria-label={item.label}
    aria-current={active ? "page" : undefined}
    className={cn(
      "group relative flex size-10 items-center justify-center rounded-lg transition-colors",
      "text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
      active && "bg-sidebar-accent text-sidebar-foreground",
    )}
  >
    {/* Active indicator bar on the left edge of the rail */}
    <span
      className={cn(
        "absolute -left-3 h-5 w-0.5 rounded-r-full bg-sidebar-primary transition-opacity",
        active ? "opacity-100" : "opacity-0",
      )}
    />
    {item.icon}
    {/* Label that slides out on hover */}
    <span
      className={cn(
        "pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium",
        "bg-popover text-popover-foreground shadow-md ring-1 ring-sidebar-border",
        "-translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100",
      )}
    >
      {item.label}
    </span>
  </a>
);

export const Sidebar = () => {
  const [active, setActive] = useState(NAV_ITEMS[0].id);

  return (
    <aside className="fixed inset-y-0 left-0 z-40 flex w-16 flex-col items-center border-r border-sidebar-border bg-sidebar py-4">
      <a href="#map" onClick={() => setActive("map")} className="mb-6 flex items-center justify-center">
        <Logo />
      </a>

      <nav className="flex flex-1 flex-col items-center gap-1">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.id} item={item} active={active === item.id} onSelect={setActive} />
        ))}
      </nav>

      <div className="flex flex-col items-center gap-1 border-t border-sidebar-border pt-3">
        {BOTTOM_ITEMS.map((item) => (
          <NavLink key={item.id} item={item} active={active === item.id} onSelect={setActive} />
        ))}
      </div>
    </aside>
  );
};
