// A creature's stat block on a lore page links to its Library entry (choice 11), whether the
// block comes from the Library entries (the usual case) or the compendium stats lookup.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {}, push() {} }), usePathname: () => "/" }));

import { EntityView, type EntityViewData } from "@/features/lore/entity-view";

const data = (md: string): EntityViewData => ({
  entity: { id: "e1", name: "Bog hag", type: "creature", summary: "", status: "", tags: [], aliases: [], visibility: "dm", fields: {} },
  open: { md },
  dm: {},
  backlinks: [],
  parent: null,
  children: [],
  appearances: [],
});

describe("stat block Library link", () => {
  it("shows Open in Books and rules under a Library creature", () => {
    const html = renderToStaticMarkup(
      <EntityView
        worldId="w1"
        data={data("[[stat:Goblin]]")}
        resolve={() => undefined}
        entries={{ "creature:goblin": { id: "g1", kind: "creature", name: "Goblin", summary: "Small humanoid", source: "Homebrew", data: null } }}
      />,
    );
    expect(html).toContain("Open in Books and rules");
    expect(html).toContain('href="/library?q=Goblin"');
  });

  it("puts one Open in Books and rules button in the top card for a creature's stat block (#234)", () => {
    const d = data("");
    d.entity.fields = { statblock: "Goblin" };
    const html = renderToStaticMarkup(
      <EntityView
        worldId="w1"
        data={d}
        resolve={() => undefined}
        entries={{ "creature:goblin": { id: "g1", kind: "creature", name: "Goblin", summary: "Small humanoid", source: "Homebrew", data: null } }}
      />,
    );
    expect(html.split("Open in Books and rules")).toHaveLength(2);
    // The button is in the header, before the stat block.
    expect(html.indexOf("Open in Books and rules")).toBeLessThan(html.indexOf("</header>"));
  });

  it("offers to find or make a creature that isn't there", () => {
    const html = renderToStaticMarkup(<EntityView worldId="w1" data={data("[[stat:Nobody]]")} resolve={() => undefined} />);
    expect(html).toContain("Find it");
    expect(html).toContain('href="/library?q=Nobody"');
  });
});
