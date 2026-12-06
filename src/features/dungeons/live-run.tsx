"use client";

import type { ComponentProps } from "react";
import { DungeonRun } from "./dungeon-run";
import { liveDungeonApi } from "./live-api";

export function LiveDungeonRun(props: Omit<ComponentProps<typeof DungeonRun>, "api">) {
  return <DungeonRun api={liveDungeonApi} {...props} />;
}
