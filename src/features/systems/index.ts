// Pack registry. Add a system by writing a pack and listing it here (T-12.06.01).
import { dnd5e } from "./dnd5e";
import type { SystemPack } from "./pack";
import { rulesLight } from "./rules-light";

export const PACKS: SystemPack[] = [dnd5e, rulesLight];

export const DEFAULT_PACK = dnd5e;

/** The world's pack from its "World rules" entry; unknown ids fall back to 5e. */
export function getPack(id: string | undefined | null): SystemPack {
  return PACKS.find((p) => p.id === id) ?? DEFAULT_PACK;
}

export type { PackAttack, PackStatBlock, SystemPack } from "./pack";
