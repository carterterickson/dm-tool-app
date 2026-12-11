import { describe, expect, it } from "vitest";
import { nextStartStep, startSteps } from "@/features/start/start";

const base = { invites: 0, pitch: "", hasFirstSession: false, hasMeeting: false, named: false };

describe("start path steps (first-time review, choice 1 A)", () => {
  it("Just me: pitch, then start situation; optional steps wait until last", () => {
    const steps = startSteps({ ...base, path: "solo" });
    expect(steps.map((s) => s.key)).toEqual(["invite", "pitch", "table", "start", "name"]);
    expect(nextStartStep(steps)?.key).toBe("pitch");
    expect(nextStartStep(startSteps({ ...base, path: "solo", pitch: "Ships vanish" }))?.key).toBe("start");
    expect(nextStartStep(startSteps({ ...base, path: "solo", pitch: "x", hasFirstSession: true }))?.key).toBe("invite");
  });
  it("With my players: invite, then the first meeting; run is never the next step", () => {
    const steps = startSteps({ ...base, path: "table" });
    expect(steps.map((s) => s.key)).toEqual(["invite", "meeting", "name", "run"]);
    expect(nextStartStep(steps)?.key).toBe("invite");
    expect(nextStartStep(startSteps({ ...base, path: "table", invites: 1 }))?.key).toBe("meeting");
    expect(nextStartStep(startSteps({ ...base, path: "table", invites: 1, hasMeeting: true, named: true }))).toBeNull();
  });
});
