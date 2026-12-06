"use server";

import type { JoinState } from "@/features/players/actions";

/** Preview-only stand-ins for the player actions: they do nothing. */
export async function noop() {}
export async function noopJoin(): Promise<JoinState> {
  return { error: "Preview only: joining is turned off here." };
}
