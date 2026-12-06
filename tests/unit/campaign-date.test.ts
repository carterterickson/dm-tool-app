import { describe, expect, it } from "vitest";
import { advanceText, campaignDate, describeDate, staleCopies, stepLabel } from "@/features/story/campaign-date";
import { PRESETS } from "@/features/worldbuilding/calendar";

const cal = PRESETS.twelve.fields;
const s = (number: number, status: string, in_world_date: string | null = null) => ({ id: `s${number}`, number, status, in_world_date });

describe("campaign date", () => {
  it("moves later sessions that still hold a copied date", () => {
    const list = [s(1, "played", "1 Thaw"), s(2, "live", "9 Thaw"), s(3, "planned", "9 Thaw"), s(4, "planned", "2 Bloom"), s(5, "played", "9 Thaw")];
    expect(staleCopies(list, list[1], "9 Thaw")).toEqual(["s3"]);
    expect(staleCopies(list, list[1], "")).toEqual([]);
  });

  it("uses the session in play and carries the last known date forward", () => {
    const now = campaignDate([s(1, "played", "1 Thaw 1490"), s(2, "played", "9 Thaw 1490"), s(3, "planned"), s(4, "planned", "1 Bloom 1490")]);
    expect(now).toMatchObject({ text: "9 Thaw 1490", session: { id: "s3" } });
    expect(campaignDate([s(1, "played"), s(2, "live", "3 Bloom 1490")]).session?.id).toBe("s2");
    expect(campaignDate([], "5 Deepfrost 1490")).toEqual({ text: "5 Deepfrost 1490", session: null });
  });
  it("advances by hours, days and weeks on the world calendar", () => {
    expect(advanceText(cal, "29 Thaw 1490", { amount: 2, unit: "days" })).toBe("1 Seedtime 1490");
    expect(advanceText(cal, "1 Thaw 1490", { amount: 8, unit: "hours" })).toBe("1 Thaw 1490");
    expect(advanceText(cal, "1 Thaw 1490", { amount: 1, unit: "weeks" })).toBe("11 Thaw 1490");
    expect(advanceText(cal, "nonsense", { amount: 1, unit: "days" })).toBeNull();
    expect(stepLabel({ amount: 1, unit: "weeks" })).toBe("1 week");
  });
  it("describes season, holidays and moons", () => {
    const d = describeDate(cal, "15 Highsun 1490");
    expect(d).toMatchObject({ text: "15 Highsun 1490", season: "Summer", holidays: ["Midsummer"] });
    expect(d.moons).toHaveLength(1);
    expect(describeDate(null, "whenever").weekday).toBeNull();
  });
});
