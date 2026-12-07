import { describe, expect, it } from "vitest";
import { aiStatus, budgetState, costUsd, monthlyLimit, monthStart } from "@/features/ai/config";

describe("aiStatus", () => {
  it("is off without a key", () => {
    expect(aiStatus({})).toMatchObject({ on: false, reason: "no-key", model: "claude-opus-5-5", cap: 15 });
  });
  it("is on with a key, and AI_ENABLED=off switches it off", () => {
    expect(aiStatus({ ANTHROPIC_API_KEY: "sk-x" })).toMatchObject({ on: true });
    expect(aiStatus({ ANTHROPIC_API_KEY: "sk-x", AI_ENABLED: "off" })).toMatchObject({ on: false, reason: "switched-off" });
  });
  it("reads the model and cap", () => {
    expect(aiStatus({ ANTHROPIC_API_KEY: "k", AI_MODEL: "claude-sonnet-5-5", AI_MONTHLY_CAP_USD: "5" })).toMatchObject({ model: "claude-sonnet-5-5", cap: 5 });
    expect(aiStatus({ AI_MONTHLY_CAP_USD: "nope" }).cap).toBe(15);
  });
});

describe("costUsd", () => {
  it("prices Opus 5.5 at $4 in / $20 out per million", () => {
    expect(costUsd("claude-opus-5-5", { input_tokens: 1_000_000, output_tokens: 0 })).toBe(4);
    expect(costUsd("claude-opus-5-5", { input_tokens: 20_000, output_tokens: 1_000 })).toBeCloseTo(0.1, 6);
  });
  it("counts cache writes at 1.25x and reads at the model's read price (Opus 5.5: 0.05x)", () => {
    expect(costUsd("claude-opus-5-5", { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1_000_000, cache_read_input_tokens: 1_000_000 })).toBeCloseTo(5.2, 6);
  });
  it("prices unknown models like Opus 5.5 so the meter never under-counts", () => {
    expect(costUsd("mystery", { input_tokens: 1_000_000, output_tokens: 0 })).toBe(4);
  });
});

describe("limits", () => {
  it("never lets a personal limit exceed the server cap", () => {
    expect(monthlyLimit(15, 30)).toBe(15);
    expect(monthlyLimit(15, 5)).toBe(5);
    expect(monthlyLimit(15, null)).toBe(15);
  });
  it("warns at 80% and stops at 100%", () => {
    expect(budgetState(7.9, 10)).toBe("ok");
    expect(budgetState(8, 10)).toBe("warn");
    expect(budgetState(10, 10)).toBe("stop");
  });
  it("starts the month on the 1st, UTC", () => {
    expect(monthStart(new Date("2026-12-17T05:00:00Z"))).toBe("2026-12-01T00:00:00.000Z");
  });
});
