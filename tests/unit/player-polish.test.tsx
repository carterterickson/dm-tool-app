import { vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, push() {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sheetDefaults, withDefaults } from "@/features/players/aids";
import { WikiEntity } from "@/features/players/player-views";
import type { WikiRow } from "@/features/players/wiki";

const C = "00000000-0000-4000-8000-000000000002";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number, name: string, type: string, extra: Partial<WikiRow> = {}): WikiRow => ({
  id: id(n), type, name, summary: "", aliases: [], tags: [], status: "", body: {}, fields: {},
  parent_id: null, campaign_id: null, tier: "full", updated_at: "2026-11-01T00:00:00Z", revealed_at: null, ...extra,
});

describe("player sheet defaults from the DM's PC page", () => {
  it("reads species, class and level from the summary", () => {
    expect(sheetDefaults({}, "Human fighter 3")).toEqual({ species: "Human", class: "fighter", level: "3" });
    expect(sheetDefaults({}, "Elf cleric of Velura 3")).toEqual({ species: "Elf", class: "cleric of Velura", level: "3" });
    expect(sheetDefaults({}, "Ex-soldier turned caravan guard")).toEqual({});
  });
  it("copies stats from fields, and the player's own values win", () => {
    const d = sheetDefaults({ ac: "18", saves: "Str +5, Con +4" }, "Human fighter 3");
    expect(withDefaults({ ac: "19", slots: { "1": "2" } }, d)).toEqual({ ac: "19", slots: { "1": "2" }, saves: "Str +5, Con +4", species: "Human", class: "fighter", level: "3" });
  });
});

describe("player wiki page", () => {
  const town = row(2, "Brinehold", "place");
  const hidden = id(9);
  const pc = row(1, "Brannoc Ashby", "pc", {
    status: "absent",
    fields: { player: "Sam", ac: "18", ties: `@[Brinehold](${town.id}), where his father fished; @[Secret Cult](${hidden})` },
  });
  const html = renderToStaticMarkup(<WikiEntity campaignId={C} row={pc} rows={[pc, town]} />);
  it("turns @-links in short fields into links, and hides unknown ones as plain names", () => {
    expect(html).not.toContain("@[");
    expect(html).toContain(`href="/play/${C}/wiki/${town.id}"`);
    expect(html).toContain("Secret Cult");
    expect(html).not.toContain(hidden);
  });
  it("leaves out the DM's player label and attendance on party pages", () => {
    expect(html).not.toContain(">Sam<");
    expect(html).not.toContain("absent");
    expect(html).toContain("18");
  });
});

describe("DM preview bar", () => {
  it("names the player, says nothing saves, and links to switch and exit", async () => {
    const { PreviewBar } = await import("@/features/players/preview-bar");
    const html = renderToStaticMarkup(
      <PreviewBar campaignId={C} preview={{ userId: id(5), label: "Brannoc Ashby (Sam)", people: [{ userId: id(5), label: "Brannoc Ashby (Sam)" }, { userId: id(6), label: "Seraphine Vold (Alex)" }] }} />,
    );
    expect(html).toContain("Brannoc Ashby (Sam)");
    expect(html).toContain("nothing you type is saved");
    expect(html).toContain(`href="/play/${C}/preview?exit=1"`);
    expect(html).toContain("Switch");
  });
});
