"use client";

import { createStub, setAttitude } from "@/features/lore/actions";
import { quickConsequence } from "@/features/memory/actions";
import { logEvent, markClueFound, revealSecret, savePrep, setPrepMeta, touchThread } from "@/features/sessions/actions";
import { getRule, saveCombat, searchRules } from "./actions";
import { noteTap, revealToPlayers, saveReskin, saveTap, swapSpare } from "./block-actions";
import { offScriptIdeas, readAloudNow, reskinSpare, twistIdeas } from "./table-ai";
import { saveBlockField } from "@/features/blocks/actions";
import type { CockpitApi, CockpitProps } from "./api";
import { Cockpit } from "./cockpit";

const api: CockpitApi = { savePrep, setPrepMeta, saveCombat, logEvent, revealSecret, markClueFound, touchThread, searchRules, getRule, createStub, quickConsequence, setAttitude,
  blocks: { saveTap, noteTap, swapSpare, saveReskin, revealToPlayers, offScriptIdeas, twistIdeas, reskinSpare, readAloudNow, saveBlockField },
};

/** The cockpit wired to the real server actions. */
export function LiveCockpit(props: CockpitProps) {
  return <Cockpit {...props} api={api} />;
}
