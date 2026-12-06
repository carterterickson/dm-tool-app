// Sample history for the F-00.09 previews (no database).
import { snapshotOf } from "@/features/history/diff";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ago = (h: number) => new Date(Date.UTC(2026, 11, 2, 18) - h * 3_600_000).toISOString();

const ysolde = (name: string, summary: string, md: string, want: string, secret: string) =>
  snapshotOf(
    { name, type: "npc", summary, status: "alive", tags: ["duskport"], aliases: [], visibility: "party", body: { md }, fields: { role: "Harbormaster", want } },
    { md: secret, fields: { secret: "She burned the mill herself." } },
  );

export const current = ysolde(
  "Ysolde Varn",
  "Harbormaster of Duskport, keeper of the Guild's books.",
  "Runs the harbor office above the Drowned Eel.\nPaid Captain Marrow for something.\nGrey coat, salt-white hair, ink on every finger.",
  "To keep the guild's books hidden",
  "Owes the Tide Guild 300 gp.",
);
export const versions = [
  {
    id: 3,
    at: ago(2),
    snapshot: ysolde("Ysolde Varn", "Harbormaster of Duskport.", "Runs the harbor office above the Drowned Eel.\nGrey coat, salt-white hair, ink on every finger.", "To keep the guild's books hidden", "Owes the Tide Guild 300 gp."),
  },
  { id: 2, at: ago(30), snapshot: ysolde("Ysolde", "Harbormaster.", "Runs the harbor office.", "Money", "") },
];

export const activityRows = [
  { id: id(10), name: "Ysolde Varn", type: "npc", created_at: ago(400), updated_at: ago(2) },
  { id: id(22), name: "Saltmarsh Mill", type: "location", created_at: ago(5), updated_at: ago(5) },
  { id: id(30), name: "The Tide Guild", type: "faction", created_at: ago(400), updated_at: ago(50) },
];
export const trash = [{ id: 9, entity_id: id(99), name: "Captain Marrow's first mate", type: "npc", created_at: ago(26) }];
export const since = ago(24 * 7);
