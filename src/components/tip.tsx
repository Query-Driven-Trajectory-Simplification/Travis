"use client";

import { Info } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type Side = "top" | "bottom" | "left" | "right";

export function Tip({
  content,
  side,
  children,
}: {
  content: ReactNode;
  side?: Side;
  children: ReactElement;
}) {
  if (!content) return children;
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} className="block max-w-72 leading-relaxed">
        {content}
      </TooltipContent>
    </Tooltip>
  );
}

export function InfoTip({
  label,
  side,
  children,
}: {
  label: string;
  side?: Side;
  children: ReactNode;
}) {
  return (
    <Tip content={children} side={side}>
      <button
        type="button"
        aria-label={label}
        className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Info className="size-3.5" aria-hidden />
      </button>
    </Tip>
  );
}
