// Who learned a secret (T-03.04.05). Pure, so it is unit-tested.

export type PcRef = { id: string; name: string };

/**
 * Turns the PCs ticked in the reveal picker into the stored "revealed to" text and the
 * PC ids for the log. Nobody ticked, or everyone ticked, means the whole party.
 */
export function revealAudience(pcs: PcRef[], picked: string[]): { to: string; pcIds: string[]; text: string } {
  const chosen = pcs.filter((p) => picked.includes(p.id));
  if (chosen.length === 0 || chosen.length === pcs.length) {
    return { to: "the party", pcIds: pcs.map((p) => p.id), text: "the party" };
  }
  const names = chosen.map((p) => p.name);
  const to = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const mentions = chosen.map((p) => `@[${p.name.replace(/[\]\n]/g, "")}](${p.id})`);
  const text = mentions.length === 1 ? mentions[0] : `${mentions.slice(0, -1).join(", ")} and ${mentions[mentions.length - 1]}`;
  return { to, pcIds: chosen.map((p) => p.id), text };
}
