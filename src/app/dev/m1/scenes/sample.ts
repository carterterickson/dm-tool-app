import type { SceneRow } from "@/features/scenes/scene";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Three prepared scenes for the cockpit and scenes previews. */
export const sampleScenes: SceneRow[] = [
  {
    id: id(901),
    name: "Bargain at the Drowned Eel",
    status: "ready",
    summary: "Brann sells what he heard about the fire",
    fields: {
      kind: "social",
      goal: "Learn who paid for lamp oil the night of the fire",
      location: id(21),
      cast: `@[Brann Kettle](${id(11)})`,
      read_aloud: "Smoke from the hearth hangs under the low beams. Brann polishes the same mug he was polishing an hour ago.",
      dialogue: `@[Brann Kettle](${id(11)}): Coin first, questions later.\nIf they threaten: He calls for the watch and goes quiet.\nIf they mention the guild: He lowers his voice and names @[Ysolde Varn](${id(10)}).`,
      outcomes: `They learn @[Ysolde's boots smell of lamp oil](${id(81)})\nBrann tips off the guild; the Tide Guild clock ticks`,
      order: "1",
    },
  },
  {
    id: id(902),
    name: "Ash on the water",
    status: "maybe",
    summary: "",
    fields: { kind: "exploration", goal: "Search the burned mill at low tide", location: id(22), read_aloud: "The mill's wheel creaks though there is no wind.", order: "2" },
  },
  {
    id: id(903),
    name: "Ambush on the causeway",
    status: "ready",
    summary: "Guild thugs try to scare the party off",
    fields: { kind: "combat", goal: "Survive and catch one alive", order: "3" },
  },
];
