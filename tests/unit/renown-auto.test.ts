import { describe, expect, it } from "vitest";
import { autoLine, netOf, readAutoRenown, type AutoChange } from "@/features/renown/renown";

describe("auto renown", () => {
  const c: AutoChange = { id: "a", trackId: "t", name: "The Tide Guild", by: 1, why: "Sided with the dockers", state: "auto" };
  it("counts a change by its state", () => {
    expect(netOf(c)).toBe(1);
    expect(netOf({ ...c, state: "undone" })).toBe(0);
    expect(netOf({ ...c, state: "changed", now: 2 })).toBe(2);
    expect(autoLine(c, 3)).toBe("+1 after session 3");
    expect(autoLine({ ...c, by: -1 }, 3)).toBe("-1 after session 3");
  });
  it("keeps only a well-formed record", () => {
    expect(readAutoRenown(null)).toBeNull();
    expect(readAutoRenown({ at: "x" })).toBeNull();
    const r = readAutoRenown({ at: "2026-12-07", session: 4, changes: [c, { id: "", trackId: "t", by: 1 }, { ...c, id: "b", by: 0 }, { ...c, id: "d", state: "weird" }] });
    expect(r?.changes.map((x) => x.id)).toEqual(["a", "d"]);
    expect(r?.changes[1].state).toBe("auto");
  });
});

describe("auto renown record states", () => {
  it("reads a running claim with pending AI changes, and treats old records as done", () => {
    const r = readAutoRenown({ at: "2026-12-07T10:00:00Z", session: 4, changes: [], state: "running", pending: [{ trackId: "t", name: "Guild", by: 2, why: "x" }, { trackId: "", by: 1 }] });
    expect(r?.state).toBe("running");
    expect(r?.pending).toEqual([{ trackId: "t", name: "Guild", by: 2, why: "x" }]);
    expect(readAutoRenown({ at: "2026-12-07", session: 4, changes: [] })?.state).toBe("done");
  });
});
