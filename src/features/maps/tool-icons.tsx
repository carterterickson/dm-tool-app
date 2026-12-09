import type { Tool } from "./battle-map";

/** Small line icons for the map tools, so each button reads at a glance. */
const PATHS: Partial<Record<Tool, string>> = {
  move: "M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3",
  measure: "M3 17 17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2",
  area: "M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 5v-2M12 21v-2M5 12H3M21 12h-2",
  ping: "M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0",
  "reveal-rect": "M4 6h3M10 6h4M17 6h3v3M20 12v3M20 18v0M20 18h-3M14 18h-4M7 18H4v-3M4 12V9M4 6v0",
  "reveal-poly": "M12 3l8 6-3 11H7L4 9z",
  brush: "M15 4l5 5-8 8-5-5zM7 12l-3 3c-1 1-1 4-1 5 1 0 4 0 5-1l3-3",
  draw: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  grid: "M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16",
};

export function ToolIcon({ tool }: { tool: Tool }) {
  const d = PATHS[tool];
  if (!d) return null;
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
