"use server";

import { z } from "zod";
import { entityIndex } from "./data";

/** Entity index for client search and @-mentions; RLS limits it to what the caller may see. */
export async function loadIndex(worldId: string) {
  return entityIndex(z.uuid().parse(worldId));
}
