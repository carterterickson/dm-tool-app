import type { ReactNode } from "react";
import { listWorlds } from "@/features/worlds/data";
import type { AreaKey } from "./nav";
import { ShellFrame } from "./shell-frame";

export { ShellFrame, type ShellWorld } from "./shell-frame";

/**
 * App shell for /worlds (the world picker).
 * World pages and the Library get theirs from src/app/(app)/layout.tsx, which stays
 * on screen while you switch tabs.
 */
export async function AppShell(props: {
  worldId?: string;
  campaignId?: string;
  area?: AreaKey;
  /** Full-width pages (the cockpit) skip the max-width wrapper. */
  wide?: boolean;
  children: ReactNode;
}) {
  const worlds = await listWorlds();
  return <ShellFrame worlds={worlds} {...props} />;
}
