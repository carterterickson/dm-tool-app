import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import srd from "./fixtures/srd-monsters.json";
import { PACKS, getPack } from "@/features/systems";
import { dnd5e } from "@/features/systems/dnd5e";
import { rulesLight } from "@/features/systems/rules-light";
import { parseAttackLine } from "@/features/systems/pack";
import { scripted } from "@/lib/dice";
import { audioSource, moodForScene, moodPresets } from "@/features/audio/links";

const light = `Bog Hag
Level 3
HP 22
Defense 14
Init +2
Claw +5 (1d8+2)
Curse: the target can't heal until dawn.`;

describe("every pack meets the contract", () => {
  for (const pack of PACKS) {
    it(`${pack.id}: parses, rolls, scores and makes combatants`, () => {
      const sb = pack.parseText(pack.id === "rules-light" ? light : readFileSync(join(__dirname, "fixtures", "homebrew-marsh-wyrd.txt"), "utf8"));
      expect(sb.name).toBeTruthy();
      expect(sb.hp).toBeGreaterThan(0);
      const c = pack.check(3, scripted([15], 20), { target: 18 });
      expect(c).toMatchObject({ natural: 15, total: 18, outcome: "success" });
      const e = pack.encounter([3, 3, 3, 3], [sb, sb]);
      expect(e.spent).toBeGreaterThan(0);
      expect(e.budgets.length).toBeGreaterThan(0);
      const cs = pack.toCombatants(sb, 2);
      expect(cs.map((x) => x.name)).toEqual([`${sb.name} 1`, `${sb.name} 2`]);
      expect(cs[0].hpMax).toBe(sb.hp);
      expect(pack.conditions.length).toBeGreaterThan(3);
    });
  }
  it("falls back to 5e for unknown ids", () => {
    expect(getPack("nope").id).toBe("dnd5e");
    expect(getPack("rules-light").id).toBe("rules-light");
  });
});

describe("rules-light", () => {
  it("reads HP, defense, level and attacks and flags what's missing", () => {
    const sb = rulesLight.parseText(light);
    expect(sb).toMatchObject({ name: "Bog Hag", rank: 3, hp: 22, defense: 14, initBonus: 2, missing: [] });
    expect(sb.attacks).toEqual([{ name: "Claw", bonus: 5, damage: "1d8+2", text: "Claw +5 (1d8+2)" }]);
    expect(sb.traits[0]).toEqual({ name: "Curse", text: "the target can't heal until dawn." });
    expect(rulesLight.parseText("Rat\nBite +1 1").missing).toEqual(["HP", "Defense", "Level"]);
  });
  it("compares foe levels with the party", () => {
    const foe = rulesLight.parseText(light);
    expect(rulesLight.encounter([3, 3], [foe]).difficulty).toBe("Easy");
    expect(rulesLight.encounter([3, 3], [foe, foe]).difficulty).toBe("Fair");
    expect(rulesLight.encounter([3, 3], [foe, foe, foe, foe, foe]).difficulty).toBe("Deadly");
    expect(rulesLight.check(0, scripted([20], 20)).outcome).toBe("crit");
  });
  it("parses attack lines in several shapes", () => {
    expect(parseAttackLine("Bite: +3, 1d8 piercing")).toMatchObject({ name: "Bite", bonus: 3, damage: "1d8" });
    expect(parseAttackLine("Longsword +4 to hit (1d8 + 2)")).toMatchObject({ name: "Longsword", bonus: 4, damage: "1d8+2" });
  });
});

describe("dnd5e", () => {
  const goblin = Object.values(srd as Record<string, { name: string }>).find((m) => /goblin/i.test(m.name))!;
  it("reads compendium data without inventing numbers", () => {
    const sb = dnd5e.fromData!(goblin);
    expect(sb.name).toBe(goblin.name);
    expect(sb.hp).toBe((goblin as unknown as { hit_points: number }).hit_points);
    expect(sb.defense).toBeGreaterThan(0);
    expect(dnd5e.fromData!({ name: "Blank" }).missing).toEqual(["HP", "AC", "CR"]);
  });
  it("uses the 2024 XP budget", () => {
    const foe = { ...dnd5e.fromData!({ name: "x", hit_points: 10, challenge_rating: 1 }) };
    // 4 level-3 PCs: Low 600, Moderate 900, High 1600. CR 1 = 200 XP.
    expect(dnd5e.encounter([3, 3, 3, 3], [foe]).difficulty).toBe("Low");
    expect(dnd5e.encounter([3, 3, 3, 3], [foe, foe, foe, foe]).difficulty).toBe("Moderate");
    expect(dnd5e.encounter([3, 3, 3, 3], Array(8).fill(foe)).difficulty).toBe("High");
    expect(dnd5e.encounter([3, 3, 3, 3], Array(9).fill(foe)).difficulty).toBe("Beyond High");
    expect(dnd5e.encounter([3, 3, 3, 3], [foe]).budgets).toEqual([["Low", 600], ["Moderate", 900], ["High", 1600]]);
  });
});

describe("audio links", () => {
  it("turns YouTube links into looping embeds", () => {
    expect(audioSource("https://www.youtube.com/watch?v=abcDEF12345")).toMatchObject({
      kind: "youtube", id: "abcDEF12345", embed: "https://www.youtube-nocookie.com/embed/abcDEF12345?autoplay=1&loop=1&playlist=abcDEF12345",
    });
    expect(audioSource("https://youtu.be/abcDEF12345")?.kind).toBe("youtube");
    expect(audioSource("https://www.youtube.com/playlist?list=PL123")).toMatchObject({ kind: "youtube", embed: expect.stringContaining("videoseries?list=PL123") });
  });
  it("handles Spotify, Tabletop Audio, files and junk", () => {
    expect(audioSource("https://open.spotify.com/intl-de/playlist/37i9dQZF1DX?si=1")).toMatchObject({ kind: "spotify", embed: "https://open.spotify.com/embed/playlist/37i9dQZF1DX" });
    expect(audioSource("https://tabletopaudio.com/tta_pages/x")?.kind).toBe("tabletopaudio");
    expect(audioSource("https://example.com/rain.ogg")).toMatchObject({ kind: "file", file: "https://example.com/rain.ogg" });
    expect(audioSource("javascript:alert(1)")).toBeNull();
    expect(audioSource("not a url")).toBeNull();
  });
  it("groups sounds by mood and guesses a scene's mood", () => {
    const presets = moodPresets([
      { id: "1", name: "Rain", fields: { mood: "sad", url: "https://example.com/rain.mp3" } },
      { id: "2", name: "Broken", fields: { mood: "combat", url: "nope" } },
      { id: "3", name: "Odd", fields: { mood: "", url: "https://youtu.be/abcDEF12345" } },
    ], ["combat", "sad"]);
    expect(presets.map((p) => [p.mood, p.sounds.length])).toEqual([["combat", 0], ["sad", 1], ["other", 1]]);
    const moods = ["combat", "tavern", "tense"];
    expect(moodForScene("Ambush on the road", moods)).toBe("combat");
    expect(moodForScene("Quiet talk at the inn #tense", moods)).toBe("tense");
    expect(moodForScene("Nothing here", moods)).toBeNull();
  });
});
