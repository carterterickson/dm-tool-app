import { describe, expect, it } from "vitest";
import { cleanCode } from "@/features/auth/code";

describe("cleanCode", () => {
  it("keeps a 6 digit code", () => expect(cleanCode("123456")).toBe("123456"));
  it("strips spaces and dashes", () =>
    expect(cleanCode(" 123-456 ")).toBe("123456"));
  it("accepts 8 digit codes", () => expect(cleanCode("12345678")).toBe("12345678"));
  it("rejects short or empty input", () => {
    expect(cleanCode("123")).toBeNull();
    expect(cleanCode("")).toBeNull();
    expect(cleanCode(undefined)).toBeNull();
  });
});
