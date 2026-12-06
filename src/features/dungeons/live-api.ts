"use client";

import type { DungeonApi } from "./api";
import { addRoom, linkArea, linkMap, revealArea, setAlarm, setRoomState } from "./actions";

export const liveDungeonApi: DungeonApi = { setRoomState, addRoom, setAlarm, linkMap, linkArea, revealArea };
